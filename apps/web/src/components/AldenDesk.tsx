"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  QrCodeIcon,
  RefreshIcon,
  Settings02Icon,
  Shield01Icon,
} from "@hugeicons/core-free-icons";
import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { QrDisplay } from "@/components/QrDisplay";
import { QrScanner } from "@/components/QrScanner";
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassSlideToConfirm,
  GlassTabs,
} from "@/components/liquid-glass";
import { Switch } from "@/components/liquid-glass/controls/Switch";
import { GlassCounter } from "@/components/liquid-glass/glass-counter";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
} from "@/components/liquid-glass/glass-dialog";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";
import { sweepFrom, sweepPage } from "@/components/liquid-glass/glass-sweep";
import { toast } from "@/components/liquid-glass/glass-toast";
import {
  cancelTrade,
  createSession,
  createTrade,
  getAgents,
  getTrade,
  lockTrade,
  markFiatSent,
  releaseTrade,
  subscribeTradeEvents,
} from "@/lib/api-client";
import type {
  AgentId,
  AgentListing,
  AssetSymbol,
  CorridorCode,
  TradeDirection,
  TradeRecord,
} from "@/lib/api-types.generated";
import {
  generatePreimageAndHash,
  loadLocalPreimage,
  saveLocalPreimage,
} from "@/lib/preimage";

const CORRIDORS: { code: CorridorCode; label: string; currency: string; fallbackRate: number }[] = [
  { code: "IDR", label: "Indonesia", currency: "IDR", fallbackRate: 16_250 },
  { code: "NGN", label: "Nigeria", currency: "NGN", fallbackRate: 1_585 },
  { code: "PHP", label: "Philippines", currency: "PHP", fallbackRate: 58.2 },
];

const DEFAULT_AMOUNTS: Record<AssetSymbol, string> = {
  RUSD: "10",
  CKB: "25",
};

const MAX_DEMO_CAP: Record<AssetSymbol, number> = {
  RUSD: 25,
  CKB: 50,
};

const ACTIVE_TRADE_KEY = "alden:active_trade_id";
const SETTLE_WAVE = ["#0b4d23", "#18a34a", "#30d158", "#b9f8ca"];

function toUnits(displayAmount: string): string {
  const cleaned = displayAmount.replace(/,/g, "").trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return "0";
  return Math.round(num * 1e8).toString();
}

