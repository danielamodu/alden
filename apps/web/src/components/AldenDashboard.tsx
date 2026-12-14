"use client";

import { ccc } from "@ckb-ccc/connector-react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Copy01Icon,
  Layers01Icon,
  LockIcon,
  QrCodeIcon,
  RefreshIcon,
  Settings02Icon,
  Shield01Icon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { CkbWalletPanel } from "@/components/CkbWalletPanel";
import { useAldenContext } from "@/components/Providers";
import { QrDisplay } from "@/components/QrDisplay";
import { QrScanner } from "@/components/QrScanner";
import { GlassButton, GlassSlideToConfirm } from "@/components/liquid-glass";
import { GlassCounter } from "@/components/liquid-glass/glass-counter";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { sweepFrom, sweepPage } from "@/components/liquid-glass/glass-sweep";
import { toast } from "@/components/liquid-glass/glass-toast";
import {
  cancelTrade,
  createSession,
  createTrade,
  getAgents,
  getHealth,
  getTrade,
  listTrades,
  lockTrade,
  markFiatSent,
  releaseTrade,
  subscribeTradeEvents,
  type HealthResponse,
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
import {
  clearReturningUser,
  getOnboardingProfile,
  isReturningUser,
  saveOnboardingProfile,
  type OnboardingCorridor,
} from "@/lib/session-state";

type DashboardTab = "transfers" | "activity" | "payouts";

const CORRIDOR_META: Record<
  CorridorCode,
  {
    country: string;
    currencyName: string;
    fallbackRate: number;
    defaultRailsNote: string;
    rails: string[];
    accountHint: string;
  }
> = {
  IDR: {
    country: "Indonesia",
    currencyName: "Indonesian Rupiah",
    fallbackRate: 16_250,
    defaultRailsNote: "BRI · BCA · QRIS Instant",
    rails: ["BCA", "BRI", "QRIS", "Cash Desk"],
    accountHint: "e.g. BCA 8830192841",
  },
  NGN: {
    country: "Nigeria",
    currencyName: "Nigerian Naira",
    fallbackRate: 1_585,
    defaultRailsNote: "GTBank · OPay · Cash Desks",
    rails: ["GTBank", "OPay", "Kuda", "Cash Desk"],
    accountHint: "e.g. OPay 8031234567",
  },
  PHP: {
    country: "Philippines",
    currencyName: "Philippine Peso",
    fallbackRate: 58.2,
    defaultRailsNote: "GCash · InstaPay · Cash Desks",
    rails: ["GCash", "InstaPay", "Maya", "Cash Desk"],
    accountHint: "e.g. GCash 09171234567",
  },
};

const DEFAULT_AMOUNTS: Record<AssetSymbol, string> = {
  RUSD: "10",
  CKB: "25",
};

const QUICK_AMOUNTS: Record<AssetSymbol, string[]> = {
  RUSD: ["5", "10", "25"],
  CKB: ["10", "25", "50"],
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
  corridor: CorridorCode,
): number {
  if (!Number.isFinite(amountNum) || amountNum <= 0) return 0;
  const spreadFactor =
    direction === "CASH_OUT" ? 1 - feeBps / 10_000 : 1 + feeBps / 10_000;
  const raw = amountNum * rate * spreadFactor;
  return corridor === "IDR" ? Math.round(raw) : Math.round(raw * 100) / 100;
}

function cleanDeskName(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, "").trim() || name;
}

function statusMeta(status: TradeRecord["status"]): {
  label: string;
  dot: string;
  text: string;
  stepIndex: number;
} {
  switch (status) {
    case "SETTLED":
      return {
        label: "Settled",
        dot: "bg-[#30d158]",
        text: "text-[#30d158]",
        stepIndex: 3,
      };
    case "LOCKED_IN_FLIGHT":
      return {
        label: "Protected Hold",
        dot: "bg-[#f5a623]",
        text: "text-[#f5a623]",
        stepIndex: 1,
      };
    case "FIAT_MARKED_SENT":
      return {
        label: "Cash Sent",
        dot: "bg-[#5aa9ff]",
        text: "text-[#5aa9ff]",
        stepIndex: 2,
      };
    case "INVOICE_ISSUED":
      return {
        label: "Invoice Issued",
        dot: "bg-[#8a8f98]",
        text: "text-[#f7f8f8]",
        stepIndex: 0,
      };
    case "CREATED":
      return {
        label: "Awaiting Lock",
        dot: "bg-[#8a8f98]",
        text: "text-[#f7f8f8]",
        stepIndex: 0,
      };
    case "CANCELLED":
    case "EXPIRED":
    case "FAILED":
      return {
        label: status.charAt(0) + status.slice(1).toLowerCase(),
        dot: "bg-[#e5484d]",
        text: "text-[#e5484d]",
        stepIndex: 0,
      };
  }
}

function WalletAddressObserver({
  onAddress,
}: {
  onAddress: (addr: string | null) => void;
}) {
  const { wallet } = ccc.useCcc();
  const signer = ccc.useSigner();

  useEffect(() => {
    let cancelled = false;
    if (!wallet || !signer) {
      onAddress(null);
      return;
    }
    signer
      .getRecommendedAddress()
      .then((addr) => {
        if (!cancelled) onAddress(addr);
      })
      .catch(() => {
        if (!cancelled) onAddress(null);
      });
    return () => {
      cancelled = true;
    };
  }, [wallet, signer, onAddress]);

  return null;
}

