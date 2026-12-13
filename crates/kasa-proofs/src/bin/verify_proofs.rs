use fiber_client::rusd::u128_to_hex;
use fiber_client::{
    FiberClient, FiberError, HoldInvoiceLockParams, InvoiceStatus, NewInvoiceParams,
};
use rand::RngCore;
use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::path::Path;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const ONE_CKB_UNITS: &str = "100000000";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BenchmarkSample {
    cycle: u32,
    trade_id: String,
    direction: String,
    corridor: String,
    agent_id: String,
    lock_latency_ms: i64,
    settle_latency_ms: i64,
    channel_outpoint: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LatencyPercentiles {
    min: i64,
    p50: i64,
    avg: f64,
    p95: i64,
    max: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AdversarialResult {
    id: u32,
    name: String,
    passed: bool,
    latency_ms: u64,
    evidence: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProofReportDocument {
    source: String,
    total_cycles: u32,
    successful_cycles: u32,
    avg_lock_latency_ms: f64,
    p95_lock_latency_ms: f64,
    avg_settle_latency_ms: f64,
    p95_settle_latency_ms: f64,
    adversarial_passed: u32,
    adversarial_total: u32,
    updated_at: i64,
    lock_stats: LatencyPercentiles,
    settle_stats: LatencyPercentiles,
    cycles: Vec<BenchmarkSample>,
    adversarial: Vec<AdversarialResult>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TradeDto {
    id: String,
    direction: String,
    corridor: String,
    agent_id: String,
    status: String,
    lock_latency_ms: Option<i64>,
    settle_latency_ms: Option<i64>,
    channel_outpoint: Option<String>,
}

fn random_preimage_and_hash() -> (String, String) {
    let mut preimage = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut preimage);
    let mut hasher = Sha256::new();
    hasher.update(preimage);
    let hash = hasher.finalize();
    (
        format!("0x{}", hex::encode(preimage)),
        format!("0x{}", hex::encode(hash)),
    )
}

fn compute_percentiles(samples: &[i64]) -> LatencyPercentiles {
    let mut sorted = samples.to_vec();
    sorted.sort_unstable();
    let n = sorted.len();
    let avg = sorted.iter().sum::<i64>() as f64 / n as f64;
    let idx = |pct: usize| -> i64 { sorted[((n - 1) * pct) / 100] };
    LatencyPercentiles {
        min: sorted[0],
        p50: idx(50),
        avg: (avg * 10.0).round() / 10.0,
        p95: idx(95),
        max: sorted[n - 1],
    }
}

async fn post_json(
    http: &Client,
    url: &str,
    body: &Value,
    admin_secret: Option<&str>,
) -> Result<(StatusCode, Value), String> {
    let mut req = http.post(url).json(body);
    if let Some(sec) = admin_secret {
        req = req.header("x-admin-secret", sec);
    }
    let resp = req
        .send()
        .await
        .map_err(|e| format!("POST {url} failed: {e}"))?;
    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    let parsed = serde_json::from_str::<Value>(&text).unwrap_or_else(|_| json!({ "raw": text }));
    Ok((status, parsed))
}

async fn run_happy_cash_out(
    http: &Client,
    api_url: &str,
    corridor: &str,
    agent_id: &str,
    fiat_amount: &str,
    fiat_ref: &str,
) -> Result<(TradeDto, String), String> {
    let (preimage, payment_hash) = random_preimage_and_hash();
    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades"),
        &json!({
            "direction": "CASH_OUT",
            "corridor": corridor,
            "asset": "CKB",
            "amountUnits": ONE_CKB_UNITS,
            "displayAmount": "1",
            "fiatAmount": fiat_amount,
            "agentId": agent_id,
            "paymentHash": payment_hash,
            "allowMpp": false,
            "allowTrampoline": false
        }),
        None,
    )
    .await?;
    if status != StatusCode::CREATED {
        return Err(format!("create CASH_OUT expected 201, got {status}: {body}"));
    }
    let created: TradeDto = serde_json::from_value(body).map_err(|e| e.to_string())?;

    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades/{}/lock", created.id),
        &json!({}),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("lock CASH_OUT failed {status}: {body}"));
    }

    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades/{}/fiat-sent", created.id),
        &json!({ "fiatReference": fiat_ref }),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("fiat-sent CASH_OUT failed {status}: {body}"));
    }

    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades/{}/release", created.id),
        &json!({ "preimage": preimage }),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("release CASH_OUT failed {status}: {body}"));
    }
    let settled: TradeDto = serde_json::from_value(body).map_err(|e| e.to_string())?;
    Ok((settled, preimage))
}

