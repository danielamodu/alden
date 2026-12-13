use crate::models::AgentId;
use crate::node_pool::NodePool;
use crate::state_machine::FiberNodeRole;
use fiber_client::rusd::{hex_to_u128, u128_to_hex};
use fiber_client::{ChannelStateName, ListChannelsParams, SendPaymentParams};
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

const DEFAULT_FLOOR_UNITS: u128 = 300 * 100_000_000;
const DEFAULT_REFILL_UNITS: u128 = 100 * 100_000_000;
const DEFAULT_COOLDOWN_SECS: u64 = 10;

/// Keeps `customer-fnn` outbound CKB liquidity above `floor_units` during live demos
/// by triggering a bounded keysend refill from whichever agent desk has greater outbound.
pub struct DemoLiquidityLoop {
    pub floor_units: u128,
    pub refill_units: u128,
    pub cooldown: Duration,
    last_refill: Mutex<Option<Instant>>,
}

impl DemoLiquidityLoop {
    pub fn new(floor_units: u128, refill_units: u128, cooldown: Duration) -> Self {
        Self {
            floor_units,
            refill_units,
            cooldown,
            last_refill: Mutex::new(None),
        }
    }

    pub fn from_env() -> Self {
        let floor_units = parse_env_u128("KASA_LIQUIDITY_FLOOR_UNITS", DEFAULT_FLOOR_UNITS);
        let refill_units = parse_env_u128("KASA_LIQUIDITY_REFILL_UNITS", DEFAULT_REFILL_UNITS);
        let cooldown_secs = parse_env_u64("KASA_LIQUIDITY_COOLDOWN_SECS", DEFAULT_COOLDOWN_SECS);
        Self::new(floor_units, refill_units, Duration::from_secs(cooldown_secs))
    }

    /// Returns `true` if enough time has elapsed since `last` (or if `last` is `None`).
    pub fn cooldown_elapsed(last: Option<Instant>, now: Instant, cooldown: Duration) -> bool {
        match last {
            None => true,
            Some(prev) => now.saturating_duration_since(prev) >= cooldown,
        }
    }

    pub async fn maybe_replenish(&self, nodes: &NodePool) -> Option<String> {
        {
            let guard = self.last_refill.lock().await;
            if !Self::cooldown_elapsed(*guard, Instant::now(), self.cooldown) {
                return None;
            }
        }

        let channels = match nodes
            .customer
            .list_channels(ListChannelsParams::default())
            .await
        {
            Ok(ch) => ch,
            Err(err) => {
                tracing::warn!(error = %err, "liquidity_loop failed to list customer channels");
                return None;
            }
        };

        let customer_outbound: u128 = channels
            .channels
            .into_iter()
            .filter(|ch| ch.state.state_name == ChannelStateName::ChannelReady && ch.enabled)
            .map(|ch| hex_to_u128(&ch.local_balance).unwrap_or(0))
            .fold(0u128, |acc, x| acc.saturating_add(x));

        if customer_outbound >= self.floor_units {
            return None;
        }

        let jkt_out = nodes
            .agent_channel_summary(AgentId::Jakarta)
            .await
            .map(|(_, _, out, _)| out)
            .unwrap_or(0);
        let lag_out = nodes
            .agent_channel_summary(AgentId::Lagos)
            .await
            .map(|(_, _, out, _)| out)
            .unwrap_or(0);

        let (donor_agent, donor_outbound) = if jkt_out >= lag_out {
            (AgentId::Jakarta, jkt_out)
        } else {
            (AgentId::Lagos, lag_out)
        };

        if donor_outbound < self.refill_units {
            tracing::warn!(
                customer_outbound,
                donor_outbound,
                refill_units = self.refill_units,
                "liquidity_loop skipped: no agent has sufficient outbound for refill"
            );
            return None;
        }

        let customer_info = match nodes.customer.node_info().await {
            Ok(info) => info,
            Err(err) => {
                tracing::warn!(error = %err, "liquidity_loop failed to query customer node_info");
                return None;
            }
        };

        // Stamp cooldown right before initiating payment to prevent concurrent refills.
        {
            let mut guard = self.last_refill.lock().await;
            let now = Instant::now();
            if !Self::cooldown_elapsed(*guard, now, self.cooldown) {
                return None;
            }
            *guard = Some(now);
        }

        let donor_client = nodes.client(FiberNodeRole::Agent(donor_agent));
        match donor_client
            .send_payment(SendPaymentParams {
                target_pubkey: Some(customer_info.pubkey),
                amount: Some(u128_to_hex(self.refill_units)),
                keysend: Some(true),
                ..Default::default()
            })
            .await
        {
            Ok(resp) => {
                tracing::info!(
                    donor = donor_agent.as_str(),
                    refill_units = self.refill_units,
                    payment_hash = %resp.payment_hash,
                    "liquidity_loop replenished customer-fnn outbound"
                );
                Some(resp.payment_hash)
            }
            Err(err) => {
                tracing::warn!(
                    donor = donor_agent.as_str(),
                    error = %err,
                    "liquidity_loop keysend refill failed"
                );
                None
            }
        }
    }
}

fn parse_env_u128(key: &str, default: u128) -> u128 {
    std::env::var(key)
        .ok()
        .and_then(|v| v.trim().parse::<u128>().ok())
        .unwrap_or(default)
}

fn parse_env_u64(key: &str, default: u64) -> u64 {
    std::env::var(key)
        .ok()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(default)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_match_expected_ckb_thresholds() {
        let lp = DemoLiquidityLoop::new(DEFAULT_FLOOR_UNITS, DEFAULT_REFILL_UNITS, Duration::from_secs(10));
        assert_eq!(lp.floor_units, 30_000_000_000);
        assert_eq!(lp.refill_units, 10_000_000_000);
        assert_eq!(lp.cooldown, Duration::from_secs(10));
    }

    #[test]
    fn from_env_respects_defaults_or_valid_overrides() {
        let lp = DemoLiquidityLoop::from_env();
        assert!(lp.floor_units > 0);
        assert!(lp.refill_units > 0);
    }

    #[test]
    fn cooldown_elapsed_behaves_correctly() {
        let now = Instant::now();
        let cd = Duration::from_secs(10);
        assert!(DemoLiquidityLoop::cooldown_elapsed(None, now, cd));
        assert!(!DemoLiquidityLoop::cooldown_elapsed(
            Some(now - Duration::from_secs(3)),
            now,
            cd
        ));
        assert!(DemoLiquidityLoop::cooldown_elapsed(
            Some(now - Duration::from_secs(10)),
            now,
            cd
        ));
        assert!(DemoLiquidityLoop::cooldown_elapsed(
            Some(now - Duration::from_secs(25)),
            now,
            cd
        ));
    }
}