function formatUnits(unitsStr: string): string {
  const num = Number(unitsStr);
  if (!Number.isFinite(num)) return "0.00";
  return (num / 1e8).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatFiatNumeric(
  amountNum: number,
  rate: number,
  feeBps: number,
  direction: TradeDirection,
  corridor: CorridorCode
): number {
  if (!Number.isFinite(amountNum) || amountNum <= 0) return 0;
  const spreadFactor =
    direction === "CASH_OUT" ? 1 - feeBps / 10_000 : 1 + feeBps / 10_000;
  const raw = amountNum * rate * spreadFactor;
  return corridor === "IDR" ? Math.round(raw) : Math.round(raw * 100) / 100;
}

function statusMeta(status: TradeRecord["status"]): {
  label: string;
  dot: string;
  text: string;
} {
  switch (status) {
    case "SETTLED":
      return { label: "SETTLED", dot: "bg-[#30d158]", text: "text-[#30d158]" };
    case "LOCKED_IN_FLIGHT":
      return { label: "LOCKED IN FLIGHT", dot: "bg-[#f5a623]", text: "text-[#f5a623]" };
    case "FIAT_MARKED_SENT":
      return { label: "FIAT SENT", dot: "bg-[#5aa9ff]", text: "text-[#5aa9ff]" };
    case "INVOICE_ISSUED":
      return { label: "INVOICE ISSUED", dot: "bg-[#8a8f98]", text: "text-[#f7f8f8]" };
    case "CREATED":
      return { label: "AWAITING AGENT", dot: "bg-[#8a8f98]", text: "text-[#f7f8f8]" };
    case "CANCELLED":
    case "EXPIRED":
    case "FAILED":
      return { label: status, dot: "bg-[#e5484d]", text: "text-[#e5484d]" };
  }
}

export interface AldenDeskProps {
  initialAgents?: AgentListing[];
}

export function AldenDesk({ initialAgents = [] }: AldenDeskProps) {
  const [agents, setAgents] = useState<AgentListing[]>(initialAgents);
  const [agentsLoading, setAgentsLoading] = useState(initialAgents.length === 0);

  const [direction, setDirection] = useState<TradeDirection>("CASH_OUT");
  const [corridor, setCorridor] = useState<CorridorCode>("IDR");
  const [asset, setAsset] = useState<AssetSymbol>("RUSD");
  const [amountInput, setAmountInput] = useState<string>(DEFAULT_AMOUNTS.RUSD);
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>("agent-jakarta");

  const [allowMpp, setAllowMpp] = useState(true);
  const [allowTrampoline, setAllowTrampoline] = useState(false);

  const [trade, setTrade] = useState<TradeRecord | null>(null);
  const [localPreimage, setLocalPreimage] = useState<string | null>(null);
  const [fiatReference, setFiatReference] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [actionResetKey, setActionResetKey] = useState(0);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [scanDialogOpen, setScanDialogOpen] = useState(false);

  const deskRef = useRef<HTMLDivElement>(null);

  const fetchAgents = useCallback(async () => {
    try {
      const list = await getAgents();
      setAgents(list);
    } catch {
      // Keep previously loaded or fallback state if API is down.
    } finally {
      setAgentsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAgents();
    const timer = window.setInterval(() => void fetchAgents(), 25_000);
    return () => window.clearInterval(timer);
  }, [fetchAgents]);

  // Restore an active in-browser trade if refreshed mid-settlement
  useEffect(() => {
    const savedId = window.localStorage.getItem(ACTIVE_TRADE_KEY);
    if (!savedId) return;
    getTrade(savedId)
      .then((rec) => {
        setTrade(rec);
        const recovered = loadLocalPreimage(rec.id);
        if (recovered) setLocalPreimage(recovered);
      })
      .catch(() => {
        window.localStorage.removeItem(ACTIVE_TRADE_KEY);
      });
  }, []);

  // Live SSE updates for the active trade
  useEffect(() => {
    if (!trade) return;
    const terminal =
      trade.status === "SETTLED" ||
      trade.status === "CANCELLED" ||
      trade.status === "EXPIRED" ||
      trade.status === "FAILED";
    if (terminal) return;

    const unsub = subscribeTradeEvents(
      trade.id,
      (ev) => {
        setTrade((prev) => {
          if (prev && prev.status !== ev.trade.status) {
            if (ev.trade.status === "LOCKED_IN_FLIGHT") {
              toast.info("Funds locked in Fiber HTLC", {
                description: ev.trade.lockLatencyMs
                  ? `Locked in ${ev.trade.lockLatencyMs}ms`
                  : "Cryptographic lock active",
              });
            } else if (ev.trade.status === "FIAT_MARKED_SENT") {
              toast.info("Fiat transfer marked sent", {
                description: ev.trade.fiatReference
                  ? `Ref: ${ev.trade.fiatReference}`
                  : "Verify arrival before releasing",
              });
            } else if (ev.trade.status === "SETTLED") {
              toast.success("Settlement complete", {
                description: ev.trade.settleLatencyMs
                  ? `Cleared off-chain in ${ev.trade.settleLatencyMs}ms`
                  : "Hold invoice settled",
              });
            }
          }
          return ev.trade;
        });
      },
      () => {
        // SSE auto-reconnects; fallback refresh handles transient drops.
      }
    );
    return unsub;
  }, [trade?.id, trade?.status]);

  const requestedUnitsBigInt = useMemo(() => {
    const u = toUnits(amountInput);
    try {
      return BigInt(u);
    } catch {
      return BigInt(0);
    }
  }, [amountInput]);

  // Rank competing liquidity desks for selected corridor & direction
  const rankedAgents = useMemo(() => {
    const corridorFallback =
      CORRIDORS.find((c) => c.code === corridor)?.fallbackRate ?? 1;

    return [...agents]
      .map((agent) => {
        const rate = agent.fxRates[corridor] ?? corridorFallback;
        const capacityStr =
          direction === "CASH_OUT"
            ? agent.availableInbound
            : agent.availableOutbound;
        let hasLiquidity = true;
        try {
          hasLiquidity =
            requestedUnitsBigInt === BigInt(0) ||
            BigInt(capacityStr) >= requestedUnitsBigInt;
        } catch {
          hasLiquidity = true;
        }
        return { agent, rate, capacityStr, hasLiquidity };
      })
      .sort((a, b) => {
        if (a.agent.online !== b.agent.online) return a.agent.online ? -1 : 1;
        if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
        return direction === "CASH_OUT" ? b.rate - a.rate : a.rate - b.rate;
      });
  }, [agents, corridor, direction, requestedUnitsBigInt]);

  // Auto-select best liquid desk when corridor/direction changes
  useEffect(() => {
    if (rankedAgents.length === 0) return;
    const current = rankedAgents.find((r) => r.agent.id === selectedAgentId);
    if (!current || !current.agent.online || !current.hasLiquidity) {
      const best = rankedAgents[0];
      if (best) setSelectedAgentId(best.agent.id);
    }
  }, [rankedAgents, selectedAgentId]);

  const activeEntry =
    rankedAgents.find((r) => r.agent.id === selectedAgentId) ?? rankedAgents[0];

  const fallbackTriggered =
    rankedAgents.length > 1 &&
    !rankedAgents[0]?.hasLiquidity === false &&
    rankedAgents.some((r) => r.agent.id !== selectedAgentId && !r.hasLiquidity);

  const amountNum = useMemo(() => {
    const n = Number(amountInput.replace(/,/g, "").trim());
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amountInput]);

  const exceedsCap = amountNum > MAX_DEMO_CAP[asset];

  const quotedRate =
    activeEntry?.rate ??
    CORRIDORS.find((c) => c.code === corridor)?.fallbackRate ??
    1;
  const quotedFeeBps = activeEntry?.agent.feeBps ?? 15;

  const fiatNumeric = useMemo(
    () =>
      formatFiatNumeric(
        amountNum,
        quotedRate,
        quotedFeeBps,
        direction,
        corridor
      ),
    [amountNum, quotedRate, quotedFeeBps, direction, corridor]
  );

  const fiatDisplayString = useMemo(
    () =>
      fiatNumeric.toLocaleString("en-US", {
        minimumFractionDigits: corridor === "IDR" ? 0 : 2,
        maximumFractionDigits: corridor === "IDR" ? 0 : 2,
      }),
    [fiatNumeric, corridor]
  );

  const handleAssetChange = (next: AssetSymbol) => {
    setAsset(next);
    setAmountInput(DEFAULT_AMOUNTS[next]);
  };

  const handleStartTrade = async () => {
    setErrorMessage(null);
    const units = toUnits(amountInput);
    if (units === "0" || amountNum <= 0) {
      throw new Error("Enter a valid positive amount.");
    }
    if (exceedsCap) {
      throw new Error(
        `Public testnet cap is ${MAX_DEMO_CAP[asset]} ${asset} per trade.`
      );
    }

    const chosenAgentId: AgentId = activeEntry?.agent.id ?? selectedAgentId;
    await createSession("customer");

    if (direction === "CASH_OUT") {
      // 1. Client-side WebCrypto 32B secret — server NEVER receives preimage here.
      const { preimage, paymentHash } = await generatePreimageAndHash();

      const created = await createTrade({
        direction: "CASH_OUT",
        corridor,
        asset,
        amountUnits: units,
        displayAmount: amountInput.trim(),
        fiatAmount: fiatDisplayString.replace(/,/g, ""),
        agentId: chosenAgentId,
        paymentHash,
        allowMpp,
        allowTrampoline,
      });

      saveLocalPreimage(created.id, preimage);
      window.localStorage.setItem(ACTIVE_TRADE_KEY, created.id);
      setLocalPreimage(preimage);
      setTrade(created);

      // 2. Lock Hold Invoice immediately over Fiber
      const locked = await lockTrade(created.id);
      setTrade(locked);
      toast.success("Hold invoice locked", {
        description: locked.lockLatencyMs
          ? `Fiber HTLC active in ${locked.lockLatencyMs}ms`
          : "Protected by client-side preimage custody",
      });
    } else {
      const created = await createTrade({
        direction: "CASH_IN",
        corridor,
        asset,
        amountUnits: units,
        displayAmount: amountInput.trim(),
        fiatAmount: fiatDisplayString.replace(/,/g, ""),
        agentId: chosenAgentId,
        paymentHash: null,
        allowMpp,
        allowTrampoline,
      });

      window.localStorage.setItem(ACTIVE_TRADE_KEY, created.id);
      setLocalPreimage(null);
      setTrade(created);
      toast.info("Cash-in request created", {
        description: "Waiting for desk operator to lock funds",
      });
    }
  };

  const handleRetryLock = async () => {
    if (!trade) return;
    setErrorMessage(null);
    setBusyAction("lock");
    try {
      const locked = await lockTrade(trade.id);
      setTrade(locked);
      toast.success("Hold invoice locked", {
        description: locked.lockLatencyMs
          ? `Locked in ${locked.lockLatencyMs}ms`
          : undefined,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to lock Hold Invoice."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleReleaseCashOut = async () => {
    if (!trade) return;
    const secret = localPreimage ?? loadLocalPreimage(trade.id);
    if (!secret) {
      throw new Error(
        "Release key not found in browser storage. Recover or paste your 0x preimage."
      );
    }

    let settledRecord: TradeRecord | null = null;
    const work = releaseTrade(trade.id, { preimage: secret }).then((res) => {
      settledRecord = res;
      return res;
    });

    const applySettled = () => {
      if (!settledRecord) return;
      flushSync(() => {
        setTrade(settledRecord);
      });
    };

    const swept =
      deskRef.current !== null &&
      sweepPage({
        ...sweepFrom(deskRef.current),
        from: "center",
        colors: SETTLE_WAVE,
        work,
        change: applySettled,
      });

    const settled = await work;
    if (!swept) {
      applySettled();
    }

    toast.success("Trade settled off-chain", {
      description: settled.settleLatencyMs
        ? `Cleared in ${settled.settleLatencyMs}ms`
        : "Cryptographic receipt ready",
    });
  };

  const handleMarkFiatSent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade) return;
    if (!fiatReference.trim()) {
      setErrorMessage("Enter a bank transfer or cash desk reference.");
      return;
    }
    setErrorMessage(null);
    setBusyAction("fiat-sent");
    try {
      const updated = await markFiatSent(trade.id, {
        fiatReference: fiatReference.trim(),
      });
      setTrade(updated);
      toast.info("Fiat transfer marked sent", {
        description: "Scan the agent's Release QR once confirmed",
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to mark fiat sent."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleReleaseCashIn = async (preimageHex: string) => {
    if (!trade) return;
    setErrorMessage(null);
    const settled = await releaseTrade(trade.id, { preimage: preimageHex });
    setScanDialogOpen(false);
    setTrade(settled);
    toast.success("Cash-in settled", {
      description: settled.settleLatencyMs
        ? `${settled.displayAmount} ${settled.asset} unlocked in ${settled.settleLatencyMs}ms`
        : undefined,
    });
  };

  const handleCancelTrade = async () => {
    if (!trade) return;
    setErrorMessage(null);
    setBusyAction("cancel");
    try {
      const cancelled = await cancelTrade(trade.id, {
        reason: "Customer cancelled on Alden Desk",
      });
      setTrade(cancelled);
      window.localStorage.removeItem(ACTIVE_TRADE_KEY);
      toast.info("Trade cancelled");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to cancel trade."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = () => {
    window.localStorage.removeItem(ACTIVE_TRADE_KEY);
    setTrade(null);
    setLocalPreimage(null);
    setFiatReference("");
    setErrorMessage(null);
    setActionResetKey((k) => k + 1);
  };

  const handleCopyKey = async () => {
    if (!localPreimage) return;
    try {
      await navigator.clipboard.writeText(localPreimage);
      setCopiedKey(true);
      toast.success("Recovery key copied", {
        description: "Stored only in your browser",
      });
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Ignore clipboard restriction errors.
    }
  };

  const activeStep = useMemo(() => {
    if (!trade) return 0;
    if (trade.status === "SETTLED") return 3;
    if (
      trade.status === "LOCKED_IN_FLIGHT" ||
      trade.status === "FIAT_MARKED_SENT"
    ) {
      return 2;
    }
    return 1;
  }, [trade]);

  return (
    <div
      ref={deskRef}
      className="relative rounded-2xl border border-white/[0.1] bg-[#0e0f11]/95 p-5 sm:p-6"
    >
      {/* Top Control Row — 40px (md) */}
      <div className="flex items-center justify-between gap-3">
        <GlassTabs
          aria-label="Settlement direction"
          size="md"
          value={trade ? trade.direction : direction}
          onValueChange={(val) => {
            if (!trade) setDirection(val as TradeDirection);
          }}
          highlightClassName="bg-white/15"
          options={[
            { value: "CASH_OUT", label: "Cash Out" },
            { value: "CASH_IN", label: "Cash In" },
          ]}
        />

        <div className="flex items-center gap-2">
          {trade ? (
            <GlassButton
              size="md"
              material="clear"
              aria-label="Start new trade"
              onClick={handleReset}
              icon={<HugeiconsIcon icon={RefreshIcon} />}
              className="w-10 !px-0"
            />
          ) : (
            <GlassPopover from="top">
              <GlassPopoverTrigger
                aria-label="Routing options"
                className="!h-10 !w-10 !px-0 border-white/[0.1] bg-white/[0.05] text-[#f7f8f8]"
              >
                <HugeiconsIcon icon={Settings02Icon} />
              </GlassPopoverTrigger>
              <GlassPopoverContent
                over="edge"
                side="bottom"
                align="end"
                className="w-72"
              >
                <GlassPopoverTitle className="text-sm">
                  Fiber Routing Preferences
                </GlassPopoverTitle>
                <GlassPopoverDescription className="text-xs">
                  Optional protocol flags passed to Fiber v0.10.1 invoices.
                </GlassPopoverDescription>
                <div className="space-y-3 py-1">
                  <Switch
                    size="sm"
                    label="Multi-Part Payment (MPP)"
                    description="Split across channels if needed"
                    checked={allowMpp}
                    onChange={setAllowMpp}
                  />
                  <Switch
                    size="sm"
                    label="Trampoline Routing"
                    description="Delegate multi-hop pathfinding"
                    checked={allowTrampoline}
                    onChange={setAllowTrampoline}
                  />
                </div>
                <div className="flex justify-end">
                  <GlassPopoverClose>Done</GlassPopoverClose>
                </div>
              </GlassPopoverContent>
            </GlassPopover>
          )}
        </div>
      </div>

      {/* Idle Configuration State */}
      {!trade && (
        <div className="mt-5 space-y-5">
          {/* Corridor & Asset Row — 40px (md) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <GlassTabs
              aria-label="Local currency corridor"
              size="md"
              value={corridor}
              onValueChange={(val) => setCorridor(val as CorridorCode)}
              highlightClassName="bg-white/15"
              options={[
                { value: "IDR", label: "IDR" },
                { value: "NGN", label: "NGN" },
                { value: "PHP", label: "PHP" },
              ]}
            />

            <GlassTabs
              aria-label="Settlement asset"
              size="md"
              value={asset}
              onValueChange={(val) => handleAssetChange(val as AssetSymbol)}
              highlightClassName="bg-white/15"
              options={[
                { value: "RUSD", label: "RUSD" },
                { value: "CKB", label: "CKB" },
              ]}
            />
          </div>

          {/* Amount Input + Rolling Quote */}
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#141517] p-4">
            <div className="flex items-center justify-between text-xs text-[#8a8f98]">
              <span>
                {direction === "CASH_OUT" ? "You lock" : "You receive"}
              </span>
              <span className="font-mono-data text-[11px] text-[#5c616b]">
                Max {MAX_DEMO_CAP[asset]} {asset}
              </span>
            </div>

            <GlassInput
              size="lg"
              type="text"
              inputMode="decimal"
              aria-label="Amount"
              value={amountInput}
              onValueChange={(val) => {
                setErrorMessage(null);
                setAmountInput(val);
              }}
              clearLabel="Clear amount"
              end={
                <span className="font-mono-data text-xs font-medium text-[#8a8f98]">
                  {asset}
                </span>
              }
              className="w-full"
              inputClassName="font-mono-data text-lg font-medium"
            />

            {exceedsCap && (
              <p className="text-xs text-[#f5a623]">
                Testnet cap is {MAX_DEMO_CAP[asset]} {asset} per trade.
              </p>
            )}

            <div className="flex items-baseline justify-between border-t border-white/[0.06] pt-3">
              <div>
                <p className="text-xs text-[#8a8f98]">
                  {direction === "CASH_OUT" ? "Fiat payout" : "Fiat to send"}
                </p>
                <p className="mt-1 font-mono-data text-[11px] text-[#5c616b]">
                  1 {asset} ={" "}
                  {quotedRate.toLocaleString("en-US", {
                    maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                  })}{" "}
                  {corridor} · {(quotedFeeBps / 100).toFixed(2)}% spread
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono-data text-2xl font-medium tracking-[-0.03em] text-[#f7f8f8] sm:text-3xl">
                  <GlassCounter
                    value={fiatNumeric}
                    follow
                    locales="en-US"
                    format={{
                      minimumFractionDigits: corridor === "IDR" ? 0 : 2,
                      maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                    }}
                  />{" "}
                  <span className="text-sm font-normal text-[#8a8f98]">
                    {corridor}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Competing Liquidity Desks */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#8a8f98]">
              <span>Competing liquidity desks</span>
              {fallbackTriggered && (
                <span className="font-mono-data text-[11px] text-[#30d158]">
                  Smart fallback active
                </span>
              )}
            </div>

            {agentsLoading ? (
              <div className="h-[104px] animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.02]" />
            ) : rankedAgents.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#141517] px-3.5 py-3 text-xs text-[#8a8f98]">
                Connect <code className="font-mono-data text-[#f7f8f8]">kasa-api :4000</code> to quote live Fiber desks.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#141517]">
                {rankedAgents.map(({ agent, rate, capacityStr, hasLiquidity }) => {
                  const selected = activeEntry?.agent.id === agent.id;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      disabled={!agent.online}
                      onClick={() => setSelectedAgentId(agent.id)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? "bg-white/[0.06]"
                          : "hover:bg-white/[0.03]"
                      } disabled:cursor-not-allowed disabled:opacity-45`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              agent.online ? "bg-[#30d158]" : "bg-[#5c616b]"
                            }`}
                          />
                          <span className="truncate text-xs font-medium text-[#f7f8f8]">
                            {agent.displayName}
                          </span>
                          {!hasLiquidity && (
                            <span className="rounded bg-[#f5a623]/15 px-1.5 py-0.5 font-mono-data text-[10px] text-[#f5a623]">
                              Low cap
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono-data text-[11px] text-[#5c616b]">
                          {agent.routeHops} hops · {formatUnits(capacityStr)}{" "}
                          {asset} cap
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="font-mono-data text-xs font-medium text-[#f7f8f8]">
                          {rate.toLocaleString("en-US", {
                            maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                          })}{" "}
                          {corridor}
                        </p>
                        <p className="font-mono-data text-[10px] text-[#8a8f98]">
                          {(agent.feeBps / 100).toFixed(2)}% fee
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-[#e5484d]/30 bg-[#e5484d]/10 px-3.5 py-2.5 text-xs text-[#e5484d]">
              {errorMessage}
            </div>
          )}

          {/* Primary Async Action — Single GlassActionButton on screen */}
          <GlassActionButton
            resetKey={actionResetKey}
            size="lg"
            material="tinted"
            disabled={amountNum <= 0 || exceedsCap}
            className="w-full bg-white text-neutral-950"
            pendingLabel={
              direction === "CASH_OUT" ? "Locking via Fiber" : "Posting request"
            }
            successLabel={
              direction === "CASH_OUT" ? "Locked" : "Requested"
            }
            errorLabel="Retry"
            onAction={handleStartTrade}
            onActionError={(err) =>
              setErrorMessage(
                err instanceof Error ? err.message : "Unable to start trade."
              )
            }
          >
            {direction === "CASH_OUT"
              ? `Lock ${amountInput || "0"} ${asset}`
              : `Request ${amountInput || "0"} ${asset}`}
          </GlassActionButton>

          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#5c616b]">
            <HugeiconsIcon icon={Shield01Icon} className="size-3.5" />
            <span>
              {direction === "CASH_OUT"
                ? "Your 32-byte release key never leaves this browser until fiat arrives."
                : "Desk locks stablecoins onto your Hold Invoice before you send fiat."}
            </span>
          </p>
        </div>
      )}

      {/* Active / Settled Trade Lifecycle */}
      {trade && (
        <div className="mt-5 space-y-4">
          {/* Status + Telemetry Strip */}
          {(() => {
            const meta = statusMeta(trade.status);
            return (
              <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#141517] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                  <span
                    className={`font-mono-data text-[11px] font-medium tracking-[0.08em] ${meta.text}`}
                  >
                    {meta.label}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono-data text-[11px] text-[#8a8f98]">
                  {trade.lockLatencyMs !== null && (
                    <span>lock {trade.lockLatencyMs}ms</span>
                  )}
                  {trade.settleLatencyMs !== null && (
                    <span className="text-[#30d158]">
                      settle {trade.settleLatencyMs}ms
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          {/* 3-Step Horizontal Progress Rail */}
          <div className="grid grid-cols-3 gap-2 font-mono-data text-[11px]">
            {[
              { step: 1, label: "1. Lock" },
              { step: 2, label: "2. Fiat" },
              { step: 3, label: "3. Release" },
            ].map((item) => {
              const reached = activeStep >= item.step;
              return (
                <div
                  key={item.step}
                  className={`rounded-lg border px-2.5 py-1.5 text-center transition-colors ${
                    reached
                      ? "border-white/[0.18] bg-white/[0.07] text-[#f7f8f8]"
                      : "border-white/[0.06] bg-transparent text-[#5c616b]"
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>

          {/* Summary Card */}
          <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#141517] p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[#8a8f98]">
                {trade.direction === "CASH_OUT" ? "Locked" : "Receiving"}
              </span>
              <span className="font-mono-data text-base font-medium text-[#f7f8f8]">
                {trade.displayAmount} {trade.asset}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[#8a8f98]">Fiat amount</span>
              <span className="font-mono-data text-base font-medium text-[#f7f8f8]">
                {Number(trade.fiatAmount).toLocaleString("en-US")}{" "}
                {trade.corridor}
              </span>
            </div>
            {trade.paymentHash && (
              <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px]">
                <span className="text-[#5c616b]">Payment hash</span>
                <span className="font-mono-data text-[#8a8f98]">
                  {trade.paymentHash.slice(0, 10)}…{trade.paymentHash.slice(-8)}
                </span>
              </div>
            )}
          </div>

          {/* CASH_OUT Controls */}
          {trade.direction === "CASH_OUT" &&
            trade.status === "INVOICE_ISSUED" && (
              <GlassButton
                size="lg"
                material="tinted"
                className="w-full bg-white text-neutral-950"
                disabled={busyAction === "lock"}
                onClick={handleRetryLock}
              >
                {busyAction === "lock" ? "Locking HTLC…" : "Lock Funds via Fiber"}
              </GlassButton>
            )}

          {trade.direction === "CASH_OUT" &&
            (trade.status === "LOCKED_IN_FLIGHT" ||
              trade.status === "FIAT_MARKED_SENT") && (
              <div className="space-y-3">
                {localPreimage && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <GlassButtonGroup aria-label="Recovery actions" size="md">
                      <GlassButtonGroupItem onClick={handleCopyKey}>
                        <HugeiconsIcon
                          icon={copiedKey ? CheckmarkCircle02Icon : Copy01Icon}
                        />
                        {copiedKey ? "Copied" : "Copy Key"}
                      </GlassButtonGroupItem>
                      <GlassButtonGroupItem
                        onClick={() => setQrDialogOpen(true)}
                      >
                        <HugeiconsIcon icon={QrCodeIcon} />
                        Release QR
                      </GlassButtonGroupItem>
                    </GlassButtonGroup>

                    <GlassDialog
                      open={qrDialogOpen}
                      onOpenChange={setQrDialogOpen}
                    >
                      <GlassDialogContent>
                        <GlassDialogTitle>Release QR Code</GlassDialogTitle>
                        <GlassDialogDescription>
                          Let the desk operator scan this QR in person once your
                          fiat clears.
                        </GlassDialogDescription>
                        <QrDisplay value={localPreimage} />
                        <GlassDialogFooter>
                          <GlassDialogClose variant="solid">
                            Done
                          </GlassDialogClose>
                        </GlassDialogFooter>
                      </GlassDialogContent>
                    </GlassDialog>
                  </div>
                )}

                <GlassSlideToConfirm
                  size="md"
                  fillClassName="bg-[#30d158] text-neutral-950"
                  pendingLabel="Settling HTLC"
                  successLabel="Settled"
                  onConfirm={handleReleaseCashOut}
                  onConfirmError={(err) =>
                    setErrorMessage(
                      err instanceof Error
                        ? err.message
                        : "Failed to release preimage."
                    )
                  }
                >
                  Slide to release funds
                </GlassSlideToConfirm>
              </div>
            )}

          {/* CASH_IN Controls */}
          {trade.direction === "CASH_IN" &&
            (trade.status === "CREATED" || trade.status === "INVOICE_ISSUED") && (
              <div className="rounded-xl border border-white/[0.08] bg-[#141517] px-3.5 py-3 text-xs text-[#8a8f98]">
                Waiting for the liquidity desk to lock {trade.displayAmount}{" "}
                {trade.asset} onto your Hold Invoice…
              </div>
            )}

          {trade.direction === "CASH_IN" &&
            trade.status === "LOCKED_IN_FLIGHT" && (
              <form onSubmit={handleMarkFiatSent} className="space-y-3">
                <GlassInput
                  size="lg"
                  value={fiatReference}
                  onValueChange={setFiatReference}
                  placeholder="Bank / transfer reference (e.g. BRI-88421)"
                  clearLabel="Clear reference"
                  className="w-full"
                />
                <GlassButton
                  type="submit"
                  size="lg"
                  material="tinted"
                  className="w-full bg-white text-neutral-950"
                  disabled={busyAction === "fiat-sent"}
                >
                  {busyAction === "fiat-sent"
                    ? "Confirming…"
                    : "Mark Fiat Sent"}
                </GlassButton>
              </form>
            )}

          {trade.direction === "CASH_IN" &&
            trade.status === "FIAT_MARKED_SENT" && (
              <GlassDialog
                open={scanDialogOpen}
                onOpenChange={setScanDialogOpen}
              >
                <GlassDialogTrigger
                  size="lg"
                  material="tinted"
                  className="w-full bg-white text-neutral-950"
                  icon={<HugeiconsIcon icon={QrCodeIcon} />}
                  iconPosition="start"
                >
                  Scan Desk Release QR
                </GlassDialogTrigger>
                <GlassDialogContent>
                  <GlassDialogTitle>Claim {trade.asset}</GlassDialogTitle>
                  <GlassDialogDescription>
                    Scan the desk operator&apos;s QR code or paste their 32-byte
                    release key to settle off-chain.
                  </GlassDialogDescription>
                  <QrScanner
                    onSubmitKey={handleReleaseCashIn}
                    submitLabel={`Claim ${trade.displayAmount} ${trade.asset}`}
                  />
                  <GlassDialogFooter>
                    <GlassDialogClose>Cancel</GlassDialogClose>
                  </GlassDialogFooter>
                </GlassDialogContent>
              </GlassDialog>
            )}

          {/* Cancellable states */}
          {(trade.status === "CREATED" ||
            trade.status === "INVOICE_ISSUED") && (
            <div className="flex justify-end">
              <GlassButton
                size="sm"
                material="clear"
                disabled={busyAction === "cancel"}
                onClick={handleCancelTrade}
                icon={<HugeiconsIcon icon={Cancel01Icon} />}
                iconPosition="start"
              >
                {busyAction === "cancel" ? "Cancelling…" : "Cancel trade"}
              </GlassButton>
            </div>
          )}

          {/* Settled / Terminal State */}
          {trade.status === "SETTLED" && (
            <div className="space-y-3 rounded-xl border border-[#30d158]/25 bg-[#30d158]/10 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[#30d158]">
                <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-4" />
                <span>Off-chain HTLC settled</span>
              </div>
              <p className="text-xs text-[#8a8f98]">
                Cryptographic preimage matched on-node. Verify SHA-256 hash and
                Pudge Explorer channel outpoints on the receipt.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <GlassButton
                  asChild
                  size="md"
                  material="tinted"
                  className="bg-white text-neutral-950"
                  icon={<HugeiconsIcon icon={ArrowRight02Icon} />}
                >
                  <Link href={`/receipts/${trade.id}`}>View Receipt</Link>
                </GlassButton>
                <GlassButton size="md" material="clear" onClick={handleReset}>
                  New Trade
                </GlassButton>
              </div>
            </div>
          )}

          {(trade.status === "CANCELLED" ||
            trade.status === "EXPIRED" ||
            trade.status === "FAILED") && (
            <div className="space-y-3 rounded-xl border border-[#e5484d]/25 bg-[#e5484d]/10 p-4">
              <p className="text-xs text-[#e5484d]">
                {trade.errorMessage ?? `Trade ended with status ${trade.status}.`}
              </p>
              <GlassButton size="md" onClick={handleReset}>
                Start New Trade
              </GlassButton>
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl border border-[#e5484d]/30 bg-[#e5484d]/10 px-3.5 py-2.5 text-xs text-[#e5484d]">
              {errorMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