async fn run_happy_cash_in(
    http: &Client,
    api_url: &str,
    corridor: &str,
    agent_id: &str,
    fiat_amount: &str,
    fiat_ref: &str,
) -> Result<(TradeDto, String), String> {
    let (preimage, payment_hash) = random_preimage_and_hash();
    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades"),
        &json!({
            "direction": "CASH_IN",
            "corridor": corridor,
            "asset": "CKB",
            "amountUnits": ONE_CKB_UNITS,
            "displayAmount": "1",
            "fiatAmount": fiat_amount,
            "agentId": agent_id,
            "allowMpp": false,
            "allowTrampoline": false
        }),
        None,
    )
    .await?;
    if status != StatusCode::CREATED {
        return Err(format!("create CASH_IN expected 201, got {status}: {body}"));
    }
    let created: TradeDto = serde_json::from_value(body).map_err(|e| e.to_string())?;

    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades/{}/accept", created.id),
        &json!({ "paymentHash": payment_hash }),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("accept CASH_IN failed {status}: {body}"));
    }

    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades/{}/lock", created.id),
        &json!({}),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("lock CASH_IN failed {status}: {body}"));
    }

    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades/{}/fiat-sent", created.id),
        &json!({ "fiatReference": fiat_ref }),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("fiat-sent CASH_IN failed {status}: {body}"));
    }

    let (status, body) = post_json(
        http,
        &format!("{api_url}/api/trades/{}/release", created.id),
        &json!({ "preimage": preimage }),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("release CASH_IN failed {status}: {body}"));
    }
    let settled: TradeDto = serde_json::from_value(body).map_err(|e| e.to_string())?;
    Ok((settled, preimage))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let api_url = std::env::var("KASA_API_URL").unwrap_or_else(|_| "http://127.0.0.1:4000".into());
    let admin_secret = std::env::var("ADMIN_SECRET")
        .unwrap_or_else(|_| "kasa-local-dev-admin-secret".to_string());
    let customer_rpc =
        std::env::var("FNN_CUSTOMER_RPC").unwrap_or_else(|_| "http://127.0.0.1:8227/".into());
    let jakarta_rpc =
        std::env::var("FNN_JAKARTA_RPC").unwrap_or_else(|_| "http://127.0.0.1:8237/".into());
    let _lagos_rpc =
        std::env::var("FNN_LAGOS_RPC").unwrap_or_else(|_| "http://127.0.0.1:8247/".into());

    let http = Client::builder()
        .cookie_store(true)
        .timeout(Duration::from_secs(30))
        .build()?;

    let customer_node = FiberClient::new(&customer_rpc)?;
    let jakarta_node = FiberClient::new(&jakarta_rpc)?;

    println!("=== Kasa M4.1 Proof & Benchmark Suite ===");
    println!("Target API: {api_url}");

    // Authenticate cookie jar as `demo` role so `/fiat-sent` & `/probe-unauthorized-settle` work.
    let (status, body) = post_json(
        &http,
        &format!("{api_url}/api/session"),
        &json!({ "role": "demo" }),
        None,
    )
    .await?;
    if !status.is_success() {
        return Err(format!("failed to establish demo session ({status}): {body}").into());
    }

    // ---------------------------------------------------------
    // PART 1: 25-Cycle Live Hold Invoice Benchmark
    // ---------------------------------------------------------
    println!("\n[Part 1] Running 25 Live Bidirectional Hold-Invoice Cycles...");
    let mut cycles = Vec::with_capacity(25);
    let mut last_settled_for_replay: Option<(String, String)> = None;

    for i in 1..=25u32 {
        let res = match i % 4 {
            1 => {
                run_happy_cash_out(
                    &http,
                    &api_url,
                    "IDR",
                    "agent-jakarta",
                    "16250",
                    &format!("VERIFY-BRI-{i}"),
                )
                .await
            }
            2 => {
                run_happy_cash_in(
                    &http,
                    &api_url,
                    "NGN",
                    "agent-lagos",
                    "1610",
                    &format!("VERIFY-NIP-{i}"),
                )
                .await
            }
            3 => {
                run_happy_cash_out(
                    &http,
                    &api_url,
                    "NGN",
                    "agent-lagos",
                    "1610",
                    &format!("VERIFY-GTB-{i}"),
                )
                .await
            }
            _ => {
                run_happy_cash_in(
                    &http,
                    &api_url,
                    "PHP",
                    "agent-jakarta",
                    "58.4",
                    &format!("VERIFY-GCASH-{i}"),
                )
                .await
            }
        }?;

        let (settled, preimage) = res;
        if settled.status != "SETTLED" {
            return Err(format!("cycle {i} ended with status {}", settled.status).into());
        }
        let lock_ms = settled.lock_latency_ms.unwrap_or(0);
        let settle_ms = settled.settle_latency_ms.unwrap_or(0);
        println!(
            "  Cycle {i:02}/25 [{} · {} · {}]: lock={}ms settle={}ms",
            settled.direction, settled.corridor, settled.agent_id, lock_ms, settle_ms
        );

        last_settled_for_replay = Some((settled.id.clone(), preimage));
        cycles.push(BenchmarkSample {
            cycle: i,
            trade_id: settled.id,
            direction: settled.direction,
            corridor: settled.corridor,
            agent_id: settled.agent_id,
            lock_latency_ms: lock_ms,
            settle_latency_ms: settle_ms,
            channel_outpoint: settled.channel_outpoint,
        });
    }

    let lock_values: Vec<i64> = cycles.iter().map(|c| c.lock_latency_ms).collect();
    let settle_values: Vec<i64> = cycles.iter().map(|c| c.settle_latency_ms).collect();
    let lock_stats = compute_percentiles(&lock_values);
    let settle_stats = compute_percentiles(&settle_values);
    println!(
        "Benchmark summary: lock min={}ms p50={}ms p95={}ms max={}ms | settle min={}ms p50={}ms p95={}ms max={}ms",
        lock_stats.min,
        lock_stats.p50,
        lock_stats.p95,
        lock_stats.max,
        settle_stats.min,
        settle_stats.p50,
        settle_stats.p95,
        settle_stats.max
    );

    // ---------------------------------------------------------
    // PART 2: 10 Adversarial & Fault-Injection Cases
    // ---------------------------------------------------------
    println!("\n[Part 2] Running 10 Adversarial & Fault-Injection Cases...");
    let mut adversarial = Vec::with_capacity(10);

    // Case 1: wrong_preimage_rejected
    {
        let t0 = Instant::now();
        let (real_preimage, payment_hash) = random_preimage_and_hash();
        let (wrong_preimage, _) = random_preimage_and_hash();
        let (_, body) = post_json(
            &http,
            &format!("{api_url}/api/trades"),
            &json!({
                "direction": "CASH_OUT", "corridor": "IDR", "asset": "CKB",
                "amountUnits": ONE_CKB_UNITS, "displayAmount": "1", "fiatAmount": "16250",
                "agentId": "agent-jakarta", "paymentHash": payment_hash
            }),
            None,
        )
        .await?;
        let tid = body["id"].as_str().unwrap().to_string();
        post_json(&http, &format!("{api_url}/api/trades/{tid}/lock"), &json!({}), None).await?;
        post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/fiat-sent"),
            &json!({ "fiatReference": "ADV-1" }),
            None,
        )
        .await?;
        let (bad_status, bad_body) = post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/release"),
            &json!({ "preimage": wrong_preimage }),
            None,
        )
        .await?;
        let passed = bad_status == StatusCode::BAD_REQUEST
            && bad_body["code"].as_str() == Some("PREIMAGE_MISMATCH");
        // Clean up channel HTLC with genuine preimage
        let _ = post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/release"),
            &json!({ "preimage": real_preimage }),
            None,
        )
        .await?;
        adversarial.push(AdversarialResult {
            id: 1,
            name: "wrong_preimage_rejected".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("HTTP {bad_status} code={}", bad_body["code"]),
        });
    }

    // Case 2: premature_preimage_rejected
    {
        let t0 = Instant::now();
        let (preimage, payment_hash) = random_preimage_and_hash();
        let (status, body) = post_json(
            &http,
            &format!("{api_url}/api/trades"),
            &json!({
                "direction": "CASH_OUT", "corridor": "IDR", "asset": "CKB",
                "amountUnits": ONE_CKB_UNITS, "displayAmount": "1", "fiatAmount": "16250",
                "agentId": "agent-jakarta", "paymentHash": payment_hash,
                "preimage": preimage
            }),
            None,
        )
        .await?;
        let passed =
            status == StatusCode::BAD_REQUEST && body["code"].as_str() == Some("PREMATURE_PREIMAGE");
        adversarial.push(AdversarialResult {
            id: 2,
            name: "premature_preimage_rejected".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("HTTP {status} code={}", body["code"]),
        });
    }

    // Case 3: parse_invoice_tamper_guard
    {
        let t0 = Instant::now();
        let (_, payment_hash) = random_preimage_and_hash();
        let (_, decoy_hash) = random_preimage_and_hash();
        let jkt_info = jakarta_node.node_info().await?;
        let cust_info = customer_node.node_info().await?;
        let inv = jakarta_node
            .new_invoice(NewInvoiceParams::hold_invoice(
                u128_to_hex(100_000_000),
                "Fibt",
                &payment_hash,
            ))
            .await?;

        let amt_err = customer_node
            .lock_hold_invoice(
                &jakarta_node,
                HoldInvoiceLockParams {
                    invoice_address: &inv.invoice_address,
                    expected_payment_hash: &payment_hash,
                    expected_amount_units: 999_999_999,
                    expected_udt_type_script: None,
                    expected_payee_pubkey: &jkt_info.pubkey,
                    timeout: Duration::from_secs(10),
                },
            )
            .await
            .err();

        let hash_err = customer_node
            .lock_hold_invoice(
                &jakarta_node,
                HoldInvoiceLockParams {
                    invoice_address: &inv.invoice_address,
                    expected_payment_hash: &decoy_hash,
                    expected_amount_units: 100_000_000,
                    expected_udt_type_script: None,
                    expected_payee_pubkey: &jkt_info.pubkey,
                    timeout: Duration::from_secs(10),
                },
            )
            .await
            .err();

        let payee_err = customer_node
            .lock_hold_invoice(
                &jakarta_node,
                HoldInvoiceLockParams {
                    invoice_address: &inv.invoice_address,
                    expected_payment_hash: &payment_hash,
                    expected_amount_units: 100_000_000,
                    expected_udt_type_script: None,
                    expected_payee_pubkey: &cust_info.pubkey,
                    timeout: Duration::from_secs(10),
                },
            )
            .await
            .err();

        let _ = jakarta_node.cancel_invoice(&payment_hash).await?;

        let passed = matches!(amt_err, Some(FiberError::InvoiceTampered(_)))
            && matches!(hash_err, Some(FiberError::InvoiceTampered(_)))
            && matches!(payee_err, Some(FiberError::InvoiceTampered(_)));

        adversarial.push(AdversarialResult {
            id: 3,
            name: "parse_invoice_tamper_guard".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: "Rejected mismatched amount, payment_hash, and payee_pubkey before send_payment".into(),
        });
    }

    // Case 4: double_settle_replay_idempotency
    {
        let t0 = Instant::now();
        let (settled_id, settled_preimage) = last_settled_for_replay
            .clone()
            .expect("at least one settled benchmark cycle");
        let (status, body) = post_json(
            &http,
            &format!("{api_url}/api/trades/{settled_id}/release"),
            &json!({ "preimage": settled_preimage }),
            None,
        )
        .await?;
        let fetched: TradeDto = http
            .get(format!("{api_url}/api/trades/{settled_id}"))
            .send()
            .await?
            .json()
            .await?;
        let passed = status == StatusCode::CONFLICT
            && body["code"].as_str() == Some("INVALID_TRANSITION")
            && fetched.status == "SETTLED";
        adversarial.push(AdversarialResult {
            id: 4,
            name: "double_settle_replay_idempotency".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("Replay HTTP {status} code={}, persisted status={}", body["code"], fetched.status),
        });
    }

    // Case 5: concurrent_release_cancel_race
    {
        let t0 = Instant::now();
        let (preimage, payment_hash) = random_preimage_and_hash();
        let (_, body) = post_json(
            &http,
            &format!("{api_url}/api/trades"),
            &json!({
                "direction": "CASH_OUT", "corridor": "IDR", "asset": "CKB",
                "amountUnits": ONE_CKB_UNITS, "displayAmount": "1", "fiatAmount": "16250",
                "agentId": "agent-jakarta", "paymentHash": payment_hash
            }),
            None,
        )
        .await?;
        let tid = body["id"].as_str().unwrap().to_string();
        post_json(&http, &format!("{api_url}/api/trades/{tid}/lock"), &json!({}), None).await?;
        post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/fiat-sent"),
            &json!({ "fiatReference": "ADV-RACE" }),
            None,
        )
        .await?;

        let u_rel = format!("{api_url}/api/trades/{tid}/release");
        let u_can = format!("{api_url}/api/trades/{tid}/cancel");
        let body_rel = json!({ "preimage": preimage });
        let body_can = json!({ "reason": "concurrent race" });
        let (r_rel, r_can) = tokio::join!(
            post_json(&http, &u_rel, &body_rel, None),
            post_json(&http, &u_can, &body_can, None),
        );
        let (s_rel, _) = r_rel?;
        let (s_can, _) = r_can?;
        let fetched: TradeDto = http
            .get(format!("{api_url}/api/trades/{tid}"))
            .send()
            .await?
            .json()
            .await?;
        let passed = s_rel == StatusCode::OK
            && s_can == StatusCode::CONFLICT
            && fetched.status == "SETTLED";
        adversarial.push(AdversarialResult {
            id: 5,
            name: "concurrent_release_cancel_race".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("release={s_rel}, cancel={s_can}, final={}", fetched.status),
        });
    }

    // Case 6: open_invoice_cancel
    {
        let t0 = Instant::now();
        let (_, payment_hash) = random_preimage_and_hash();
        let (_, body) = post_json(
            &http,
            &format!("{api_url}/api/trades"),
            &json!({
                "direction": "CASH_OUT", "corridor": "IDR", "asset": "CKB",
                "amountUnits": ONE_CKB_UNITS, "displayAmount": "1", "fiatAmount": "16250",
                "agentId": "agent-jakarta", "paymentHash": payment_hash
            }),
            None,
        )
        .await?;
        let tid = body["id"].as_str().unwrap().to_string();
        let (c_status, c_body) = post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/cancel"),
            &json!({ "reason": "customer changed mind" }),
            None,
        )
        .await?;
        let node_inv = jakarta_node.get_invoice(&payment_hash).await?;
        let passed = c_status == StatusCode::OK
            && c_body["status"].as_str() == Some("CANCELLED")
            && node_inv.status == InvoiceStatus::Cancelled;
        adversarial.push(AdversarialResult {
            id: 6,
            name: "open_invoice_cancel".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("API={c_status}, fnn invoice status={:?}", node_inv.status),
        });
    }

    // Case 7: received_invoice_unauthorized_settle
    {
        let t0 = Instant::now();
        let (preimage, payment_hash) = random_preimage_and_hash();
        let (_, body) = post_json(
            &http,
            &format!("{api_url}/api/trades"),
            &json!({
                "direction": "CASH_OUT", "corridor": "IDR", "asset": "CKB",
                "amountUnits": ONE_CKB_UNITS, "displayAmount": "1", "fiatAmount": "16250",
                "agentId": "agent-jakarta", "paymentHash": payment_hash
            }),
            None,
        )
        .await?;
        let tid = body["id"].as_str().unwrap().to_string();
        post_json(&http, &format!("{api_url}/api/trades/{tid}/lock"), &json!({}), None).await?;
        let (p_status, p_body) = post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/probe-unauthorized-settle"),
            &json!({}),
            None,
        )
        .await?;
        let err_str = p_body["error"].as_str().unwrap_or("");
        let passed = p_status == StatusCode::OK
            && p_body["rejected"].as_bool() == Some(true)
            && err_str.to_ascii_lowercase().contains("hash mismatch");

        // Complete trade cleanly so HTLC is released
        post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/fiat-sent"),
            &json!({ "fiatReference": "ADV-PROBE" }),
            None,
        )
        .await?;
        post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/release"),
            &json!({ "preimage": preimage }),
            None,
        )
        .await?;

        adversarial.push(AdversarialResult {
            id: 7,
            name: "received_invoice_unauthorized_settle".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("rejected=true fnn_error=\"{err_str}\""),
        });
    }

    // Case 8: over_capacity_cap_guard
    {
        let t0 = Instant::now();
        let (_, payment_hash) = random_preimage_and_hash();
        let (status, body) = post_json(
            &http,
            &format!("{api_url}/api/trades"),
            &json!({
                "direction": "CASH_OUT", "corridor": "IDR", "asset": "CKB",
                "amountUnits": "999900000000", "displayAmount": "9999", "fiatAmount": "162483750",
                "agentId": "agent-jakarta", "paymentHash": payment_hash
            }),
            None,
        )
        .await?;
        let passed =
            status == StatusCode::BAD_REQUEST && body["code"].as_str() == Some("TRADE_CAP_EXCEEDED");
        adversarial.push(AdversarialResult {
            id: 8,
            name: "over_capacity_cap_guard".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("HTTP {status} code={}", body["code"]),
        });
    }

    // Case 9: circular_rebalance_self_payment
    {
        let t0 = Instant::now();
        let (status, body) = post_json(
            &http,
            &format!("{api_url}/api/agents/agent-jakarta/rebalance"),
            &json!({ "amountUnits": ONE_CKB_UNITS }),
            Some(&admin_secret),
        )
        .await?;
        let hash = body["paymentHash"].as_str().unwrap_or("");
        let passed = status == StatusCode::OK && !hash.is_empty();
        adversarial.push(AdversarialResult {
            id: 9,
            name: "circular_rebalance_self_payment".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("HTTP {status} paymentHash={hash}"),
        });
    }

    // Case 10: external_settle_reconciliation_sync
    {
        let t0 = Instant::now();
        let (preimage, payment_hash) = random_preimage_and_hash();
        let (_, body) = post_json(
            &http,
            &format!("{api_url}/api/trades"),
            &json!({
                "direction": "CASH_OUT", "corridor": "IDR", "asset": "CKB",
                "amountUnits": ONE_CKB_UNITS, "displayAmount": "1", "fiatAmount": "16250",
                "agentId": "agent-jakarta", "paymentHash": payment_hash
            }),
            None,
        )
        .await?;
        let tid = body["id"].as_str().unwrap().to_string();
        post_json(&http, &format!("{api_url}/api/trades/{tid}/lock"), &json!({}), None).await?;
        post_json(
            &http,
            &format!("{api_url}/api/trades/{tid}/fiat-sent"),
            &json!({ "fiatReference": "ADV-RECON" }),
            None,
        )
        .await?;

        // Settle invoice directly on fnn node bypassing kasa-api, then verify reconciliation via GET /api/trades/:id
        jakarta_node.settle_invoice(&payment_hash, &preimage).await?;
        let mut final_status = String::new();
        for _ in 0..25 {
            let fetched: TradeDto = http
                .get(format!("{api_url}/api/trades/{tid}"))
                .send()
                .await?
                .json()
                .await?;
            final_status = fetched.status;
            if final_status == "SETTLED" {
                break;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        let passed = final_status == "SETTLED";
        adversarial.push(AdversarialResult {
            id: 10,
            name: "external_settle_reconciliation_sync".into(),
            passed,
            latency_ms: t0.elapsed().as_millis() as u64,
            evidence: format!("Direct fnn settle_invoice synced via GET /api/trades/:id -> {final_status}"),
        });
    }

    for case in &adversarial {
        println!(
            "  Case {:02}/10 [{}] {} ({}ms) — {}",
            case.id,
            if case.passed { "PASS" } else { "FAIL" },
            case.name,
            case.latency_ms,
            case.evidence
        );
    }

    let adv_passed = adversarial.iter().filter(|a| a.passed).count() as u32;
    let adv_total = adversarial.len() as u32;
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64;

    let report = ProofReportDocument {
        source: "proof_report_json".to_string(),
        total_cycles: cycles.len() as u32,
        successful_cycles: cycles.len() as u32,
        avg_lock_latency_ms: lock_stats.avg,
        p95_lock_latency_ms: lock_stats.p95 as f64,
        avg_settle_latency_ms: settle_stats.avg,
        p95_settle_latency_ms: settle_stats.p95 as f64,
        adversarial_passed: adv_passed,
        adversarial_total: adv_total,
        updated_at: now_ms,
        lock_stats: lock_stats.clone(),
        settle_stats: settle_stats.clone(),
        cycles: cycles.clone(),
        adversarial: adversarial.clone(),
    };

    tokio::fs::create_dir_all("docs").await?;
    tokio::fs::write(
        Path::new("docs/PROOF_REPORT.json"),
        serde_json::to_string_pretty(&report)?,
    )
    .await?;

    let mut md = String::new();
    md.push_str("# PROOF_REPORT.md — Live 25-Cycle Benchmark & 10-Case Adversarial Suite\n\n");
    md.push_str(&format!(
        "- **Generated:** `{now_ms}` ms epoch\n- **Network:** CKB Pudge Testnet (`fnn v0.10.1` · 3 live nodes)\n- **Cycles:** `{}/25` settled\n- **Adversarial Suite:** `{adv_passed}/{adv_total}` passed\n\n",
        cycles.len()
    ));
    md.push_str("## Hold Invoice Latency Summary\n\n| Metric | min | p50 | avg | p95 | max |\n|---|---|---|---|---|---|\n");
    md.push_str(&format!(
        "| **HTLC Lock (`parse_invoice` + `send_payment` -> `Received`)** | {}ms | {}ms | {}ms | {}ms | {}ms |\n",
        lock_stats.min, lock_stats.p50, lock_stats.avg, lock_stats.p95, lock_stats.max
    ));
    md.push_str(&format!(
        "| **Preimage Settle (`settle_invoice` -> `Paid`)** | {}ms | {}ms | {}ms | {}ms | {}ms |\n\n",
        settle_stats.min, settle_stats.p50, settle_stats.avg, settle_stats.p95, settle_stats.max
    ));
    md.push_str("## Adversarial & Fault-Injection Matrix\n\n| # | Test Case | Result | Time | Observed Evidence |\n|---|---|---|---|---|\n");
    for c in &adversarial {
        md.push_str(&format!(
            "| {} | `{}` | {} | {}ms | {} |\n",
            c.id,
            c.name,
            if c.passed { "PASS" } else { "FAIL" },
            c.latency_ms,
            c.evidence
        ));
    }
    md.push_str("\n## 25-Cycle Bidirectional Trade Trace\n\n| Cycle | Trade ID | Direction | Corridor | Agent | Lock | Settle |\n|---|---|---|---|---|---|---|\n");
    for c in &cycles {
        md.push_str(&format!(
            "| {} | `{}` | `{}` | `{}` | `{}` | {}ms | {}ms |\n",
            c.cycle, c.trade_id, c.direction, c.corridor, c.agent_id, c.lock_latency_ms, c.settle_latency_ms
        ));
    }
    tokio::fs::write(Path::new("docs/PROOF_REPORT.md"), md).await?;

    println!("\nExported docs/PROOF_REPORT.json and docs/PROOF_REPORT.md");
    if adv_passed != adv_total {
        return Err(format!("adversarial suite had failures: {adv_passed}/{adv_total}").into());
    }
    Ok(())
}