export function AldenDashboard() {
  const router = useRouter();
  const { cccReady } = useAldenContext();
  const rootRef = useRef<HTMLDivElement>(null);

  const [authorized, setAuthorized] = useState(false);
  const [tab, setTab] = useState<DashboardTab>("transfers");
  const [walletAddress, setWalletAddress] = useState<string | null>(null);

  const [corridor, setCorridor] = useState<CorridorCode>("IDR");
  const [payoutRail, setPayoutRail] = useState<string>("BCA");
  const [payoutAccount, setPayoutAccount] = useState<string>("");

  const [agents, setAgents] = useState<AgentListing[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [tradesLoading, setTradesLoading] = useState(false);

  const [direction, setDirection] = useState<TradeDirection>("CASH_OUT");
  const [asset, setAsset] = useState<AssetSymbol>("RUSD");
  const [amountInput, setAmountInput] = useState<string>(DEFAULT_AMOUNTS.RUSD);
  const [selectedAgentId, setSelectedAgentId] =
    useState<AgentId>("agent-jakarta");

  const [allowMpp, setAllowMpp] = useState(true);
  const [allowTrampoline, setAllowTrampoline] = useState(false);

  const [trade, setTrade] = useState<TradeRecord | null>(null);
  const [localPreimage, setLocalPreimage] = useState<string | null>(null);
  const [fiatReference, setFiatReference] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [scanDialogOpen, setScanDialogOpen] = useState(false);

  // Guard: require login + completed onboarding before rendering Dashboard
  useEffect(() => {
    if (!isReturningUser()) {
      router.replace("/login");
      return;
    }
    if (!getOnboardingProfile()) {
      router.replace("/onboarding");
      return;
    }
    setAuthorized(true);
  }, [router]);

  // Sync saved onboarding profile (per wallet or active local profile)
  useEffect(() => {
    const profile = getOnboardingProfile(walletAddress);
    if (!profile) return;
    setCorridor(profile.corridor);
    const corridorRails = CORRIDOR_META[profile.corridor].rails;
    if (profile.payoutRail && corridorRails.includes(profile.payoutRail)) {
      setPayoutRail(profile.payoutRail);
    } else {
      setPayoutRail(corridorRails[0]);
    }
    if (profile.payoutAccount) {
      setPayoutAccount(profile.payoutAccount);
    }
  }, [walletAddress]);

  const fetchDashboardData = useCallback(async () => {
    const [aRes, hRes] = await Promise.allSettled([getAgents(), getHealth()]);
    if (aRes.status === "fulfilled") {
      setAgents(aRes.value);
    }
    if (hRes.status === "fulfilled") {
      setHealth(hRes.value);
    }
    setAgentsLoading(false);
  }, []);

  const fetchTradesHistory = useCallback(async () => {
    setTradesLoading(true);
    try {
      const list = await listTrades();
      setTrades(list);
    } catch {
      // Backend offline or no session yet; keep quiet list state.
    } finally {
      setTradesLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboardData();
    void fetchTradesHistory();
    const timer = window.setInterval(() => {
      void fetchDashboardData();
    }, 25_000);
    return () => window.clearInterval(timer);
  }, [fetchDashboardData, fetchTradesHistory]);

  // Restore saved active transfer if reloaded mid-flight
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

  // Subscribe to real-time SSE for active transfer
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
              toast.info("Funds locked in protected hold", {
                description: ev.trade.lockLatencyMs
                  ? `Locked in ${ev.trade.lockLatencyMs}ms`
                  : "Hold active",
              });
            } else if (ev.trade.status === "FIAT_MARKED_SENT") {
              toast.info("Cash transfer marked sent", {
                description: ev.trade.fiatReference
                  ? `Ref: ${ev.trade.fiatReference}`
                  : "Verify arrival before releasing",
              });
            } else if (ev.trade.status === "SETTLED") {
              toast.success("Transfer completed", {
                description: ev.trade.settleLatencyMs
                  ? `Cleared in ${ev.trade.settleLatencyMs}ms`
                  : "Receipt ready",
              });
              void fetchTradesHistory();
            }
          }
          return ev.trade;
        });
      },
      () => {
        // Ignore transient SSE drops; reconnect handles it.
      },
    );
    return unsub;
  }, [trade?.id, trade?.status, fetchTradesHistory]);

  const requestedUnitsBigInt = useMemo(() => {
    const u = toUnits(amountInput);
    try {
      return BigInt(u);
    } catch {
      return BigInt(0);
    }
  }, [amountInput]);

  const rankedAgents = useMemo(() => {
    const fallbackRate = CORRIDOR_META[corridor].fallbackRate;
    return [...agents]
      .map((agent) => {
        const rate = agent.fxRates[corridor] ?? fallbackRate;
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

  const amountNum = useMemo(() => {
    const n = Number(amountInput.replace(/,/g, "").trim());
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amountInput]);

  const exceedsCap = amountNum > MAX_DEMO_CAP[asset];

  const quotedRate =
    activeEntry?.rate ?? CORRIDOR_META[corridor].fallbackRate;
  const quotedFeeBps = activeEntry?.agent.feeBps ?? 15;

  const fiatNumeric = useMemo(
    () =>
      formatFiatNumeric(
        amountNum,
        quotedRate,
        quotedFeeBps,
        direction,
        corridor,
      ),
    [amountNum, quotedRate, quotedFeeBps, direction, corridor],
  );

  const fiatDisplayString = useMemo(
    () =>
      fiatNumeric.toLocaleString("en-US", {
        minimumFractionDigits: corridor === "IDR" ? 0 : 2,
        maximumFractionDigits: corridor === "IDR" ? 0 : 2,
      }),
    [fiatNumeric, corridor],
  );

  const handleSelectCorridor = (next: OnboardingCorridor) => {
    setCorridor(next);
    const rails = CORRIDOR_META[next].rails;
    const savedProfile = getOnboardingProfile(walletAddress);
    if (
      savedProfile?.corridor === next &&
      savedProfile.payoutRail &&
      rails.includes(savedProfile.payoutRail)
    ) {
      setPayoutRail(savedProfile.payoutRail);
    } else if (!rails.includes(payoutRail)) {
      setPayoutRail(rails[0]);
    }
  };

  const handleAssetChange = (next: AssetSymbol) => {
    setAsset(next);
    setAmountInput(DEFAULT_AMOUNTS[next]);
  };

  const handleStartTransfer = async () => {
    setErrorMessage(null);
    const units = toUnits(amountInput);
    if (units === "0" || amountNum <= 0) {
      setErrorMessage("Enter a valid positive amount.");
      return;
    }
    if (exceedsCap) {
      setErrorMessage(
        `Public testnet limit is ${MAX_DEMO_CAP[asset]} ${asset} per transfer.`,
      );
      return;
    }

    setBusyAction("start");
    try {
      const chosenAgentId: AgentId = activeEntry?.agent.id ?? selectedAgentId;
      await createSession("customer");

      if (direction === "CASH_OUT") {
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

        const locked = await lockTrade(created.id);
        setTrade(locked);
        void fetchTradesHistory();
        toast.success("Hold locked", {
          description: locked.lockLatencyMs
            ? `Protected hold active in ${locked.lockLatencyMs}ms`
            : "Protected by client-side release key",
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
        void fetchTradesHistory();
        toast.info("Cash-in request created", {
          description: "Waiting for operator to lock funds first",
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to start transfer.";
      setErrorMessage(msg);
      toast.error("Transfer could not start", { description: msg });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetryLock = async () => {
    if (!trade) return;
    setErrorMessage(null);
    setBusyAction("lock");
    try {
      const locked = await lockTrade(trade.id);
      setTrade(locked);
      toast.success("Hold locked", {
        description: locked.lockLatencyMs
          ? `Locked in ${locked.lockLatencyMs}ms`
          : undefined,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to lock hold invoice.",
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
        "Release key not found on this device. Recover or scan your key.",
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
      rootRef.current !== null &&
      sweepPage({
        ...sweepFrom(rootRef.current),
        from: "center",
        colors: SETTLE_WAVE,
        work,
        change: applySettled,
      });

    const settled = await work;
    if (!swept) applySettled();

    void fetchTradesHistory();
    toast.success("Transfer completed", {
      description: settled.settleLatencyMs
        ? `Cleared in ${settled.settleLatencyMs}ms`
        : "Receipt ready",
    });
  };

  const handleMarkFiatSent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade) return;
    if (!fiatReference.trim()) {
      setErrorMessage("Enter your bank or transfer reference.");
      return;
    }
    setErrorMessage(null);
    setBusyAction("fiat-sent");
    try {
      const updated = await markFiatSent(trade.id, {
        fiatReference: fiatReference.trim(),
      });
      setTrade(updated);
      toast.info("Cash marked sent", {
        description: "Scan the operator's Release QR once verified",
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to mark cash sent.",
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
    void fetchTradesHistory();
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
        reason: "Cancelled on Alden Dashboard",
      });
      setTrade(cancelled);
      window.localStorage.removeItem(ACTIVE_TRADE_KEY);
      void fetchTradesHistory();
      toast.info("Transfer cancelled");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to cancel transfer.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetTrade = () => {
    window.localStorage.removeItem(ACTIVE_TRADE_KEY);
    setTrade(null);
    setLocalPreimage(null);
    setFiatReference("");
    setErrorMessage(null);
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    const existing = getOnboardingProfile(walletAddress);
    saveOnboardingProfile({
      address: walletAddress ?? existing?.address ?? "local-passkey",
      corridor,
      role: existing?.role ?? "customer",
      payoutRail,
      payoutAccount: payoutAccount.trim() || undefined,
      deskName: existing?.deskName,
      completedAt: existing?.completedAt || new Date().toISOString(),
    });
    toast.success("Preferences saved", {
      description: `${CORRIDOR_META[corridor].country} (${corridor}) · ${payoutRail}`,
    });
  };

  const handleCopyReleaseKey = async () => {
    if (!localPreimage) return;
    try {
      await navigator.clipboard.writeText(localPreimage);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const onlineNodes = health?.nodes.filter((n) => n.online).length ?? 0;
  const totalNodes = health?.nodes.length ?? 3;
  const allOnline = health !== null && onlineNodes === totalNodes;
  const activeCorridorMeta = CORRIDOR_META[corridor];
  const matchedDeskLabel = activeEntry
    ? cleanDeskName(activeEntry.agent.displayName)
    : CORRIDOR_META[corridor].country + " Desk";

  const payoutSummary = payoutAccount.trim()
    ? `${payoutRail} · ${payoutAccount.trim()}`
    : `${payoutRail} · Instant`;

  const activeStatus = trade ? statusMeta(trade.status) : null;
  const isTradeTerminal =
    trade !== null &&
    (trade.status === "SETTLED" ||
      trade.status === "CANCELLED" ||
      trade.status === "EXPIRED" ||
      trade.status === "FAILED");
  const isTradeCancellable =
    trade !== null &&
    (trade.status === "CREATED" ||
      trade.status === "INVOICE_ISSUED" ||
      trade.status === "LOCKED_IN_FLIGHT");

  const tabTitle =
    tab === "transfers"
      ? "Transfers"
      : tab === "activity"
        ? "Activity"
        : "Payouts & Settings";

  if (!authorized) {
    return <div className="min-h-dvh bg-[#08090a]" />;
  }

  return (
    <div
      ref={rootRef}
      className="relative grid min-h-dvh bg-[#08090a] text-[#f7f8f8] lg:h-dvh lg:overflow-hidden md:grid-cols-[56px_220px_minmax(0,1fr)]"
    >
      <div aria-hidden className="alden-grain" />
      {cccReady ? (
        <WalletAddressObserver onAddress={setWalletAddress} />
      ) : null}

      {/* Pane 1 — 56px Icon Rail */}
      <aside className="relative z-10 hidden flex-col items-center justify-between border-r border-white/[0.06] bg-[#0b0c0e] py-5 md:flex">
        <div className="flex flex-col items-center gap-5">
          <Link
            href="/"
            title="Alden Home"
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-opacity hover:opacity-80"
          >
            <Image
              src="/alden-logo.png"
              alt="Alden"
              width={16}
              height={16}
              priority
              className="h-4 w-4 object-contain"
            />
          </Link>

          <div className="h-px w-5 bg-white/[0.07]" />

          <button
            type="button"
            title="Transfers"
            onClick={() => setTab("transfers")}
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              tab === "transfers"
                ? "bg-white/[0.08] text-[#f7f8f8]"
                : "text-[#5c616b] hover:text-[#a0a5af]"
            }`}
          >
            <HugeiconsIcon icon={LockIcon} className="size-4" />
          </button>

          <button
            type="button"
            title="Activity"
            onClick={() => setTab("activity")}
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              tab === "activity"
                ? "bg-white/[0.08] text-[#f7f8f8]"
                : "text-[#5c616b] hover:text-[#a0a5af]"
            }`}
          >
            <HugeiconsIcon icon={Clock01Icon} className="size-4" />
          </button>

          <button
            type="button"
            title="Payouts & Settings"
            onClick={() => setTab("payouts")}
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              tab === "payouts"
                ? "bg-white/[0.08] text-[#f7f8f8]"
                : "text-[#5c616b] hover:text-[#a0a5af]"
            }`}
          >
            <HugeiconsIcon icon={Settings02Icon} className="size-4" />
          </button>

          <div className="h-px w-5 bg-white/[0.07]" />

          <Link
            href="/agent"
            title="Agent Console"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5c616b] transition-colors hover:text-[#f7f8f8]"
          >
            <HugeiconsIcon icon={Layers01Icon} className="size-4" />
          </Link>
        </div>

        <span
          title={
            health ? `${onlineNodes}/${totalNodes} desks live` : "Network status"
          }
          className={`h-2 w-2 rounded-full ${
            allOnline
              ? "bg-[#30d158]"
              : health
                ? "bg-[#f5a623]"
                : "bg-[#5c616b]"
          }`}
        />
      </aside>

      {/* Pane 2 — 220px Navigation & Corridor Sidebar */}
      <aside className="relative z-10 hidden flex-col justify-between border-r border-white/[0.06] bg-[#0c0d10] p-5 md:flex">
        <div className="space-y-7">
          <div className="flex items-center justify-between px-2">
            <Link
              href="/"
              className="text-[13px] font-medium tracking-[-0.015em] text-[#f7f8f8] hover:opacity-80"
            >
              Alden
            </Link>
            <span className="font-mono-data text-[10px] text-[#5c616b]">
              LIVE
            </span>
          </div>

          <nav aria-label="Dashboard sections" className="space-y-1 text-[12px]">
            <button
              type="button"
              onClick={() => setTab("transfers")}
              className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors ${
                tab === "transfers"
                  ? "bg-white/[0.06] font-medium text-[#f7f8f8]"
                  : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon
                  icon={LockIcon}
                  className="size-3.5 text-[#8a8f98]"
                />
                <span>Transfers</span>
              </span>
              {trade && !isTradeTerminal ? (
                <span className="h-1.5 w-1.5 rounded-full bg-[#f5a623]" />
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setTab("activity")}
              className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors ${
                tab === "activity"
                  ? "bg-white/[0.06] font-medium text-[#f7f8f8]"
                  : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon
                  icon={Clock01Icon}
                  className="size-3.5 text-[#8a8f98]"
                />
                <span>Activity</span>
              </span>
              {trades.length > 0 ? (
                <span className="font-mono-data text-[10px] text-[#5c616b]">
                  {trades.length}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setTab("payouts")}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
                tab === "payouts"
                  ? "bg-white/[0.06] font-medium text-[#f7f8f8]"
                  : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              }`}
            >
              <HugeiconsIcon
                icon={Settings02Icon}
                className="size-3.5 text-[#8a8f98]"
              />
              <span>Payouts</span>
            </button>
          </nav>

          <div>
            <p className="px-2.5 text-[11px] font-medium text-[#5c616b]">
              Corridors
            </p>
            <div className="mt-2 space-y-1">
              {(["IDR", "NGN", "PHP"] as OnboardingCorridor[]).map((code) => {
                const selected = corridor === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectCorridor(code)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left text-[12px] transition-colors ${
                      selected
                        ? "bg-white/[0.06] font-medium text-[#f7f8f8]"
                        : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
                    }`}
                  >
                    <span>{CORRIDOR_META[code].country}</span>
                    <span className="font-mono-data text-[10px] text-[#5c616b]">
                      {code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="px-2.5 text-[11px] font-medium text-[#5c616b]">
              Workspaces
            </p>
            <div className="mt-2 space-y-1 text-[12px]">
              <Link
                href="/agent"
                className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-[#8a8f98] transition-colors hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              >
                <span>Agent Console</span>
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  className="size-3 text-[#5c616b]"
                />
              </Link>
              <Link
                href="/demo"
                className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-[#8a8f98] transition-colors hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              >
                <span>Live Demo</span>
                <HugeiconsIcon
                  icon={ArrowUpRight01Icon}
                  className="size-3 text-[#5c616b]"
                />
              </Link>
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/[0.06] pt-4">
          <CkbWalletPanel compact />
          <div className="flex items-center justify-between px-1 text-[11px] text-[#5c616b]">
            <span>Zero-custody rail</span>
            <span className="font-mono-data">
              {health ? `${onlineNodes}/${totalNodes} live` : "Testnet"}
            </span>
          </div>
        </div>
      </aside>

      {/* Pane 3 — Main Workspace */}
      <main className="relative z-10 flex flex-col bg-[#0a0b0d] lg:overflow-hidden">
        {/* Workspace Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] px-6 sm:px-8">
          <div className="flex items-center gap-2 text-xs text-[#8a8f98]">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-medium text-[#f7f8f8] md:hidden"
            >
              <Image
                src="/alden-logo.png"
                alt="Alden"
                width={16}
                height={16}
                priority
                className="h-4 w-4 object-contain"
              />
            </Link>
            <span className="hidden sm:inline">Dashboard</span>
            <span className="hidden text-[#5c616b] sm:inline">&rsaquo;</span>
            <span className="font-medium text-[#f7f8f8]">{tabTitle}</span>
            <span className="text-[#5c616b]">&rsaquo;</span>
            <span className="font-mono-data text-[11px] text-[#8a8f98]">
              {activeCorridorMeta.country} · {corridor}
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Compact Mobile Nav Switcher */}
            <div className="flex items-center gap-3 text-xs md:hidden">
              {(["transfers", "activity", "payouts"] as DashboardTab[]).map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`capitalize ${
                      tab === t
                        ? "font-medium text-[#f7f8f8]"
                        : "text-[#6e737d]"
                    }`}
                  >
                    {t}
                  </button>
                ),
              )}
            </div>

            <span className="hidden font-mono-data text-[11px] text-[#8a8f98] sm:inline">
              1 USD ≈{" "}
              {quotedRate.toLocaleString("en-US", {
                maximumFractionDigits: corridor === "IDR" ? 0 : 2,
              })}{" "}
              {corridor}
            </span>

            <span className="hidden items-center gap-1.5 text-[11px] text-[#8a8f98] lg:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />
              <span>Protected hold</span>
            </span>
          </div>
        </header>

        {/* Tab 1: Transfers — Balanced 2-Column Interior Split */}
        {tab === "transfers" ? (
          <div className="grid flex-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)] lg:overflow-hidden">
            {/* Left Primary Stage */}
            <section className="flex flex-col justify-between p-6 sm:p-8 lg:overflow-y-auto">
              {!trade ? (
                <>
                  <div className="space-y-7">
                    {/* Direction & Asset Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
                      <div className="flex items-center gap-6 text-[13px]">
                        <button
                          type="button"
                          onClick={() => setDirection("CASH_OUT")}
                          className={`relative cursor-pointer pb-1 transition-colors ${
                            direction === "CASH_OUT"
                              ? "font-medium text-[#f7f8f8]"
                              : "text-[#8a8f98] hover:text-[#f7f8f8]"
                          }`}
                        >
                          Cash Out (USD → Local)
                          {direction === "CASH_OUT" ? (
                            <span className="absolute right-0 -bottom-[17px] left-0 h-[1.5px] bg-[#f7f8f8]" />
                          ) : null}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDirection("CASH_IN")}
                          className={`relative cursor-pointer pb-1 transition-colors ${
                            direction === "CASH_IN"
                              ? "font-medium text-[#f7f8f8]"
                              : "text-[#8a8f98] hover:text-[#f7f8f8]"
                          }`}
                        >
                          Cash In (Local → USD)
                          {direction === "CASH_IN" ? (
                            <span className="absolute right-0 -bottom-[17px] left-0 h-[1.5px] bg-[#f7f8f8]" />
                          ) : null}
                        </button>
                      </div>

                      <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.02] p-0.5 text-[11px]">
                        {(["RUSD", "CKB"] as AssetSymbol[]).map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => handleAssetChange(sym)}
                            className={`cursor-pointer rounded-full px-3 py-1 font-mono-data transition-colors ${
                              asset === sym
                                ? "bg-white/[0.1] font-medium text-[#f7f8f8]"
                                : "text-[#8a8f98] hover:text-[#f7f8f8]"
                            }`}
                          >
                            {sym}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Luminous Mono Conversion Hero */}
                    <div>
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
                        <div className="inline-flex items-baseline gap-2 border-b border-white/[0.14] pb-1 focus-within:border-white/[0.45]">
                          <input
                            aria-label="Transfer amount"
                            type="number"
                            min="0.1"
                            step="any"
                            max={MAX_DEMO_CAP[asset]}
                            value={amountInput}
                            onChange={(e) => {
                              setErrorMessage(null);
                              setAmountInput(e.target.value);
                            }}
                            className="w-28 bg-transparent font-mono-data text-2xl font-medium tracking-[-0.03em] text-[#f7f8f8] outline-none sm:text-3xl"
                          />
                          <span className="font-mono-data text-xs text-[#8a8f98]">
                            {asset}
                          </span>
                        </div>

                        <span className="text-[#5c616b]">&rarr;</span>

                        <div className="inline-flex items-baseline gap-2.5">
                          <span className="font-mono-data text-[34px] leading-none font-medium tracking-[-0.03em] text-[#f7f8f8] sm:text-[42px]">
                            <GlassCounter
                              value={fiatNumeric}
                              follow
                              format={{
                                minimumFractionDigits:
                                  corridor === "IDR" ? 0 : 2,
                                maximumFractionDigits:
                                  corridor === "IDR" ? 0 : 2,
                              }}
                            />
                          </span>
                          <span className="font-mono-data text-sm text-[#8a8f98]">
                            {corridor}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#5c616b]">Quick:</span>
                          {QUICK_AMOUNTS[asset].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setErrorMessage(null);
                                setAmountInput(preset);
                              }}
                              className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono-data text-[11px] transition-colors ${
                                amountInput === preset
                                  ? "border-white/[0.24] bg-white/[0.08] text-[#f7f8f8]"
                                  : "border-white/[0.07] bg-transparent text-[#8a8f98] hover:border-white/[0.15] hover:text-[#f7f8f8]"
                              }`}
                            >
                              {preset} {asset}
                            </button>
                          ))}
                        </div>

                        <span
                          className={`font-mono-data text-[11px] ${
                            exceedsCap ? "text-[#e5484d]" : "text-[#5c616b]"
                          }`}
                        >
                          Cap {MAX_DEMO_CAP[asset]} {asset}
                        </span>
                      </div>
                    </div>

                    {/* Hairline Summary Rows */}
                    <div className="divide-y divide-white/[0.06] border-t border-white/[0.07] text-[13px]">
                      <div className="flex items-center justify-between gap-4 py-3.5">
                        <span className="text-[#8a8f98]">Exchange rate</span>
                        <span className="font-mono-data text-[#f7f8f8]">
                          1 {asset} ={" "}
                          {quotedRate.toLocaleString("en-US", {
                            maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                          })}{" "}
                          {corridor}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3.5">
                        <span className="text-[#8a8f98]">Transfer fee</span>
                        <span className="font-mono-data text-[#f7f8f8]">
                          {(quotedFeeBps / 100).toFixed(2)}%
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3.5">
                        <span className="text-[#8a8f98]">
                          Payout destination
                        </span>
                        <div className="flex items-center gap-3 text-right">
                          <span className="text-[#f7f8f8]">
                            {payoutSummary}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTab("payouts")}
                            className="cursor-pointer text-xs text-[#8a8f98] underline decoration-white/20 underline-offset-4 transition-colors hover:text-[#f7f8f8]"
                          >
                            Edit
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3.5">
                        <span className="text-[#8a8f98]">Matched operator</span>
                        <span className="text-[#f7f8f8]">
                          {matchedDeskLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Primary Action Footer */}
                  <div className="mt-6 space-y-3 pt-4">
                    {errorMessage ? (
                      <p
                        role="alert"
                        className="text-xs leading-relaxed text-[#e5484d]"
                      >
                        {errorMessage}
                      </p>
                    ) : null}

                    <GlassButton
                      type="button"
                      size="md"
                      material="tinted"
                      pull={false}
                      disabled={
                        busyAction === "start" || amountNum <= 0 || exceedsCap
                      }
                      onClick={handleStartTransfer}
                      icon={
                        <HugeiconsIcon
                          icon={ArrowRight02Icon}
                          size={15}
                          strokeWidth={1.8}
                        />
                      }
                      iconPosition="end"
                      className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
                    >
                      {busyAction === "start"
                        ? direction === "CASH_OUT"
                          ? "Locking funds..."
                          : "Posting request..."
                        : direction === "CASH_OUT"
                          ? "Start Protected Transfer"
                          : "Request Cash-In Transfer"}
                    </GlassButton>
                  </div>
                </>
              ) : (
                /* Active Transfer Tracker */
                <div className="flex h-full flex-col justify-between space-y-6">
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`h-2 w-2 rounded-full ${activeStatus?.dot ?? "bg-[#8a8f98]"}`}
                        />
                        <span
                          className={`text-xs font-medium ${activeStatus?.text ?? "text-[#f7f8f8]"}`}
                        >
                          {activeStatus?.label}
                        </span>
                        <span className="text-[#5c616b]">&middot;</span>
                        <span className="font-mono-data text-xs text-[#8a8f98]">
                          {trade.id.slice(0, 12)}
                        </span>
                      </div>

                      {isTradeTerminal ? (
                        <button
                          type="button"
                          onClick={handleResetTrade}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                        >
                          <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
                          <span>New transfer</span>
                        </button>
                      ) : null}
                    </div>

                    <div>
                      <p className="text-xs text-[#8a8f98]">
                        {trade.direction === "CASH_OUT"
                          ? "Cash Out · Digital Dollars → Local Cash"
                          : "Cash In · Local Cash → Digital Dollars"}
                      </p>
                      <p className="mt-2 font-mono-data text-3xl font-medium tracking-[-0.03em] text-[#f7f8f8]">
                        {trade.displayAmount} {trade.asset}{" "}
                        <span className="text-[#5c616b]">&rarr;</span>{" "}
                        {trade.fiatAmount} {trade.corridor}
                      </p>
                    </div>

                    {/* 3-Step Horizontal Progress */}
                    <div className="grid grid-cols-3 gap-3 border-y border-white/[0.06] py-4 text-xs">
                      {["1. Funds Locked", "2. Cash Sent", "3. Released"].map(
                        (label, idx) => {
                          const stepNum = idx + 1;
                          const reached =
                            (activeStatus?.stepIndex ?? 0) >= stepNum;
                          return (
                            <div key={label} className="space-y-1.5">
                              <div
                                className={`h-[2px] rounded-full ${
                                  reached ? "bg-[#30d158]" : "bg-white/[0.1]"
                                }`}
                              />
                              <p
                                className={
                                  reached ? "text-[#f7f8f8]" : "text-[#5c616b]"
                                }
                              >
                                {label}
                              </p>
                            </div>
                          );
                        },
                      )}
                    </div>

                    {/* Retry Lock if still Created/Issued */}
                    {trade.direction === "CASH_OUT" &&
                    (trade.status === "CREATED" ||
                      trade.status === "INVOICE_ISSUED") ? (
                      <div className="space-y-3">
                        <p className="text-xs text-[#8a8f98]">
                          Invoice created — click below to lock the protected hold.
                        </p>
                        <GlassButton
                          type="button"
                          size="md"
                          material="tinted"
                          pull={false}
                          disabled={busyAction === "lock"}
                          onClick={handleRetryLock}
                          className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
                        >
                          {busyAction === "lock"
                            ? "Locking..."
                            : "Lock Protected Hold"}
                        </GlassButton>
                      </div>
                    ) : null}

                    {/* CASH_OUT Release Slider */}
                    {trade.direction === "CASH_OUT" &&
                    (trade.status === "LOCKED_IN_FLIGHT" ||
                      trade.status === "FIAT_MARKED_SENT") ? (
                      <div className="space-y-3">
                        <p className="text-xs leading-relaxed text-[#8a8f98]">
                          Once you confirm local cash has arrived in{" "}
                          <span className="text-[#f7f8f8]">
                            {payoutSummary}
                          </span>
                          , slide to release the payment.
                        </p>
                        <GlassSlideToConfirm
                          size="md"
                          fillClassName="bg-[#30d158] text-neutral-950"
                          pendingLabel="Completing transfer"
                          successLabel="Completed"
                          onConfirm={handleReleaseCashOut}
                          onConfirmError={(err) =>
                            setErrorMessage(
                              err instanceof Error
                                ? err.message
                                : "Failed to release transfer.",
                            )
                          }
                        >
                          Slide to release once cash arrives
                        </GlassSlideToConfirm>
                      </div>
                    ) : null}

                    {/* CASH_IN Waiting / Mark Fiat Sent / Claim */}
                    {trade.direction === "CASH_IN" &&
                    (trade.status === "CREATED" ||
                      trade.status === "INVOICE_ISSUED") ? (
                      <p className="text-xs text-[#8a8f98]">
                        Waiting for {matchedDeskLabel} to lock{" "}
                        {trade.displayAmount} {trade.asset} first before you
                        send cash.
                      </p>
                    ) : null}

                    {trade.direction === "CASH_IN" &&
                    trade.status === "LOCKED_IN_FLIGHT" ? (
                      <form onSubmit={handleMarkFiatSent} className="space-y-3">
                        <input
                          type="text"
                          value={fiatReference}
                          onChange={(e) => setFiatReference(e.target.value)}
                          placeholder="Bank or cash reference (e.g. BRI-88421)"
                          className="h-10 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none focus:border-white/[0.28]"
                        />
                        <GlassButton
                          type="submit"
                          size="md"
                          material="tinted"
                          pull={false}
                          disabled={busyAction === "fiat-sent"}
                          className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
                        >
                          {busyAction === "fiat-sent"
                            ? "Confirming..."
                            : "Mark Cash Sent"}
                        </GlassButton>
                      </form>
                    ) : null}

                    {trade.direction === "CASH_IN" &&
                    trade.status === "FIAT_MARKED_SENT" ? (
                      <div className="space-y-3">
                        <p className="text-xs text-[#8a8f98]">
                          Operator confirmed cash arrival. Scan or paste the
                          operator&apos;s release code to claim your funds.
                        </p>
                        <GlassButton
                          type="button"
                          size="md"
                          material="tinted"
                          pull={false}
                          onClick={() => setScanDialogOpen(true)}
                          className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
                        >
                          Scan Release QR / Claim
                        </GlassButton>
                      </div>
                    ) : null}

                    {/* Settled Receipt CTA */}
                    {trade.status === "SETTLED" ? (
                      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.06] pt-4">
                        <div className="inline-flex items-center gap-2 text-xs text-[#30d158]">
                          <HugeiconsIcon
                            icon={CheckmarkCircle02Icon}
                            className="size-4"
                          />
                          <span>
                            Settled
                            {trade.settleLatencyMs
                              ? ` in ${trade.settleLatencyMs}ms`
                              : ""}
                          </span>
                        </div>
                        <Link
                          href={`/receipts/${trade.id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f7f8f8] hover:opacity-80"
                        >
                          <span>View Verifiable Receipt</span>
                          <HugeiconsIcon
                            icon={ArrowRight02Icon}
                            className="size-3.5"
                          />
                        </Link>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-3 pt-2">
                    {errorMessage ? (
                      <p role="alert" className="text-xs text-[#e5484d]">
                        {errorMessage}
                      </p>
                    ) : null}

                    {isTradeCancellable ? (
                      <button
                        type="button"
                        disabled={busyAction === "cancel"}
                        onClick={handleCancelTrade}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#8a8f98] transition-colors hover:text-[#e5484d]"
                      >
                        <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
                        <span>
                          {busyAction === "cancel"
                            ? "Cancelling..."
                            : "Cancel transfer"}
                        </span>
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </section>

            {/* Right Context Rail */}
            <aside className="relative flex flex-col justify-between overflow-hidden border-t border-white/[0.06] bg-[#090a0c] p-6 sm:p-8 lg:border-t-0 lg:border-l lg:overflow-y-auto">
              {!trade ? (
                <>
                  <div className="space-y-7">
                    {/* Online Cash Desks */}
                    <div>
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-medium text-[#f7f8f8]">
                          Local Operators ({corridor})
                        </h2>
                        <span className="font-mono-data text-[10px] text-[#5c616b]">
                          {rankedAgents.length > 0
                            ? `${rankedAgents.filter((r) => r.agent.online).length} online`
                            : agentsLoading
                              ? "syncing"
                              : "preview"}
                        </span>
                      </div>

                      <div className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.06]">
                        {rankedAgents.length > 0 ? (
                          rankedAgents.map(
                            ({ agent, rate, capacityStr, hasLiquidity }) => {
                              const selected =
                                activeEntry?.agent.id === agent.id;
                              return (
                                <button
                                  key={agent.id}
                                  type="button"
                                  disabled={!agent.online}
                                  onClick={() => setSelectedAgentId(agent.id)}
                                  className={`flex w-full cursor-pointer items-center justify-between py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                    selected
                                      ? "text-[#f7f8f8]"
                                      : "text-[#8a8f98] hover:text-[#f7f8f8]"
                                  }`}
                                >
                                  <div className="min-w-0 pr-3">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                          agent.online
                                            ? "bg-[#30d158]"
                                            : "bg-[#5c616b]"
                                        }`}
                                      />
                                      <span className="truncate text-xs font-medium">
                                        {cleanDeskName(agent.displayName)}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 font-mono-data text-[10px] text-[#5c616b]">
                                      {formatUnits(capacityStr)} {asset} cap
                                      {!hasLiquidity ? " · Low" : ""}
                                    </p>
                                  </div>
                                  <div className="shrink-0 text-right">
                                    <p className="font-mono-data text-xs text-[#f7f8f8]">
                                      {rate.toLocaleString("en-US", {
                                        maximumFractionDigits:
                                          corridor === "IDR" ? 0 : 2,
                                      })}{" "}
                                      {corridor}
                                    </p>
                                    <p className="font-mono-data text-[10px] text-[#5c616b]">
                                      {(agent.feeBps / 100).toFixed(2)}%
                                    </p>
                                  </div>
                                </button>
                              );
                            },
                          )
                        ) : (
                          <div className="flex items-center justify-between py-3 text-xs">
                            <div>
                              <div className="flex items-center gap-2 text-[#f7f8f8]">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />
                                <span className="font-medium">
                                  {activeCorridorMeta.country} Desk
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#5c616b]">
                                {activeCorridorMeta.defaultRailsNote}
                              </p>
                            </div>
                            <div className="text-right font-mono-data">
                              <p className="text-xs text-[#f7f8f8]">
                                {activeCorridorMeta.fallbackRate.toLocaleString(
                                  "en-US",
                                  {
                                    maximumFractionDigits:
                                      corridor === "IDR" ? 0 : 2,
                                  },
                                )}{" "}
                                {corridor}
                              </p>
                              <p className="text-[10px] text-[#5c616b]">
                                0.15%
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Routing Switches */}
                    <div>
                      <h3 className="text-xs font-medium text-[#f7f8f8]">
                        Routing
                      </h3>
                      <div className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.06]">
                        <div className="flex items-center justify-between py-3">
                          <div>
                            <p className="text-xs text-[#e5e7eb]">
                              Multi-path routing
                            </p>
                            <p className="text-[11px] text-[#5c616b]">
                              Split across multiple routes
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={allowMpp}
                            aria-label="Multi-path routing"
                            onClick={() => setAllowMpp((v) => !v)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                              allowMpp
                                ? "border-white/[0.25] bg-[#e6e7e9]"
                                : "border-white/[0.12] bg-white/[0.06]"
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                                allowMpp
                                  ? "translate-x-[18px] bg-[#08090a]"
                                  : "translate-x-[3px] bg-[#8a8f98]"
                              }`}
                            />
                          </button>
                        </div>
                        <div className="flex items-center justify-between py-3">
                          <div>
                            <p className="text-xs text-[#e5e7eb]">
                              Trampoline hops
                            </p>
                            <p className="text-[11px] text-[#5c616b]">
                              Offload route pathfinding
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={allowTrampoline}
                            aria-label="Trampoline hops"
                            onClick={() => setAllowTrampoline((v) => !v)}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                              allowTrampoline
                                ? "border-white/[0.25] bg-[#e6e7e9]"
                                : "border-white/[0.12] bg-white/[0.06]"
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                                allowTrampoline
                                  ? "translate-x-[18px] bg-[#08090a]"
                                  : "translate-x-[3px] bg-[#8a8f98]"
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Subtle Halftone Classical Protection Footer */}
                  <div className="relative mt-6 overflow-hidden rounded-xl border border-white/[0.06] p-4">
                    <Image
                      src="/art/statue-base.jpg"
                      alt=""
                      aria-hidden="true"
                      fill
                      sizes="360px"
                      quality={60}
                      className="pointer-events-none select-none object-cover object-bottom opacity-[0.14] grayscale"
                    />
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090a0c] via-[#090a0c]/75 to-[#090a0c]/60"
                    />
                    <div className="relative z-10 flex items-start gap-2.5">
                      <HugeiconsIcon
                        icon={Shield01Icon}
                        className="mt-0.5 size-3.5 shrink-0 text-[#8a8f98]"
                      />
                      <p className="text-[11px] leading-relaxed text-[#9ea4ae]">
                        Zero-custody hold — your release code stays on this
                        device until local cash arrives.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                /* Active Protection & QR Handoff Panel */
                <div className="flex h-full flex-col justify-between space-y-6">
                  <div className="space-y-5">
                    <div className="flex items-center gap-2">
                      <HugeiconsIcon
                        icon={Shield01Icon}
                        className="size-4 text-[#8a8f98]"
                      />
                      <h2 className="text-xs font-medium text-[#f7f8f8]">
                        Protection &amp; QR Handoff
                      </h2>
                    </div>

                    <div className="divide-y divide-white/[0.06] border-y border-white/[0.06] text-xs">
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#8a8f98]">Hold hash</span>
                        <span className="font-mono-data text-[#f7f8f8]">
                          {trade.paymentHash
                            ? `${trade.paymentHash.slice(0, 10)}...${trade.paymentHash.slice(-6)}`
                            : "Pending"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#8a8f98]">Release key</span>
                        <span className="text-[#30d158]">
                          {localPreimage
                            ? "Held on this device"
                            : trade.direction === "CASH_IN"
                              ? "Operator custody"
                              : "Missing"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#8a8f98]">Operator</span>
                        <span className="text-[#f7f8f8]">
                          {matchedDeskLabel}
                        </span>
                      </div>
                    </div>

                    {localPreimage ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleCopyReleaseKey}
                          className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-xs text-[#e5e7eb] transition-colors hover:border-white/[0.2]"
                        >
                          <HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
                          <span>{copiedKey ? "Copied" : "Copy Key"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrDialogOpen(true)}
                          className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-xs text-[#e5e7eb] transition-colors hover:border-white/[0.2]"
                        >
                          <HugeiconsIcon icon={QrCodeIcon} className="size-3.5" />
                          <span>Release QR</span>
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <p className="text-[11px] leading-relaxed text-[#6e737d]">
                    Nobody can claim locked funds without your device release
                    key.
                  </p>
                </div>
              )}

              {/* Release QR Dialog */}
              {localPreimage ? (
                <GlassDialog open={qrDialogOpen} onOpenChange={setQrDialogOpen}>
                  <GlassDialogContent>
                    <GlassDialogTitle>Release QR Code</GlassDialogTitle>
                    <GlassDialogDescription>
                      Show this QR code to the local operator once your cash
                      clears.
                    </GlassDialogDescription>
                    <QrDisplay value={localPreimage} />
                    <GlassDialogFooter>
                      <GlassDialogClose variant="solid">Done</GlassDialogClose>
                    </GlassDialogFooter>
                  </GlassDialogContent>
                </GlassDialog>
              ) : null}

              {/* Scan Release QR Dialog (CASH_IN) */}
              {trade ? (
                <GlassDialog
                  open={scanDialogOpen}
                  onOpenChange={setScanDialogOpen}
                >
                  <GlassDialogContent>
                    <GlassDialogTitle>Scan Operator Release QR</GlassDialogTitle>
                    <GlassDialogDescription>
                      Scan the operator&apos;s QR code or paste the release key to
                      claim your funds.
                    </GlassDialogDescription>
                    <QrScanner onSubmitKey={handleReleaseCashIn} />
                    <GlassDialogFooter>
                      <GlassDialogClose variant="quiet">Cancel</GlassDialogClose>
                    </GlassDialogFooter>
                  </GlassDialogContent>
                </GlassDialog>
              ) : null}
            </aside>
          </div>
        ) : null}

        {/* Tab 2: Activity & Verifiable Receipts */}
        {tab === "activity" ? (
          <section className="flex flex-1 flex-col p-6 sm:p-8 lg:overflow-y-auto">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h1 className="text-base font-medium text-[#f7f8f8]">
                  Recent Transfers
                </h1>
                <p className="mt-0.5 text-xs text-[#8a8f98]">
                  Click any transfer to inspect or verify its receipt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchTradesHistory()}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#8a8f98] hover:text-[#f7f8f8]"
              >
                <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
                <span>{tradesLoading ? "Refreshing..." : "Refresh"}</span>
              </button>
            </div>

            {trades.length > 0 ? (
              <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                {trades.map((item) => {
                  const st = statusMeta(item.status);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5 text-xs">
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                          <span className={`font-medium ${st.text}`}>
                            {st.label}
                          </span>
                          <span className="text-[#5c616b]">&middot;</span>
                          <span className="text-[#8a8f98]">
                            {item.direction === "CASH_OUT"
                              ? "Cash Out"
                              : "Cash In"}
                          </span>
                        </div>
                        <p className="font-mono-data text-sm text-[#f7f8f8]">
                          {item.displayAmount} {item.asset} &rarr;{" "}
                          {item.fiatAmount} {item.corridor}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setTrade(item);
                            const recovered = loadLocalPreimage(item.id);
                            if (recovered) setLocalPreimage(recovered);
                            setTab("transfers");
                          }}
                          className="cursor-pointer text-[#8a8f98] hover:text-[#f7f8f8]"
                        >
                          Open
                        </button>
                        <Link
                          href={`/receipts/${item.id}`}
                          className="inline-flex items-center gap-1 font-medium text-[#f7f8f8] hover:opacity-80"
                        >
                          <span>Receipt</span>
                          <HugeiconsIcon
                            icon={ArrowRight02Icon}
                            className="size-3.5"
                          />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.06] p-10 text-center">
                <Image
                  src="/art/amphora.jpg"
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="(max-width: 1024px) 100vw, 70vw"
                  quality={65}
                  className="pointer-events-none select-none object-cover object-right opacity-[0.16] grayscale"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0a0b0d] via-[#0a0b0d]/80 to-[#0a0b0d]/55"
                />
                <div className="relative z-10 max-w-sm space-y-4">
                  <p className="alden-heading-silk text-lg font-medium">
                    No transfers yet
                  </p>
                  <p className="text-xs leading-relaxed text-[#8a8f98]">
                    Your protected holds and verifiable receipts appear here once
                    you start a transfer.
                  </p>
                  <div className="pt-1">
                    <GlassButton
                      type="button"
                      size="md"
                      material="tinted"
                      pull={false}
                      onClick={() => setTab("transfers")}
                      className="bg-[#e6e7e9] text-[#08090a]"
                    >
                      Start a Transfer
                    </GlassButton>
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : null}

        {/* Tab 3: Payouts & Preferences */}
        {tab === "payouts" ? (
          <section className="grid flex-1 gap-10 p-6 sm:p-8 lg:grid-cols-2 lg:overflow-y-auto">
            <form onSubmit={handleSavePreferences} className="space-y-6">
              <div>
                <h1 className="text-base font-medium text-[#f7f8f8]">
                  Default Corridor &amp; Payout Rail
                </h1>
                <p className="mt-1 text-xs text-[#8a8f98]">
                  Stored locally on your device to pre-fill future transfers.
                </p>
              </div>

              <div className="space-y-2">
                <span className="block text-xs text-[#8a8f98]">Country</span>
                <div className="grid grid-cols-3 gap-2">
                  {(["IDR", "NGN", "PHP"] as OnboardingCorridor[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleSelectCorridor(code)}
                      className={`h-9 cursor-pointer rounded-xl border text-xs font-medium transition-colors ${
                        corridor === code
                          ? "border-white/[0.28] bg-white/[0.08] text-[#f7f8f8]"
                          : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:text-[#f7f8f8]"
                      }`}
                    >
                      {CORRIDOR_META[code].country} ({code})
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs text-[#8a8f98]">Payout rail</span>
                <div className="grid grid-cols-2 gap-2">
                  {activeCorridorMeta.rails.map((rail) => (
                    <button
                      key={rail}
                      type="button"
                      onClick={() => setPayoutRail(rail)}
                      className={`h-9 cursor-pointer rounded-xl border text-xs font-medium transition-colors ${
                        payoutRail === rail
                          ? "border-white/[0.28] bg-white/[0.08] text-[#f7f8f8]"
                          : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:text-[#f7f8f8]"
                      }`}
                    >
                      {rail}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="dashboard-payout-account"
                  className="block text-xs text-[#8a8f98]"
                >
                  Account or mobile handle (optional)
                </label>
                <input
                  id="dashboard-payout-account"
                  type="text"
                  value={payoutAccount}
                  onChange={(e) => setPayoutAccount(e.target.value)}
                  placeholder={activeCorridorMeta.accountHint}
                  className="h-10 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none focus:border-white/[0.28]"
                />
              </div>

              <GlassButton
                type="submit"
                size="md"
                material="tinted"
                pull={false}
                className="bg-[#e6e7e9] text-[#08090a]"
              >
                Save Preferences
              </GlassButton>
            </form>

            <div className="space-y-6 border-t border-white/[0.06] pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
              <div>
                <h2 className="text-base font-medium text-[#f7f8f8]">
                  Wallet &amp; Onboarding
                </h2>
                <p className="mt-1 text-xs text-[#8a8f98]">
                  Manage your JoyID passkey connection or re-run setup.
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#0c0d10] p-4">
                <CkbWalletPanel />
              </div>

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.06] text-xs">
                <Link
                  href="/onboarding"
                  className="flex items-center justify-between py-3.5 text-[#a0a5af] transition-colors hover:text-[#f7f8f8]"
                >
                  <span>Re-run 3-step onboarding</span>
                  <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5" />
                </Link>
                <Link
                  href="/agent"
                  className="flex items-center justify-between py-3.5 text-[#a0a5af] transition-colors hover:text-[#f7f8f8]"
                >
                  <span>Switch to Agent Console</span>
                  <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    clearReturningUser();
                    router.replace("/login");
                  }}
                  className="flex w-full cursor-pointer items-center justify-between py-3.5 text-left text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                >
                  <span>Sign out</span>
                  <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5" />
                </button>
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
