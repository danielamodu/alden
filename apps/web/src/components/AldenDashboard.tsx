"use client";

import { ccc } from "@ckb-ccc/connector-react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  BankIcon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Copy01Icon,
  Home01Icon,
  LockIcon,
  QrCodeIcon,
  RefreshIcon,
  Settings02Icon,
  Shield01Icon,
  Wallet01Icon,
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

type DashboardTab = "overview" | "convert" | "activity" | "settings";

const CORRIDOR_META: Record<
  CorridorCode,
  {
    country: string;
    currencyName: string;
    fallbackRate: number;
    rails: string[];
    accountHint: string;
  }
> = {
  IDR: {
    country: "Indonesia",
    currencyName: "Indonesian Rupiah",
    fallbackRate: 16_250,
    rails: ["BCA", "BRI", "QRIS", "Cash Desk"],
    accountHint: "e.g. BCA 8830192841",
  },
  NGN: {
    country: "Nigeria",
    currencyName: "Nigerian Naira",
    fallbackRate: 1_585,
    rails: ["GTBank", "OPay", "Kuda", "Cash Desk"],
    accountHint: "e.g. OPay 8031234567",
  },
  PHP: {
    country: "Philippines",
    currencyName: "Philippine Peso",
    fallbackRate: 58.2,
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
        label: "Completed",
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
        label: "Ready to Lock",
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

function WalletStateObserver({
  onUpdate,
}: {
  onUpdate: (info: {
    address: string | null;
    balanceCkb: string | null;
  }) => void;
}) {
  const { wallet } = ccc.useCcc();
  const signer = ccc.useSigner();

  useEffect(() => {
    let cancelled = false;
    if (!wallet || !signer) {
      onUpdate({ address: null, balanceCkb: null });
      return;
    }

    Promise.all([signer.getRecommendedAddress(), signer.getBalance()])
      .then(([addr, shannons]) => {
        if (cancelled) return;
        const ckb = Number(shannons) / 1e8;
        onUpdate({
          address: addr,
          balanceCkb: ckb.toLocaleString("en-US", { maximumFractionDigits: 2 }),
        });
      })
      .catch(() => {
        if (!cancelled) onUpdate({ address: null, balanceCkb: null });
      });

    return () => {
      cancelled = true;
    };
  }, [wallet, signer, onUpdate]);

  return null;
}

export function AldenDashboard() {
  const router = useRouter();
  const { cccReady } = useAldenContext();
  const rootRef = useRef<HTMLDivElement>(null);

  const [authorized, setAuthorized] = useState(false);
  const [tab, setTab] = useState<DashboardTab>("overview");
  const [walletInfo, setWalletInfo] = useState<{
    address: string | null;
    balanceCkb: string | null;
  }>({ address: null, balanceCkb: null });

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

  const [trade, setTrade] = useState<TradeRecord | null>(null);
  const [localPreimage, setLocalPreimage] = useState<string | null>(null);
  const [fiatReference, setFiatReference] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [scanDialogOpen, setScanDialogOpen] = useState(false);

  const walletAddress = walletInfo.address;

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
    if (aRes.status === "fulfilled") setAgents(aRes.value);
    if (hRes.status === "fulfilled") setHealth(hRes.value);
    setAgentsLoading(false);
  }, []);

  const fetchTradesHistory = useCallback(async () => {
    setTradesLoading(true);
    try {
      const list = await listTrades();
      setTrades(list);
    } catch {
      // Offline or unauthenticated session
    } finally {
      setTradesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    void fetchDashboardData();
    void fetchTradesHistory();
    const timer = window.setInterval(() => {
      void fetchDashboardData();
    }, 25_000);
    return () => window.clearInterval(timer);
  }, [authorized, fetchDashboardData, fetchTradesHistory]);

  useEffect(() => {
    if (!authorized) return;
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
  }, [authorized]);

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
      () => {},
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

  const corridorRateCards = useMemo(() => {
    return (["IDR", "NGN", "PHP"] as OnboardingCorridor[]).map((code) => {
      const meta = CORRIDOR_META[code];
      const online = agents
        .filter((a) => a.online && (a.fxRates[code] ?? 0) > 0)
        .sort((a, b) => (b.fxRates[code] ?? 0) - (a.fxRates[code] ?? 0));
      const best = online[0];
      const rate = best?.fxRates[code] ?? meta.fallbackRate;
      const feeBps = best?.feeBps ?? 15;
      return {
        code,
        country: meta.country,
        rate,
        feePct: (feeBps / 100).toFixed(2),
      };
    });
  }, [agents]);

  const maxCapFiat = useMemo(() => {
    const val = formatFiatNumeric(
      MAX_DEMO_CAP.RUSD,
      quotedRate,
      quotedFeeBps,
      "CASH_OUT",
      corridor,
    );
    return val.toLocaleString("en-US", {
      minimumFractionDigits: corridor === "IDR" ? 0 : 2,
      maximumFractionDigits: corridor === "IDR" ? 0 : 2,
    });
  }, [quotedRate, quotedFeeBps, corridor]);

  const completedTradesCount = useMemo(
    () => trades.filter((t) => t.status === "SETTLED").length,
    [trades],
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
        `Preview limit is ${MAX_DEMO_CAP[asset]} ${asset} per transfer.`,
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
          allowMpp: true,
          allowTrampoline: false,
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
            : "Protected by client-side release code",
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
          allowMpp: true,
          allowTrampoline: false,
        });

        window.localStorage.setItem(ACTIVE_TRADE_KEY, created.id);
        setLocalPreimage(null);
        setTrade(created);
        void fetchTradesHistory();
        toast.info("Dollar request created", {
          description: "Waiting for cash desk to lock funds first",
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
        err instanceof Error ? err.message : "Failed to lock hold.",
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
        "Release key not found on this device. Copy or recover your key.",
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
        description: "Scan the cash desk Release QR once verified",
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
    toast.success("Dollars unlocked", {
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
    : activeCorridorMeta.country + " Cash Desk";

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
    tab === "overview"
      ? "Overview"
      : tab === "convert"
        ? "Convert"
        : tab === "activity"
          ? "Activity"
          : "Settings";

  if (!authorized) {
    return <div className="min-h-dvh bg-[#08090a]" />;
  }

  return (
    <div
      ref={rootRef}
      className="relative grid min-h-dvh bg-[#08090a] text-[#f7f8f8] lg:h-dvh lg:overflow-hidden md:grid-cols-[232px_minmax(0,1fr)]"
    >
      <div aria-hidden className="alden-grain" />
      {cccReady ? <WalletStateObserver onUpdate={setWalletInfo} /> : null}

      {/* Left Sidebar (Preserved & Solid) */}
      <aside className="relative z-10 hidden flex-col justify-between border-r border-white/[0.06] bg-[#0b0c0f] p-5 md:flex">
        <div className="space-y-8">
          <div className="flex items-center justify-between px-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-sm font-medium tracking-[-0.02em] text-[#f7f8f8] transition-opacity hover:opacity-80"
            >
              <Image
                src="/alden-logo.png"
                alt="Alden"
                width={20}
                height={20}
                priority
                className="h-5 w-5 object-contain"
              />
              <span>Alden</span>
            </Link>
            <span
              title={
                health
                  ? `${onlineNodes}/${totalNodes} desks live`
                  : "Network live"
              }
              className={`h-2 w-2 rounded-full ${
                allOnline
                  ? "bg-[#30d158]"
                  : health
                    ? "bg-[#f5a623]"
                    : "bg-[#5c616b]"
              }`}
            />
          </div>

          <nav aria-label="Dashboard navigation" className="space-y-1 text-[13px]">
            <button
              type="button"
              onClick={() => setTab("overview")}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                tab === "overview"
                  ? "bg-white/[0.07] font-medium text-[#f7f8f8]"
                  : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              }`}
            >
              <HugeiconsIcon
                icon={Home01Icon}
                className="size-4 text-[#8a8f98]"
              />
              <span>Overview</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("convert")}
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors ${
                tab === "convert"
                  ? "bg-white/[0.07] font-medium text-[#f7f8f8]"
                  : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon
                  icon={LockIcon}
                  className="size-4 text-[#8a8f98]"
                />
                <span>Convert</span>
              </span>
              {trade && !isTradeTerminal ? (
                <span className="h-1.5 w-1.5 rounded-full bg-[#f5a623]" />
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setTab("activity")}
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors ${
                tab === "activity"
                  ? "bg-white/[0.07] font-medium text-[#f7f8f8]"
                  : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon
                  icon={Clock01Icon}
                  className="size-4 text-[#8a8f98]"
                />
                <span>Activity</span>
              </span>
              {trades.length > 0 ? (
                <span className="font-num text-[11px] text-[#5c616b]">
                  {trades.length}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setTab("settings")}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                tab === "settings"
                  ? "bg-white/[0.07] font-medium text-[#f7f8f8]"
                  : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
              }`}
            >
              <HugeiconsIcon
                icon={Settings02Icon}
                className="size-4 text-[#8a8f98]"
              />
              <span>Settings</span>
            </button>
          </nav>

          <div>
            <p className="px-2.5 text-[11px] font-medium text-[#5c616b]">
              Country
            </p>
            <div className="mt-2 space-y-1">
              {(["IDR", "NGN", "PHP"] as OnboardingCorridor[]).map((code) => {
                const selected = corridor === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectCorridor(code)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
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
        </div>

        <div className="space-y-3 border-t border-white/[0.06] pt-4">
          <CkbWalletPanel compact />
          <div className="flex items-center justify-between px-1 text-[11px] text-[#5c616b]">
            <span>Zero custody</span>
            <span className="font-mono-data">
              {health ? `${onlineNodes}/${totalNodes} live` : "Testnet"}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content — Full-Bleed Architectural Hairline Grid */}
      <main className="relative z-10 flex min-h-0 flex-col bg-[#08090a] lg:overflow-hidden">
        <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] px-6 sm:px-7">
          <div className="flex items-center gap-2.5 text-xs">
            <Link href="/" className="md:hidden">
              <Image
                src="/alden-logo.png"
                alt="Alden"
                width={18}
                height={18}
                priority
                className="h-4 w-4 object-contain"
              />
            </Link>
            <span className="font-medium text-[#f7f8f8]">{tabTitle}</span>
            <span className="text-[#5c616b]">&middot;</span>
            <span className="text-[11px] text-[#8a8f98]">
              {activeCorridorMeta.country} (
              <span className="font-mono-data">{corridor}</span>)
            </span>
          </div>

          <div className="flex items-center gap-5">
            <div className="flex items-center gap-3 text-xs md:hidden">
              {(
                ["overview", "convert", "activity", "settings"] as DashboardTab[]
              ).map((t) => (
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
              ))}
            </div>

            <span className="hidden font-num text-[11px] text-[#8a8f98] sm:inline">
              1 USD ≈{" "}
              {quotedRate.toLocaleString("en-US", {
                maximumFractionDigits: corridor === "IDR" ? 0 : 2,
              })}{" "}
              <span className="font-mono-data">{corridor}</span>
            </span>
          </div>
        </header>

        {/* TAB 1: OVERVIEW — Full-Bleed Edge-to-Edge Architectural Bento */}
        {tab === "overview" ? (
          <div className="grid flex-1 min-h-0 divide-y divide-white/[0.06] lg:grid-cols-[1.35fr_1fr] lg:divide-x lg:divide-y-0">
            {/* Left Column: Balance Band + Activity Fill + Corridor Strip */}
            <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] divide-y divide-white/[0.06]">
              {/* Row 1: Flush Balance & Quick Actions */}
              <section className="relative overflow-hidden px-6 py-5 sm:px-8 sm:py-6">
                <Image
                  src="/art/statue-base.jpg"
                  alt=""
                  aria-hidden="true"
                  fill
                  priority
                  sizes="520px"
                  quality={60}
                  className="pointer-events-none select-none object-cover object-right opacity-[0.14] grayscale"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to right, #08090a 0%, rgba(8,9,10,0.88) 54%, rgba(8,9,10,0.52) 100%)",
                  }}
                />

                <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs text-[#8a8f98]">
                      <HugeiconsIcon icon={Wallet01Icon} className="size-3.5" />
                      <span>
                        {walletInfo.balanceCkb
                          ? "Connected Wallet"
                          : "Protected Transfer Limit"}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <p className="alden-heading-silk font-num text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                        {walletInfo.balanceCkb
                          ? `${walletInfo.balanceCkb} CKB`
                          : "Up to $25.00 USD"}
                      </p>
                      <span className="font-num text-xs text-[#8a8f98]">
                        ≈ {maxCapFiat}{" "}
                        <span className="font-mono-data">{corridor}</span> max
                        per transfer
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-[#6e737d]">
                      Protected by client-side release keys · Zero custody
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <GlassButton
                      type="button"
                      size="md"
                      material="tinted"
                      pull={false}
                      onClick={() => {
                        setDirection("CASH_OUT");
                        setTab("convert");
                      }}
                      className="bg-[#e6e7e9] text-[#08090a]"
                    >
                      Cash Out
                    </GlassButton>
                    <button
                      type="button"
                      onClick={() => {
                        setDirection("CASH_IN");
                        setTab("convert");
                      }}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-[13px] font-medium text-[#f7f8f8] transition-colors hover:border-white/[0.22] hover:bg-white/[0.08]"
                    >
                      Add Dollars
                    </button>
                  </div>
                </div>
              </section>

              {/* Row 2: Expanding Recent Activity Cell */}
              <section className="relative flex min-h-0 flex-col overflow-hidden px-6 py-5 sm:px-8 sm:py-6">
                <div className="relative z-10 mb-4 flex shrink-0 items-center justify-between">
                  <h2 className="text-xs font-medium uppercase tracking-[0.08em] text-[#8a8f98]">
                    Recent Activity
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("activity")}
                    className="cursor-pointer text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                  >
                    View all &rarr;
                  </button>
                </div>

                {trade && !isTradeTerminal ? (
                  <div className="relative z-10 mb-4 flex shrink-0 items-center justify-between gap-4 border border-white/[0.1] bg-[#0d0f13] px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`h-2 w-2 rounded-full ${activeStatus?.dot ?? "bg-[#f5a623]"}`}
                      />
                      <div>
                        <p className="text-xs font-medium text-[#f7f8f8]">
                          Active Transfer · {activeStatus?.label}
                        </p>
                        <p className="font-num text-xs text-[#8a8f98]">
                          {trade.displayAmount} {trade.asset} &rarr;{" "}
                          {trade.fiatAmount}{" "}
                          <span className="font-mono-data">
                            {trade.corridor}
                          </span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("convert")}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#f7f8f8] hover:opacity-80"
                    >
                      <span>Resume</span>
                      <HugeiconsIcon
                        icon={ArrowRight02Icon}
                        className="size-3.5"
                      />
                    </button>
                  </div>
                ) : null}

                {trades.length > 0 ? (
                  <div className="relative z-10 min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto border-t border-white/[0.06]">
                    {trades.map((item) => {
                      const st = statusMeta(item.status);
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-4 py-3.5"
                        >
                          <div className="space-y-0.5">
                            <p className="font-num text-[13px] font-medium text-[#f7f8f8]">
                              {item.displayAmount} {item.asset} &rarr;{" "}
                              {item.fiatAmount}{" "}
                              <span className="font-mono-data">
                                {item.corridor}
                              </span>
                            </p>
                            <div className="flex items-center gap-2 text-[11px] text-[#8a8f98]">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                              />
                              <span>{st.label}</span>
                              <span>&middot;</span>
                              <span>
                                {item.direction === "CASH_OUT"
                                  ? "Cash Out"
                                  : "Add Dollars"}
                              </span>
                            </div>
                          </div>
                          <Link
                            href={`/receipts/${item.id}`}
                            className="inline-flex items-center gap-1 text-xs text-[#8a8f98] hover:text-[#f7f8f8]"
                          >
                            <span>Receipt</span>
                            <HugeiconsIcon
                              icon={ArrowUpRight01Icon}
                              className="size-3.5"
                            />
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="relative flex min-h-[160px] flex-1 flex-col justify-end overflow-hidden border-t border-white/[0.06] pt-4">
                    <Image
                      src="/art/amphora.jpg"
                      alt=""
                      aria-hidden="true"
                      fill
                      sizes="560px"
                      quality={60}
                      className="pointer-events-none select-none object-cover object-right opacity-[0.24] grayscale"
                    />
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: [
                          "linear-gradient(to right, #08090a 0%, rgba(8,9,10,0.82) 52%, rgba(8,9,10,0.42) 100%)",
                          "linear-gradient(to bottom, #08090a 0%, transparent 28%, rgba(8,9,10,0.88) 100%)",
                        ].join(", "),
                      }}
                    />
                    <div className="relative z-10 max-w-sm pb-2">
                      <p className="alden-heading-silk text-xl font-medium tracking-[-0.02em]">
                        No transfers yet
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#8a8f98]">
                        Your completed conversions, protected holds, and
                        verifiable receipts appear here.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab("convert")}
                        className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#f7f8f8] underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-white/60"
                      >
                        <span>Start a transfer</span>
                        <HugeiconsIcon
                          icon={ArrowRight02Icon}
                          className="size-3.5"
                        />
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Row 3: Flush 3-Column Live Corridor Rates Strip */}
              <section className="grid grid-cols-3 divide-x divide-white/[0.06]">
                {corridorRateCards.map((c) => {
                  const selected = corridor === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleSelectCorridor(c.code)}
                      className={`relative cursor-pointer px-5 py-4 text-left transition-colors sm:px-6 ${
                        selected
                          ? "bg-white/[0.05]"
                          : "bg-transparent hover:bg-white/[0.02]"
                      }`}
                    >
                      {selected ? (
                        <span
                          aria-hidden
                          className="absolute inset-x-0 top-0 h-[1.5px] bg-[#f7f8f8]"
                        />
                      ) : null}
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#f7f8f8]">
                          {c.country}
                        </span>
                        <span className="font-mono-data text-[10px] text-[#6e737d]">
                          {c.code}
                        </span>
                      </div>
                      <p className="mt-1.5 font-num text-lg font-semibold text-[#f7f8f8]">
                        {c.rate.toLocaleString("en-US", {
                          maximumFractionDigits: c.code === "IDR" ? 0 : 2,
                        })}
                      </p>
                      <p className="mt-0.5 font-num text-[11px] text-[#6e737d]">
                        {c.feePct}% fee
                      </p>
                    </button>
                  );
                })}
              </section>
            </div>

            {/* Right Column: Edge-to-Edge Quick Converter + Payout Strip */}
            <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] divide-y divide-white/[0.06] bg-[#090a0d]">
              {/* Top: Full-Height Quick Converter */}
              <section className="flex min-h-0 flex-col p-6 sm:p-7">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-medium uppercase tracking-[0.08em] text-[#8a8f98]">
                      Quick Converter
                    </h2>
                    <div className="flex items-center gap-0.5 rounded-full border border-white/[0.1] bg-white/[0.03] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setDirection("CASH_OUT")}
                        className={`cursor-pointer rounded-full px-3 py-1 transition-colors ${
                          direction === "CASH_OUT"
                            ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                            : "text-[#8a8f98] hover:text-[#f7f8f8]"
                        }`}
                      >
                        Cash Out
                      </button>
                      <button
                        type="button"
                        onClick={() => setDirection("CASH_IN")}
                        className={`cursor-pointer rounded-full px-3 py-1 transition-colors ${
                          direction === "CASH_IN"
                            ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                            : "text-[#8a8f98] hover:text-[#f7f8f8]"
                        }`}
                      >
                        Add USD
                      </button>
                    </div>
                  </div>

                  {/* Amount Input Field */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/[0.12] pb-3 focus-within:border-white/[0.4]">
                      <input
                        aria-label="Quick amount"
                        type="number"
                        min="0.1"
                        step="any"
                        max={MAX_DEMO_CAP[asset]}
                        value={amountInput}
                        onChange={(e) => {
                          setErrorMessage(null);
                          setAmountInput(e.target.value);
                        }}
                        className="w-32 bg-transparent font-num text-3xl font-semibold text-[#f7f8f8] outline-none"
                      />

                      <div className="flex items-center gap-0.5 rounded-full border border-white/[0.1] bg-white/[0.03] p-0.5 text-[11px]">
                        {(["RUSD", "CKB"] as AssetSymbol[]).map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => handleAssetChange(sym)}
                            className={`cursor-pointer rounded-full px-3 py-1 font-num transition-colors ${
                              asset === sym
                                ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                                : "text-[#8a8f98] hover:text-[#f7f8f8]"
                            }`}
                          >
                            {sym}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {QUICK_AMOUNTS[asset].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAmountInput(preset)}
                            className={`cursor-pointer rounded-lg border px-3 py-1.5 font-num text-xs font-medium transition-colors ${
                              amountInput === preset
                                ? "border-white/[0.3] bg-white/[0.12] text-[#f7f8f8]"
                                : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-[#f7f8f8]"
                            }`}
                          >
                            {preset} {asset}
                          </button>
                        ))}
                      </div>
                      <span className="font-num text-[11px] text-[#5c616b]">
                        Max {MAX_DEMO_CAP[asset]}
                      </span>
                    </div>
                  </div>

                  {/* Payout Readout */}
                  <div className="border-y border-white/[0.06] py-4">
                    <p className="text-xs text-[#8a8f98]">
                      {direction === "CASH_OUT"
                        ? "You receive in local cash"
                        : "Local cash you send"}
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="font-num text-3xl font-semibold tracking-[-0.03em] text-[#f7f8f8] sm:text-4xl">
                        <GlassCounter
                          value={fiatNumeric}
                          follow
                          format={{
                            minimumFractionDigits: corridor === "IDR" ? 0 : 2,
                            maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                          }}
                        />
                      </span>
                      <span className="font-mono-data text-xs text-[#8a8f98]">
                        {corridor}
                      </span>
                    </div>
                  </div>

                  {/* Rate & Fee Rows */}
                  <div className="divide-y divide-white/[0.06] text-xs">
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#8a8f98]">Exchange rate</span>
                      <span className="font-num font-medium text-[#f7f8f8]">
                        1 {asset} ={" "}
                        {quotedRate.toLocaleString("en-US", {
                          maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                        })}{" "}
                        <span className="font-mono-data">{corridor}</span>
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#8a8f98]">Fee</span>
                      <span className="font-num font-medium text-[#f7f8f8]">
                        {(quotedFeeBps / 100).toFixed(2)}%
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#8a8f98]">Cash desk</span>
                      <span className="font-medium text-[#f7f8f8]">
                        {matchedDeskLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <GlassButton
                    type="button"
                    size="md"
                    material="tinted"
                    pull={false}
                    onClick={() => setTab("convert")}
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
                    Continue to transfer
                  </GlassButton>
                </div>

                <div className="mt-auto border-t border-white/[0.06] pt-4">
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#5c616b]">
                    Protection
                  </p>
                  <div className="divide-y divide-white/[0.05] text-xs">
                    <div className="flex items-center justify-between py-2">
                      <span className="text-[#8a8f98]">Release control</span>
                      <span className="font-medium text-[#f7f8f8]">
                        Device only
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-[#8a8f98]">Settlement speed</span>
                      <span className="font-medium text-[#f7f8f8]">
                        Under 1 second
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-[#8a8f98]">Custody</span>
                      <span className="font-medium text-[#30d158]">
                        Zero platform hold
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Bottom: Flush Payout Destination Strip */}
              <section className="flex items-center justify-between gap-4 px-6 py-4 sm:px-7 sm:py-5">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-2 text-xs text-[#8a8f98]">
                    <HugeiconsIcon icon={BankIcon} className="size-3.5" />
                    <span>Payout destination</span>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-[#f7f8f8]">
                    {payoutSummary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className="shrink-0 cursor-pointer text-xs text-[#8a8f98] underline decoration-white/20 underline-offset-4 transition-colors hover:text-[#f7f8f8]"
                >
                  Change
                </button>
              </section>
            </div>
          </div>
        ) : null}

        {/* TAB 2: CONVERT — Full-Bleed Split Transfer Stage */}
        {tab === "convert" ? (
          <div className="grid flex-1 min-h-0 divide-y divide-white/[0.06] lg:grid-cols-[1.35fr_1fr] lg:divide-x lg:divide-y-0">
            {/* Left Stage */}
            <section className="flex min-h-0 flex-col p-6 sm:p-8">
              {!trade ? (
                <>
                  <div className="space-y-6">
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
                          Cash Out (USD → {corridor})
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
                          Add Dollars ({corridor} → USD)
                          {direction === "CASH_IN" ? (
                            <span className="absolute right-0 -bottom-[17px] left-0 h-[1.5px] bg-[#f7f8f8]" />
                          ) : null}
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5 rounded-full border border-white/[0.1] bg-white/[0.03] p-0.5 text-[11px]">
                        {(["RUSD", "CKB"] as AssetSymbol[]).map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => handleAssetChange(sym)}
                            className={`cursor-pointer rounded-full px-3 py-1 font-num transition-colors ${
                              asset === sym
                                ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                                : "text-[#8a8f98] hover:text-[#f7f8f8]"
                            }`}
                          >
                            {sym}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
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
                            className="w-28 bg-transparent font-num text-3xl font-semibold tracking-[-0.03em] text-[#f7f8f8] outline-none sm:text-4xl"
                          />
                          <span className="font-mono-data text-xs text-[#8a8f98]">
                            {asset}
                          </span>
                        </div>

                        <span className="text-[#5c616b]">&rarr;</span>

                        <div className="inline-flex items-baseline gap-2.5">
                          <span className="font-num text-[36px] leading-none font-semibold tracking-[-0.03em] text-[#f7f8f8] sm:text-[46px]">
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
                          {QUICK_AMOUNTS[asset].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setErrorMessage(null);
                                setAmountInput(preset);
                              }}
                              className={`cursor-pointer rounded-lg border px-3 py-1.5 font-num text-xs font-medium transition-colors ${
                                amountInput === preset
                                  ? "border-white/[0.3] bg-white/[0.12] text-[#f7f8f8]"
                                  : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-[#f7f8f8]"
                              }`}
                            >
                              {preset} {asset}
                            </button>
                          ))}
                        </div>

                        <span
                          className={`font-num text-[11px] ${
                            exceedsCap ? "text-[#e5484d]" : "text-[#5c616b]"
                          }`}
                        >
                          Max {MAX_DEMO_CAP[asset]} {asset}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-white/[0.06] border-t border-white/[0.07] text-[13px]">
                      <div className="flex items-center justify-between gap-4 py-3">
                        <span className="text-[#8a8f98]">Exchange rate</span>
                        <span className="font-num font-medium text-[#f7f8f8]">
                          1 {asset} ={" "}
                          {quotedRate.toLocaleString("en-US", {
                            maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                          })}{" "}
                          <span className="font-mono-data">{corridor}</span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3">
                        <span className="text-[#8a8f98]">Transfer fee</span>
                        <span className="font-num font-medium text-[#f7f8f8]">
                          {(quotedFeeBps / 100).toFixed(2)}%
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3">
                        <span className="text-[#8a8f98]">
                          Payout destination
                        </span>
                        <div className="flex items-center gap-3 text-right">
                          <span className="font-medium text-[#f7f8f8]">
                            {payoutSummary}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTab("settings")}
                            className="cursor-pointer text-xs text-[#8a8f98] underline decoration-white/20 underline-offset-4 hover:text-[#f7f8f8]"
                          >
                            Edit
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-3">
                        <span className="text-[#8a8f98]">Cash desk</span>
                        <span className="font-medium text-[#f7f8f8]">
                          {matchedDeskLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 space-y-3">
                    {errorMessage ? (
                      <p role="alert" className="text-xs text-[#e5484d]">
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
                          : "Creating request..."
                        : direction === "CASH_OUT"
                          ? "Start Protected Transfer"
                          : "Request Dollar Transfer"}
                    </GlassButton>
                  </div>

                  <div className="mt-auto grid grid-cols-3 gap-4 border-t border-white/[0.06] pt-5">
                    <div className="space-y-1">
                      <p className="font-mono-data text-[10px] uppercase tracking-[0.08em] text-[#5c616b]">
                        01 Lock funds
                      </p>
                      <p className="text-xs font-medium text-[#f7f8f8]">
                        Rate &amp; destination fixed
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-mono-data text-[10px] uppercase tracking-[0.08em] text-[#5c616b]">
                        02 Cash arrives
                      </p>
                      <p className="text-xs font-medium text-[#f7f8f8]">
                        Paid to your bank or wallet
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-mono-data text-[10px] uppercase tracking-[0.08em] text-[#5c616b]">
                        03 Slide to release
                      </p>
                      <p className="text-xs font-medium text-[#f7f8f8]">
                        Only your device unlocks
                      </p>
                    </div>
                  </div>
                </>
              ) : (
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
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#8a8f98] hover:text-[#f7f8f8]"
                        >
                          <HugeiconsIcon
                            icon={RefreshIcon}
                            className="size-3.5"
                          />
                          <span>New transfer</span>
                        </button>
                      ) : null}
                    </div>

                    <div>
                      <p className="text-xs text-[#8a8f98]">
                        {trade.direction === "CASH_OUT"
                          ? "Cash Out"
                          : "Add Dollars"}
                      </p>
                      <p className="mt-2 font-num text-3xl font-semibold tracking-[-0.03em] text-[#f7f8f8]">
                        {trade.displayAmount} {trade.asset}{" "}
                        <span className="text-[#5c616b]">&rarr;</span>{" "}
                        {trade.fiatAmount}{" "}
                        <span className="font-mono-data">{trade.corridor}</span>
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-3 border-y border-white/[0.06] py-4 text-xs">
                      {["1. Locked", "2. Cash Sent", "3. Completed"].map(
                        (label, idx) => {
                          const reached =
                            (activeStatus?.stepIndex ?? 0) >= idx + 1;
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

                    {trade.direction === "CASH_OUT" &&
                    (trade.status === "CREATED" ||
                      trade.status === "INVOICE_ISSUED") ? (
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
                    ) : null}

                    {trade.direction === "CASH_OUT" &&
                    (trade.status === "LOCKED_IN_FLIGHT" ||
                      trade.status === "FIAT_MARKED_SENT") ? (
                      <div className="space-y-3">
                        <p className="text-xs leading-relaxed text-[#8a8f98]">
                          Once local cash has arrived in{" "}
                          <span className="text-[#f7f8f8]">
                            {payoutSummary}
                          </span>
                          , slide below to complete the transfer.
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
                      <GlassButton
                        type="button"
                        size="md"
                        material="tinted"
                        pull={false}
                        onClick={() => setScanDialogOpen(true)}
                        className="w-full justify-center bg-[#e6e7e9] text-[#08090a]"
                      >
                        Scan Release QR / Claim Dollars
                      </GlassButton>
                    ) : null}

                    {trade.status === "SETTLED" ? (
                      <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-4">
                        <span className="inline-flex items-center gap-2 text-xs text-[#30d158]">
                          <HugeiconsIcon
                            icon={CheckmarkCircle02Icon}
                            className="size-4"
                          />
                          <span>
                            Completed
                            {trade.settleLatencyMs
                              ? ` in ${trade.settleLatencyMs}ms`
                              : ""}
                          </span>
                        </span>
                        <Link
                          href={`/receipts/${trade.id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f7f8f8] hover:opacity-80"
                        >
                          <span>View Receipt</span>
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
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#8a8f98] hover:text-[#e5484d]"
                      >
                        <HugeiconsIcon
                          icon={Cancel01Icon}
                          className="size-3.5"
                        />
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

            {/* Right Column: Cash Desks + Architectural Protection Strip */}
            <aside className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] divide-y divide-white/[0.06] bg-[#090a0d]">
              <div className="min-h-0 overflow-y-auto p-6 sm:p-7">
                {!trade ? (
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-medium uppercase tracking-[0.08em] text-[#8a8f98]">
                        Available Cash Desks ({corridor})
                      </h2>
                      <span className="font-mono-data text-[10px] text-[#5c616b]">
                        {rankedAgents.length > 0
                          ? `${rankedAgents.filter((r) => r.agent.online).length} online`
                          : agentsLoading
                            ? "syncing"
                            : "standard"}
                      </span>
                    </div>

                    <div className="mt-4 divide-y divide-white/[0.06] border-y border-white/[0.06]">
                      {rankedAgents.length > 0 ? (
                        rankedAgents.map(({ agent, rate }) => {
                          const selected = activeEntry?.agent.id === agent.id;
                          return (
                            <button
                              key={agent.id}
                              type="button"
                              disabled={!agent.online}
                              onClick={() => setSelectedAgentId(agent.id)}
                              className={`flex w-full cursor-pointer items-center justify-between py-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                selected
                                  ? "text-[#f7f8f8]"
                                  : "text-[#8a8f98] hover:text-[#f7f8f8]"
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      agent.online
                                        ? "bg-[#30d158]"
                                        : "bg-[#5c616b]"
                                    }`}
                                  />
                                  <span className="text-xs font-medium">
                                    {cleanDeskName(agent.displayName)}
                                  </span>
                                </div>
                                <p className="pl-3.5 text-[11px] text-[#6e737d]">
                                  {activeCorridorMeta.rails
                                    .slice(0, 3)
                                    .join(" · ")}{" "}
                                  &middot; &lt; 1s settlement
                                </p>
                              </div>
                              <div className="text-right font-num">
                                <p className="text-xs font-medium text-[#f7f8f8]">
                                  {rate.toLocaleString("en-US", {
                                    maximumFractionDigits:
                                      corridor === "IDR" ? 0 : 2,
                                  })}{" "}
                                  <span className="font-mono-data">
                                    {corridor}
                                  </span>
                                </p>
                                <p className="text-[11px] text-[#5c616b]">
                                  {(agent.feeBps / 100).toFixed(2)}% fee
                                </p>
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="flex items-center justify-between py-3.5 text-xs">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 text-[#f7f8f8]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />
                              <span className="font-medium">
                                {activeCorridorMeta.country} Cash Desk
                              </span>
                            </div>
                            <p className="pl-3.5 text-[11px] text-[#6e737d]">
                              {activeCorridorMeta.rails
                                .slice(0, 3)
                                .join(" · ")}{" "}
                              &middot; &lt; 1s settlement
                            </p>
                          </div>
                          <div className="text-right font-num">
                            <p className="font-medium text-[#f7f8f8]">
                              {activeCorridorMeta.fallbackRate.toLocaleString(
                                "en-US",
                                {
                                  maximumFractionDigits:
                                    corridor === "IDR" ? 0 : 2,
                                },
                              )}{" "}
                              <span className="font-mono-data">{corridor}</span>
                            </p>
                            <p className="text-[11px] text-[#5c616b]">
                              0.15% fee
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-6">
                      <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[#5c616b]">
                        Corridor Details
                      </p>
                      <div className="divide-y divide-white/[0.06] border-y border-white/[0.06] text-xs">
                        <div className="flex items-center justify-between py-2.5">
                          <span className="text-[#8a8f98]">Supported rails</span>
                          <span className="font-medium text-[#f7f8f8]">
                            {activeCorridorMeta.rails.join(" · ")}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <span className="text-[#8a8f98]">Transfer limit</span>
                          <span className="font-num font-medium text-[#f7f8f8]">
                            Up to {MAX_DEMO_CAP[asset]} {asset}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <span className="text-[#8a8f98]">Settlement</span>
                          <span className="font-medium text-[#30d158]">
                            Instant (&lt; 1s)
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="flex items-center gap-2">
                      <HugeiconsIcon
                        icon={Shield01Icon}
                        className="size-4 text-[#8a8f98]"
                      />
                      <h2 className="text-xs font-medium uppercase tracking-[0.08em] text-[#8a8f98]">
                        Transfer Protection
                      </h2>
                    </div>

                    <div className="divide-y divide-white/[0.06] border-y border-white/[0.06] text-xs">
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#8a8f98]">Release code</span>
                        <span className="text-[#30d158]">
                          {localPreimage
                            ? "Held on this device"
                            : trade.direction === "CASH_IN"
                              ? "Held by desk"
                              : "Missing"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-3">
                        <span className="text-[#8a8f98]">Cash desk</span>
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
                          className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-xs text-[#e5e7eb] hover:border-white/[0.2]"
                        >
                          <HugeiconsIcon
                            icon={Copy01Icon}
                            className="size-3.5"
                          />
                          <span>{copiedKey ? "Copied" : "Copy Code"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrDialogOpen(true)}
                          className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-xs text-[#e5e7eb] hover:border-white/[0.2]"
                        >
                          <HugeiconsIcon
                            icon={QrCodeIcon}
                            className="size-3.5"
                          />
                          <span>Release QR</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Architectural Protection Footer Strip */}
              <div className="relative overflow-hidden p-6 sm:p-7">
                <Image
                  src="/art/colonnade.jpg"
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="480px"
                  quality={60}
                  className="pointer-events-none select-none object-cover object-right opacity-[0.20] grayscale"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to right, #090a0d 0%, rgba(9,10,13,0.85) 60%, rgba(9,10,13,0.55) 100%)",
                  }}
                />
                <div className="relative z-10 space-y-2 text-xs text-[#8a8f98]">
                  <div className="flex items-center gap-2 text-[#f7f8f8]">
                    <HugeiconsIcon
                      icon={Shield01Icon}
                      className="size-3.5 text-[#30d158]"
                    />
                    <span className="font-medium">How you are protected</span>
                  </div>
                  <p className="leading-relaxed">
                    1. Rate and destination lock before funds move.
                    <br />
                    2. Release code stays strictly on your device.
                    <br />
                    3. Funds only release when you confirm cash arrived.
                  </p>
                </div>
              </div>

              {localPreimage ? (
                <GlassDialog open={qrDialogOpen} onOpenChange={setQrDialogOpen}>
                  <GlassDialogContent>
                    <GlassDialogTitle>Release QR Code</GlassDialogTitle>
                    <GlassDialogDescription>
                      Show this QR code to the cash desk once your cash clears.
                    </GlassDialogDescription>
                    <QrDisplay value={localPreimage} />
                    <GlassDialogFooter>
                      <GlassDialogClose variant="solid">Done</GlassDialogClose>
                    </GlassDialogFooter>
                  </GlassDialogContent>
                </GlassDialog>
              ) : null}

              {trade ? (
                <GlassDialog
                  open={scanDialogOpen}
                  onOpenChange={setScanDialogOpen}
                >
                  <GlassDialogContent>
                    <GlassDialogTitle>Scan Release QR</GlassDialogTitle>
                    <GlassDialogDescription>
                      Scan the cash desk QR code or paste the release code to
                      claim your dollars.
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

        {/* TAB 3: ACTIVITY — Full-Bleed History + Settlement Summary */}
        {tab === "activity" ? (
          <div className="grid flex-1 min-h-0 divide-y divide-white/[0.06] lg:grid-cols-[1.35fr_1fr] lg:divide-x lg:divide-y-0">
            <section className="flex min-h-0 flex-col overflow-hidden p-6 sm:p-8">
              <div className="mb-5 flex shrink-0 items-center justify-between">
                <div>
                  <h1 className="text-base font-medium text-[#f7f8f8]">
                    Transfer Activity
                  </h1>
                  <p className="mt-0.5 text-xs text-[#8a8f98]">
                    Inspect past transfers or open any verifiable receipt.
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
                <div className="min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto border-t border-white/[0.06]">
                  {trades.map((item) => {
                    const st = statusMeta(item.status);
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5 text-xs">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                            />
                            <span className={`font-medium ${st.text}`}>
                              {st.label}
                            </span>
                            <span className="text-[#5c616b]">&middot;</span>
                            <span className="text-[#8a8f98]">
                              {item.direction === "CASH_OUT"
                                ? "Cash Out"
                                : "Add Dollars"}
                            </span>
                          </div>
                          <p className="font-num text-sm font-medium text-[#f7f8f8]">
                            {item.displayAmount} {item.asset} &rarr;{" "}
                            {item.fiatAmount}{" "}
                            <span className="font-mono-data">
                              {item.corridor}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-5 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setTrade(item);
                              const recovered = loadLocalPreimage(item.id);
                              if (recovered) setLocalPreimage(recovered);
                              setTab("convert");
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
                <div className="relative flex flex-1 flex-col items-start justify-end overflow-hidden border-t border-white/[0.06] p-2 sm:p-4">
                  <Image
                    src="/art/amphora.jpg"
                    alt=""
                    aria-hidden="true"
                    fill
                    sizes="640px"
                    quality={65}
                    className="pointer-events-none select-none object-cover object-right opacity-[0.16] grayscale"
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: [
                        "linear-gradient(to right, #08090a 0%, rgba(8,9,10,0.82) 55%, rgba(8,9,10,0.45) 100%)",
                        "linear-gradient(to bottom, #08090a 0%, transparent 35%, rgba(8,9,10,0.92) 100%)",
                      ].join(", "),
                    }}
                  />
                  <div className="relative z-10 max-w-sm space-y-4">
                    <p className="alden-heading-silk text-2xl font-medium">
                      No transfers yet
                    </p>
                    <p className="text-xs leading-relaxed text-[#8a8f98]">
                      Your protected holds and verifiable receipts appear here
                      once you start a transfer.
                    </p>
                    <GlassButton
                      type="button"
                      size="md"
                      material="tinted"
                      pull={false}
                      onClick={() => setTab("convert")}
                      className="bg-[#e6e7e9] text-[#08090a]"
                    >
                      Start a Transfer
                    </GlassButton>
                  </div>
                </div>
              )}
            </section>

            {/* Right Summary Column */}
            <aside className="relative flex min-h-0 flex-col justify-between overflow-hidden bg-[#090a0d] p-6 sm:p-8">
              <div className="relative z-10 space-y-5">
                <h2 className="text-xs font-medium uppercase tracking-[0.08em] text-[#8a8f98]">
                  Summary
                </h2>
                <div className="divide-y divide-white/[0.06] border-y border-white/[0.06] text-xs">
                  <div className="flex justify-between py-3.5">
                    <span className="text-[#8a8f98]">Total transfers</span>
                    <span className="font-num font-medium text-[#f7f8f8]">
                      {trades.length}
                    </span>
                  </div>
                  <div className="flex justify-between py-3.5">
                    <span className="text-[#8a8f98]">Completed</span>
                    <span className="font-num font-medium text-[#30d158]">
                      {completedTradesCount}
                    </span>
                  </div>
                  <div className="flex justify-between py-3.5">
                    <span className="text-[#8a8f98]">Default corridor</span>
                    <span className="font-medium text-[#f7f8f8]">
                      {activeCorridorMeta.country} (
                      <span className="font-mono-data">{corridor}</span>)
                    </span>
                  </div>
                  <div className="flex justify-between py-3.5">
                    <span className="text-[#8a8f98]">Receipt verification</span>
                    <span className="text-[#f7f8f8]">Local hash check</span>
                  </div>
                </div>
              </div>

              <div className="relative -mx-6 -mb-6 mt-6 h-48 overflow-hidden sm:-mx-8 sm:-mb-8">
                <Image
                  src="/art/arch.jpg"
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="480px"
                  quality={60}
                  className="pointer-events-none select-none object-cover object-right opacity-[0.16] grayscale"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to bottom, #090a0d 0%, rgba(9,10,13,0.4) 60%, #090a0d 100%)",
                  }}
                />
              </div>
            </aside>
          </div>
        ) : null}

        {/* TAB 4: SETTINGS — Full-Bleed 2-Column Configuration */}
        {tab === "settings" ? (
          <div className="grid flex-1 min-h-0 divide-y divide-white/[0.06] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <form
              onSubmit={handleSavePreferences}
              className="flex min-h-0 flex-col p-6 sm:p-8"
            >
              <div className="space-y-6">
                <div>
                  <h1 className="text-base font-medium text-[#f7f8f8]">
                    Country &amp; Payout Settings
                  </h1>
                  <p className="mt-1 text-xs text-[#8a8f98]">
                    Saved on this device to pre-fill your future transfers.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs text-[#8a8f98]">Country</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(["IDR", "NGN", "PHP"] as OnboardingCorridor[]).map(
                      (code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => handleSelectCorridor(code)}
                          className={`h-9 cursor-pointer rounded-xl border text-xs font-medium transition-colors ${
                            corridor === code
                              ? "border-white/[0.3] bg-white/[0.12] text-[#f7f8f8]"
                              : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:border-white/[0.16] hover:text-[#f7f8f8]"
                          }`}
                        >
                          {CORRIDOR_META[code].country} ({code})
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs text-[#8a8f98]">
                    Payout method
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {activeCorridorMeta.rails.map((rail) => (
                      <button
                        key={rail}
                        type="button"
                        onClick={() => setPayoutRail(rail)}
                        className={`h-9 cursor-pointer rounded-xl border text-xs font-medium transition-colors ${
                          payoutRail === rail
                            ? "border-white/[0.3] bg-white/[0.12] text-[#f7f8f8]"
                            : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:border-white/[0.16] hover:text-[#f7f8f8]"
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
              </div>

              <div className="mt-6">
                <GlassButton
                  type="submit"
                  size="md"
                  material="tinted"
                  pull={false}
                  className="bg-[#e6e7e9] text-[#08090a]"
                >
                  Save Settings
                </GlassButton>
              </div>
            </form>

            <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] divide-y divide-white/[0.06] bg-[#090a0d]">
              <div className="space-y-6 p-6 sm:p-8">
                <div>
                  <h2 className="text-base font-medium text-[#f7f8f8]">
                    Wallet &amp; Account
                  </h2>
                  <p className="mt-1 text-xs text-[#8a8f98]">
                    Manage your JoyID passkey wallet or account session.
                  </p>
                </div>

                <div className="border-y border-white/[0.06] py-4">
                  <CkbWalletPanel />
                </div>

                <div className="divide-y divide-white/[0.06] border-b border-white/[0.06] text-xs">
                  <Link
                    href="/onboarding"
                    className="flex items-center justify-between py-3.5 text-[#a0a5af] transition-colors hover:text-[#f7f8f8]"
                  >
                    <span>Re-run onboarding setup</span>
                    <HugeiconsIcon
                      icon={ArrowRight02Icon}
                      className="size-3.5"
                    />
                  </Link>
                  <Link
                    href="/agent"
                    className="flex items-center justify-between py-3.5 text-[#a0a5af] transition-colors hover:text-[#f7f8f8]"
                  >
                    <span>Switch to Operator Console</span>
                    <HugeiconsIcon
                      icon={ArrowRight02Icon}
                      className="size-3.5"
                    />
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
                    <HugeiconsIcon
                      icon={ArrowRight02Icon}
                      className="size-3.5"
                    />
                  </button>
                </div>
              </div>

              <div className="relative h-32 overflow-hidden">
                <Image
                  src="/art/column-night.jpg"
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="480px"
                  quality={60}
                  className="pointer-events-none select-none object-cover object-center opacity-[0.14] grayscale"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090a0d] via-transparent to-[#090a0d]"
                />
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
