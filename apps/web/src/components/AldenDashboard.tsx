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
    homeDeskKeyword: string;
    fallbackRate: number;
    rails: string[];
    accountHint: string;
  }
> = {
  IDR: {
    country: "Indonesia",
    currencyName: "Indonesian Rupiah",
    homeDeskKeyword: "jakarta",
    fallbackRate: 16_250,
    rails: ["BCA", "BRI", "QRIS", "Cash Desk"],
    accountHint: "e.g. BCA 8830192841",
  },
  NGN: {
    country: "Nigeria",
    currencyName: "Nigerian Naira",
    homeDeskKeyword: "lagos",
    fallbackRate: 1_585,
    rails: ["GTBank", "OPay", "Kuda", "Cash Desk"],
    accountHint: "e.g. OPay 8031234567",
  },
  PHP: {
    country: "Philippines",
    currencyName: "Philippine Peso",
    homeDeskKeyword: "manila",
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
  badge: string;
  stepIndex: number;
} {
  switch (status) {
    case "SETTLED":
      return {
        label: "Completed",
        dot: "bg-[#30d158]",
        text: "text-[#30d158]",
        badge:
          "border border-[#30d158]/25 bg-[#30d158]/10 text-[#30d158]",
        stepIndex: 3,
      };
    case "LOCKED_IN_FLIGHT":
      return {
        label: "Protected Hold",
        dot: "bg-[#f5a623]",
        text: "text-[#f5a623]",
        badge:
          "border border-[#f5a623]/25 bg-[#f5a623]/10 text-[#f5a623]",
        stepIndex: 1,
      };
    case "FIAT_MARKED_SENT":
      return {
        label: "Cash Sent",
        dot: "bg-[#5aa9ff]",
        text: "text-[#5aa9ff]",
        badge:
          "border border-[#5aa9ff]/25 bg-[#5aa9ff]/10 text-[#5aa9ff]",
        stepIndex: 2,
      };
    case "INVOICE_ISSUED":
      return {
        label: "Ready to Lock",
        dot: "bg-[#8a8f98]",
        text: "text-[#f7f8f8]",
        badge: "border border-white/[0.12] bg-white/[0.05] text-[#f7f8f8]",
        stepIndex: 0,
      };
    case "CREATED":
      return {
        label: "Awaiting Lock",
        dot: "bg-[#8a8f98]",
        text: "text-[#f7f8f8]",
        badge: "border border-white/[0.12] bg-white/[0.05] text-[#f7f8f8]",
        stepIndex: 0,
      };
    case "CANCELLED":
    case "EXPIRED":
    case "FAILED":
      return {
        label: status.charAt(0) + status.slice(1).toLowerCase(),
        dot: "bg-[#e5484d]",
        text: "text-[#e5484d]",
        badge:
          "border border-[#e5484d]/25 bg-[#e5484d]/10 text-[#e5484d]",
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

function CccSignOutButton({ onAfterSignOut }: { onAfterSignOut: () => void }) {
  const { disconnect } = ccc.useCcc();
  return (
    <button
      type="button"
      onClick={() => {
        void Promise.resolve(disconnect()).catch(() => {});
        onAfterSignOut();
      }}
      className="flex w-full cursor-pointer items-center justify-between py-3.5 text-left text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
    >
      <span>Sign out</span>
      <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5" />
    </button>
  );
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
  const [overviewFilter, setOverviewFilter] = useState<
    "ALL" | "CASH_OUT" | "CASH_IN"
  >("ALL");
  const [activityFilter, setActivityFilter] = useState<
    "ALL" | "SETTLED" | "ACTIVE"
  >("ALL");

  const walletAddress = walletInfo.address;

  useEffect(() => {
    if (!isReturningUser()) {
      router.replace("/login");
      return;
    }
    const profile = getOnboardingProfile();
    if (!profile || !profile.completedAt) {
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
    const meta = CORRIDOR_META[corridor];
    const fallbackRate = meta.fallbackRate;
    const homeKeyword = meta.homeDeskKeyword;
    return [...agents]
      .map((agent) => {
        const rate = agent.fxRates[corridor] ?? fallbackRate;
        const capacityStr =
          direction === "CASH_OUT"
            ? agent.availableInbound
            : agent.availableOutbound;
        const isHomeDesk =
          agent.id.toLowerCase().includes(homeKeyword) ||
          agent.displayName.toLowerCase().includes(homeKeyword);
        let hasLiquidity = true;
        try {
          hasLiquidity =
            requestedUnitsBigInt === BigInt(0) ||
            BigInt(capacityStr) >= requestedUnitsBigInt;
        } catch {
          hasLiquidity = true;
        }
        return { agent, rate, capacityStr, hasLiquidity, isHomeDesk };
      })
      .sort((a, b) => {
        if (a.agent.online !== b.agent.online) return a.agent.online ? -1 : 1;
        if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
        if (a.isHomeDesk !== b.isHomeDesk) return a.isHomeDesk ? -1 : 1;
        return direction === "CASH_OUT" ? b.rate - a.rate : a.rate - b.rate;
      });
  }, [agents, corridor, direction, requestedUnitsBigInt]);

  useEffect(() => {
    if (rankedAgents.length === 0) return;
    const best = rankedAgents[0];
    const current = rankedAgents.find((r) => r.agent.id === selectedAgentId);
    if (
      !current ||
      !current.agent.online ||
      !current.hasLiquidity ||
      (best?.isHomeDesk && !current.isHomeDesk)
    ) {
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

  const overviewFilteredTrades = useMemo(() => {
    if (overviewFilter === "ALL") return trades;
    return trades.filter((t) => t.direction === overviewFilter);
  }, [trades, overviewFilter]);

  const activityFilteredTrades = useMemo(() => {
    if (activityFilter === "ALL") return trades;
    if (activityFilter === "SETTLED") {
      return trades.filter((t) => t.status === "SETTLED");
    }
    return trades.filter(
      (t) =>
        t.status !== "SETTLED" &&
        t.status !== "CANCELLED" &&
        t.status !== "EXPIRED" &&
        t.status !== "FAILED",
    );
  }, [trades, activityFilter]);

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

          <div>
            <p className="mb-2 px-2.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[#5c616b]">
              Main Menu
            </p>
            <nav
              aria-label="Dashboard navigation"
              className="space-y-1 text-[13px]"
            >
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
          </div>

          <div>
            <p className="px-2.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[#5c616b]">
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

      {/* Main Content — Cohesive Card Workspace */}
      <main className="relative z-10 flex min-h-0 flex-col bg-[#08090a] lg:overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] px-6">
          <div className="flex items-center gap-2 text-xs">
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
            <span className="text-[#6e737d]">Dashboard</span>
            <span className="text-[#5c616b]">&rsaquo;</span>
            <span className="font-medium text-[#f7f8f8]">{tabTitle}</span>
          </div>

          <div className="flex items-center gap-3">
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

            <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#0e1014] px-3 py-1.5 text-[11px] sm:inline-flex">
              <span className="text-[#8a8f98]">
                {activeCorridorMeta.country} (
                <span className="font-mono-data">{corridor}</span>)
              </span>
              <span className="text-[#5c616b]">&middot;</span>
              <span className="font-num font-medium text-[#f7f8f8]">
                1 USD ≈{" "}
                {quotedRate.toLocaleString("en-US", {
                  maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                })}{" "}
                <span className="font-mono-data">{corridor}</span>
              </span>
            </div>

            {health ? (
              <div className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0e1014] px-2.5 py-1.5 text-[11px] sm:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    allOnline ? "bg-[#30d158]" : "bg-[#f5a623]"
                  }`}
                />
                <span className="font-mono-data text-[#8a8f98]">
                  {onlineNodes}/{totalNodes} live
                </span>
              </div>
            ) : null}
          </div>
        </header>

        {/* TAB 1: OVERVIEW — Clean At-a-Glance Workspace */}
        {tab === "overview" ? (
          <div className="flex flex-1 min-h-0 flex-col gap-4 p-5 lg:p-6">
            {/* Band 1: 3 Equal KPI Cards */}
            <div className="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.07] bg-[#0e1014] p-4 sm:p-5">
                <div className="flex items-center gap-2 text-xs text-[#8a8f98]">
                  <HugeiconsIcon icon={Wallet01Icon} className="size-3.5" />
                  <span>
                    {walletInfo.balanceCkb
                      ? "Connected Wallet"
                      : "Protected Transfer Limit"}
                  </span>
                </div>
                <p className="mt-2 font-num text-2xl font-semibold tracking-[-0.025em] text-[#f7f8f8]">
                  {walletInfo.balanceCkb
                    ? `${walletInfo.balanceCkb} CKB`
                    : "Up to $25.00"}
                </p>
                <p className="mt-1 font-num text-[11px] text-[#6e737d]">
                  ≈ {maxCapFiat}{" "}
                  <span className="font-mono-data">{corridor}</span> max per
                  transfer
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-[#0e1014] p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-[#8a8f98]">
                  <span>Live Rate &middot; {activeCorridorMeta.country}</span>
                  <span className="font-mono-data text-[10px] text-[#5c616b]">
                    {corridor}
                  </span>
                </div>
                <p className="mt-2 font-num text-2xl font-semibold tracking-[-0.025em] text-[#f7f8f8]">
                  {quotedRate.toLocaleString("en-US", {
                    maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                  })}{" "}
                  <span className="text-sm font-medium text-[#8a8f98]">
                    {corridor}
                  </span>
                </p>
                <p className="mt-1 font-num text-[11px] text-[#6e737d]">
                  per 1 {asset} &middot; {(quotedFeeBps / 100).toFixed(2)}% fee
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-[#0e1014] p-4 sm:p-5">
                <div className="flex items-center gap-2 text-xs text-[#8a8f98]">
                  <HugeiconsIcon icon={Shield01Icon} className="size-3.5" />
                  <span>Completed Transfers</span>
                </div>
                <p className="mt-2 font-num text-2xl font-semibold tracking-[-0.025em] text-[#f7f8f8]">
                  {completedTradesCount}
                </p>
                <p className="mt-1 text-[11px] text-[#6e737d]">
                  Avg settlement &lt; 1s &middot; Zero custody
                </p>
              </div>
            </div>

            {/* Band 2: Recent Transfers Table + Quick Actions & Corridors */}
            <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-[1.45fr_1fr]">
              {/* Left Card: Recent Transfers */}
              <section className="flex min-h-0 flex-col rounded-2xl border border-white/[0.07] bg-[#0e1014] p-5">
                <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-medium text-[#f7f8f8]">
                      Recent Transfers
                    </h2>
                    <span className="rounded-full border border-white/[0.08] bg-[#13161c] px-2 py-0.5 font-num text-[11px] text-[#8a8f98]">
                      {trades.length} total
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-[#13161c] p-0.5 text-[11px]">
                      {(
                        [
                          { id: "ALL", label: "All" },
                          { id: "CASH_OUT", label: "Cash Out" },
                          { id: "CASH_IN", label: "Add Dollars" },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setOverviewFilter(item.id)}
                          className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
                            overviewFilter === item.id
                              ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                              : "text-[#8a8f98] hover:text-[#f7f8f8]"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setTab("activity")}
                      className="cursor-pointer text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                    >
                      View all &rarr;
                    </button>
                  </div>
                </div>

                {trade && !isTradeTerminal ? (
                  <div className="mb-3 flex shrink-0 items-center justify-between gap-4 rounded-xl border border-[#f5a623]/25 bg-[#f5a623]/[0.06] px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`h-2 w-2 rounded-full ${activeStatus?.dot ?? "bg-[#f5a623]"}`}
                      />
                      <div>
                        <p className="text-xs font-medium text-[#f7f8f8]">
                          Active Transfer &middot; {activeStatus?.label}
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
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-[#f7f8f8] hover:bg-white/[0.1]"
                    >
                      <span>Resume transfer</span>
                      <HugeiconsIcon
                        icon={ArrowRight02Icon}
                        className="size-3.5"
                      />
                    </button>
                  </div>
                ) : null}

                {overviewFilteredTrades.length > 0 ? (
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[#13161c]/60">
                    <div className="grid shrink-0 grid-cols-[1.4fr_0.9fr_1fr_auto] gap-3 border-b border-white/[0.06] px-4 py-2.5 text-[11px] font-medium text-[#6e737d]">
                      <span>Transfer</span>
                      <span>Direction</span>
                      <span>Status</span>
                      <span className="text-right">Receipt</span>
                    </div>
                    <div className="min-h-0 flex-1 divide-y divide-white/[0.05] overflow-y-auto">
                      {overviewFilteredTrades.map((item) => {
                        const st = statusMeta(item.status);
                        return (
                          <div
                            key={item.id}
                            className="grid grid-cols-[1.4fr_0.9fr_1fr_auto] items-center gap-3 px-4 py-3 text-xs"
                          >
                            <span className="truncate font-num font-medium text-[#f7f8f8]">
                              {item.displayAmount} {item.asset} &rarr;{" "}
                              {item.fiatAmount}{" "}
                              <span className="font-mono-data text-[#8a8f98]">
                                {item.corridor}
                              </span>
                            </span>
                            <span className="text-[#8a8f98]">
                              {item.direction === "CASH_OUT"
                                ? "Cash Out"
                                : "Add Dollars"}
                            </span>
                            <div>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${st.badge}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                                />
                                {st.label}
                              </span>
                            </div>
                            <Link
                              href={`/receipts/${item.id}`}
                              className="inline-flex items-center justify-end gap-1 text-[#8a8f98] hover:text-[#f7f8f8]"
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
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/[0.05] bg-[#13161c]/50 px-6 text-center">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#13161c]">
                      <HugeiconsIcon
                        icon={Clock01Icon}
                        className="size-5 text-[#8a8f98]"
                      />
                    </div>
                    <p className="mt-4 text-sm font-medium text-[#f7f8f8]">
                      No transfers yet
                    </p>
                    <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#8a8f98]">
                      Convert digital dollars to local cash with zero custody in
                      under a second.
                    </p>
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
                        className="bg-[#e6e7e9] text-[#08090a]"
                      >
                        Start a Transfer
                      </GlassButton>
                    </div>
                  </div>
                )}
              </section>

              {/* Right Card: Quick Actions & Corridors */}
              <section className="flex min-h-0 flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0e1014] p-5">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-sm font-medium text-[#f7f8f8]">
                      Quick Actions
                    </h2>
                    <div className="mt-3 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDirection("CASH_OUT");
                          setTab("convert");
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#13161c] p-3.5 text-left transition-colors hover:border-white/[0.18] hover:bg-white/[0.04]"
                      >
                        <div>
                          <p className="text-xs font-medium text-[#f7f8f8]">
                            Cash Out to {activeCorridorMeta.country}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#8a8f98]">
                            Send RUSD or CKB &rarr; Receive {corridor}
                          </p>
                        </div>
                        <HugeiconsIcon
                          icon={ArrowRight02Icon}
                          className="size-4 shrink-0 text-[#8a8f98]"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDirection("CASH_IN");
                          setTab("convert");
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#13161c] p-3.5 text-left transition-colors hover:border-white/[0.18] hover:bg-white/[0.04]"
                      >
                        <div>
                          <p className="text-xs font-medium text-[#f7f8f8]">
                            Add Digital Dollars
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#8a8f98]">
                            Pay local {corridor} &rarr; Receive RUSD or CKB
                          </p>
                        </div>
                        <HugeiconsIcon
                          icon={ArrowRight02Icon}
                          className="size-4 shrink-0 text-[#8a8f98]"
                        />
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#8a8f98]">
                      Live Corridors
                    </p>
                    <div className="mt-2.5 space-y-1.5">
                      {corridorRateCards.map((c) => {
                        const selected = corridor === c.code;
                        return (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => handleSelectCorridor(c.code)}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                              selected
                                ? "border-white/[0.2] bg-white/[0.05]"
                                : "border-white/[0.05] bg-[#13161c]/70 hover:border-white/[0.12]"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  selected ? "bg-[#30d158]" : "bg-[#5c616b]"
                                }`}
                              />
                              <span className="font-medium text-[#f7f8f8]">
                                {c.country}
                              </span>
                              <span className="font-mono-data text-[10px] text-[#6e737d]">
                                {c.code}
                              </span>
                            </div>
                            <div className="text-right font-num">
                              <span className="font-medium text-[#f7f8f8]">
                                {c.rate.toLocaleString("en-US", {
                                  maximumFractionDigits:
                                    c.code === "IDR" ? 0 : 2,
                                })}
                              </span>
                              <span className="ml-2 text-[11px] text-[#6e737d]">
                                {c.feePct}%
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3.5">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-[#8a8f98]">
                      <HugeiconsIcon icon={BankIcon} className="size-3.5" />
                      <span>Payout destination</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium text-[#f7f8f8]">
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
                </div>
              </section>
            </div>
          </div>
        ) : null}

        {/* TAB 2: CONVERT — Single Guided Transfer Workspace */}
        {tab === "convert" ? (
          <div className="flex flex-1 min-h-0 flex-col gap-4 p-5 lg:p-6">
            {/* Band 1: 3-Step Flow Indicator Card */}
            <div className="grid shrink-0 grid-cols-3 gap-4 rounded-2xl border border-white/[0.07] bg-[#0e1014] px-5 py-3.5 text-xs">
              {(
                [
                  {
                    step: "1. Configure Transfer",
                    done: Boolean(trade),
                    active: !trade,
                  },
                  {
                    step: "2. Protected Hold",
                    done:
                      trade !== null &&
                      (activeStatus?.stepIndex ?? 0) >= 2,
                    active:
                      trade !== null &&
                      (activeStatus?.stepIndex ?? 0) === 1,
                  },
                  {
                    step: "3. Confirm & Release",
                    done: trade?.status === "SETTLED",
                    active:
                      trade !== null &&
                      (activeStatus?.stepIndex ?? 0) === 2,
                  },
                ] as const
              ).map((item) => (
                <div key={item.step} className="flex items-center gap-2.5">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      item.done
                        ? "bg-[#30d158]"
                        : item.active
                          ? "bg-[#f7f8f8]"
                          : "bg-white/[0.15]"
                    }`}
                  />
                  <span
                    className={
                      item.done || item.active
                        ? "font-medium text-[#f7f8f8]"
                        : "text-[#5c616b]"
                    }
                  >
                    {item.step}
                  </span>
                </div>
              ))}
            </div>

            {/* Band 2: Left Transfer Builder / Active Transfer + Right Cash Desks */}
            <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-[1.35fr_1fr]">
              {/* Left Card */}
              <section className="flex min-h-0 flex-col rounded-2xl border border-white/[0.07] bg-[#0e1014] p-5 sm:p-6">
                {!trade ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-0.5 rounded-full border border-white/[0.1] bg-[#13161c] p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setDirection("CASH_OUT")}
                          className={`cursor-pointer rounded-full px-3.5 py-1.5 transition-colors ${
                            direction === "CASH_OUT"
                              ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                              : "text-[#8a8f98] hover:text-[#f7f8f8]"
                          }`}
                        >
                          Cash Out (USD &rarr; {corridor})
                        </button>
                        <button
                          type="button"
                          onClick={() => setDirection("CASH_IN")}
                          className={`cursor-pointer rounded-full px-3.5 py-1.5 transition-colors ${
                            direction === "CASH_IN"
                              ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                              : "text-[#8a8f98] hover:text-[#f7f8f8]"
                          }`}
                        >
                          Add Dollars ({corridor} &rarr; USD)
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5 rounded-full border border-white/[0.1] bg-[#13161c] p-0.5 text-[11px]">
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

                    {/* Paired Input / Output Wells */}
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#13161c] p-4 focus-within:border-white/[0.25]">
                        <div className="flex items-center justify-between text-xs text-[#8a8f98]">
                          <span>
                            {direction === "CASH_OUT"
                              ? "You send"
                              : "You receive"}
                          </span>
                          <span className="font-mono-data text-[11px] text-[#6e737d]">
                            {asset}
                          </span>
                        </div>
                        <div className="my-2.5 flex items-baseline gap-2">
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
                            className="w-full bg-transparent font-num text-3xl font-semibold tracking-[-0.03em] text-[#f7f8f8] outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {QUICK_AMOUNTS[asset].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setErrorMessage(null);
                                setAmountInput(preset);
                              }}
                              className={`cursor-pointer rounded-md border px-2.5 py-1 font-num text-[11px] font-medium transition-colors ${
                                amountInput === preset
                                  ? "border-white/[0.28] bg-white/[0.12] text-[#f7f8f8]"
                                  : "border-white/[0.07] bg-white/[0.02] text-[#8a8f98] hover:text-[#f7f8f8]"
                              }`}
                            >
                              {preset} {asset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-[#13161c]/70 p-4">
                        <div className="flex items-center justify-between text-xs text-[#8a8f98]">
                          <span>
                            {direction === "CASH_OUT"
                              ? `You receive in ${corridor}`
                              : "Local cash to send"}
                          </span>
                          <span className="font-mono-data text-[11px] text-[#6e737d]">
                            {corridor}
                          </span>
                        </div>
                        <div className="my-2.5 flex items-baseline gap-2">
                          <span className="font-num text-3xl font-semibold tracking-[-0.03em] text-[#f7f8f8]">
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
                        </div>
                        <p
                          className={`font-num text-[11px] ${
                            exceedsCap ? "text-[#e5484d]" : "text-[#6e737d]"
                          }`}
                        >
                          Max {MAX_DEMO_CAP[asset]} {asset} per transfer
                        </p>
                      </div>
                    </div>

                    {/* Quote Summary Box */}
                    <div className="mt-4 divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] bg-[#111318] px-4 text-xs">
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
                        <span className="text-[#8a8f98]">
                          Matched cash desk
                        </span>
                        <span className="font-medium text-[#f7f8f8]">
                          {matchedDeskLabel}
                        </span>
                      </div>
                    </div>

                    <div className="mt-auto space-y-2.5 pt-4">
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
                          busyAction === "start" ||
                          amountNum <= 0 ||
                          exceedsCap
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
                  </>
                ) : (
                  <div className="flex h-full flex-col justify-between space-y-5">
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${activeStatus?.badge ?? "border border-white/[0.12] bg-white/[0.05] text-[#f7f8f8]"}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${activeStatus?.dot ?? "bg-[#8a8f98]"}`}
                            />
                            {activeStatus?.label}
                          </span>
                          <span className="font-mono-data text-xs text-[#8a8f98]">
                            {trade.id.slice(0, 12)}
                          </span>
                        </div>

                        {isTradeTerminal ? (
                          <button
                            type="button"
                            onClick={handleResetTrade}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#13161c] px-2.5 py-1 text-xs text-[#f7f8f8] hover:border-white/[0.18]"
                          >
                            <HugeiconsIcon
                              icon={RefreshIcon}
                              className="size-3.5"
                            />
                            <span>New transfer</span>
                          </button>
                        ) : null}
                      </div>

                      <div className="rounded-xl border border-white/[0.07] bg-[#13161c] p-4">
                        <p className="text-xs text-[#8a8f98]">
                          {trade.direction === "CASH_OUT"
                            ? "Cash Out"
                            : "Add Dollars"}
                        </p>
                        <p className="mt-1.5 font-num text-3xl font-semibold tracking-[-0.03em] text-[#f7f8f8]">
                          {trade.displayAmount} {trade.asset}{" "}
                          <span className="text-[#5c616b]">&rarr;</span>{" "}
                          {trade.fiatAmount}{" "}
                          <span className="font-mono-data text-lg text-[#8a8f98]">
                            {trade.corridor}
                          </span>
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-3 rounded-xl border border-white/[0.06] bg-[#13161c]/60 p-3.5 text-xs">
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
                                    reached
                                      ? "font-medium text-[#f7f8f8]"
                                      : "text-[#5c616b]"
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
                        <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#13161c] p-4">
                          <p className="text-xs leading-relaxed text-[#8a8f98]">
                            Once local cash has arrived in{" "}
                            <span className="font-medium text-[#f7f8f8]">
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
                        <p className="rounded-xl border border-white/[0.06] bg-[#13161c] p-4 text-xs text-[#8a8f98]">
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
                            className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#13161c] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none focus:border-white/[0.28]"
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
                        <div className="flex items-center justify-between gap-4 rounded-xl border border-[#30d158]/25 bg-[#30d158]/[0.06] px-4 py-3">
                          <span className="inline-flex items-center gap-2 text-xs font-medium text-[#30d158]">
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

              {/* Right Card: Cash Desks & Zero-Custody Protection */}
              <aside className="flex min-h-0 flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0e1014] p-5 sm:p-6">
                <div className="min-h-0 overflow-y-auto">
                  {!trade ? (
                    <div>
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-medium text-[#f7f8f8]">
                          Available Cash Desks ({corridor})
                        </h2>
                        <span className="rounded-full border border-white/[0.08] bg-[#13161c] px-2.5 py-0.5 font-mono-data text-[10px] text-[#8a8f98]">
                          {rankedAgents.length > 0
                            ? `${rankedAgents.filter((r) => r.agent.online).length} online`
                            : agentsLoading
                              ? "syncing"
                              : "standard"}
                        </span>
                      </div>

                      <div className="mt-3.5 space-y-2">
                        {rankedAgents.length > 0 ? (
                          rankedAgents.map(({ agent, rate }) => {
                            const selected =
                              activeEntry?.agent.id === agent.id;
                            return (
                              <button
                                key={agent.id}
                                type="button"
                                disabled={!agent.online}
                                onClick={() => setSelectedAgentId(agent.id)}
                                className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                                  selected
                                    ? "border-white/[0.22] bg-[#13161c] text-[#f7f8f8]"
                                    : "border-white/[0.06] bg-[#13161c]/50 text-[#8a8f98] hover:border-white/[0.14] hover:text-[#f7f8f8]"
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
                                    <span className="text-xs font-medium text-[#f7f8f8]">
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
                          <div className="flex items-center justify-between rounded-xl border border-white/[0.22] bg-[#13161c] p-3.5 text-xs">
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
                                <span className="font-mono-data">
                                  {corridor}
                                </span>
                              </p>
                              <p className="text-[11px] text-[#5c616b]">
                                0.15% fee
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <HugeiconsIcon
                          icon={Shield01Icon}
                          className="size-4 text-[#8a8f98]"
                        />
                        <h2 className="text-sm font-medium text-[#f7f8f8]">
                          Release Protection
                        </h2>
                      </div>

                      <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] bg-[#13161c] px-4 text-xs">
                        <div className="flex items-center justify-between py-3">
                          <span className="text-[#8a8f98]">Release code</span>
                          <span className="font-medium text-[#30d158]">
                            {localPreimage
                              ? "Held on this device"
                              : trade.direction === "CASH_IN"
                                ? "Held by desk"
                                : "Missing"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-3">
                          <span className="text-[#8a8f98]">Cash desk</span>
                          <span className="font-medium text-[#f7f8f8]">
                            {matchedDeskLabel}
                          </span>
                        </div>
                      </div>

                      {localPreimage ? (
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={handleCopyReleaseKey}
                            className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#13161c] text-xs font-medium text-[#e5e7eb] hover:border-white/[0.22]"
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
                            className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#13161c] text-xs font-medium text-[#e5e7eb] hover:border-white/[0.22]"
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

                {/* Zero-Custody Protection Card */}
                <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#13161c] p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#f7f8f8]">
                    <HugeiconsIcon
                      icon={Shield01Icon}
                      className="size-3.5 text-[#30d158]"
                    />
                    <span>Zero-Custody Protection</span>
                  </div>
                  <ul className="mt-2.5 space-y-1.5 text-xs text-[#8a8f98]">
                    <li className="flex items-center gap-2">
                      <span className="h-1 w-1 rounded-full bg-[#30d158]" />
                      <span>Rate &amp; destination lock before funds move</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1 w-1 rounded-full bg-[#30d158]" />
                      <span>Release code stays strictly on your device</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="h-1 w-1 rounded-full bg-[#30d158]" />
                      <span>
                        Funds release only when you confirm cash arrived
                      </span>
                    </li>
                  </ul>
                </div>

                {localPreimage ? (
                  <GlassDialog
                    open={qrDialogOpen}
                    onOpenChange={setQrDialogOpen}
                  >
                    <GlassDialogContent>
                      <GlassDialogTitle>Release QR Code</GlassDialogTitle>
                      <GlassDialogDescription>
                        Show this QR code to the cash desk once your cash
                        clears.
                      </GlassDialogDescription>
                      <QrDisplay value={localPreimage} />
                      <GlassDialogFooter>
                        <GlassDialogClose variant="solid">
                          Done
                        </GlassDialogClose>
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
                        <GlassDialogClose variant="quiet">
                          Cancel
                        </GlassDialogClose>
                      </GlassDialogFooter>
                    </GlassDialogContent>
                  </GlassDialog>
                ) : null}
              </aside>
            </div>
          </div>
        ) : null}

        {/* TAB 3: ACTIVITY — Vestra Transactions Style */}
        {tab === "activity" ? (
          <div className="flex flex-1 min-h-0 flex-col gap-4 p-5 lg:p-6">
            <div className="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.07] bg-[#0e1014] p-4 sm:p-5">
                <p className="text-xs text-[#8a8f98]">Total Transfers</p>
                <p className="mt-2 font-num text-2xl font-semibold text-[#f7f8f8]">
                  {trades.length}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-[#0e1014] p-4 sm:p-5">
                <p className="text-xs text-[#8a8f98]">Completed</p>
                <p className="mt-2 font-num text-2xl font-semibold text-[#30d158]">
                  {completedTradesCount}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-[#0e1014] p-4 sm:p-5">
                <p className="text-xs text-[#8a8f98]">Active Corridor</p>
                <p className="mt-2 text-2xl font-semibold text-[#f7f8f8]">
                  {activeCorridorMeta.country}{" "}
                  <span className="font-mono-data text-sm font-normal text-[#8a8f98]">
                    {corridor}
                  </span>
                </p>
              </div>
            </div>

            <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/[0.07] bg-[#0e1014] p-5">
              <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-sm font-medium text-[#f7f8f8]">
                    Transfer History
                  </h1>
                  <p className="mt-0.5 text-xs text-[#8a8f98]">
                    Inspect past transfers or open any verifiable receipt.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-[#13161c] p-0.5 text-[11px]">
                    {(
                      [
                        { id: "ALL", label: "All" },
                        { id: "SETTLED", label: "Completed" },
                        { id: "ACTIVE", label: "Active" },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActivityFilter(item.id)}
                        className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
                          activityFilter === item.id
                            ? "bg-[#f7f8f8] font-semibold text-[#08090a]"
                            : "text-[#8a8f98] hover:text-[#f7f8f8]"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => void fetchTradesHistory()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#13161c] px-3 py-1.5 text-xs text-[#8a8f98] transition-colors hover:border-white/[0.16] hover:text-[#f7f8f8]"
                  >
                    <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
                    <span>{tradesLoading ? "Refreshing..." : "Refresh"}</span>
                  </button>
                </div>
              </div>

              {activityFilteredTrades.length > 0 ? (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[#13161c]/60">
                  <div className="grid shrink-0 grid-cols-[1.5fr_1fr_1fr_auto] gap-4 border-b border-white/[0.06] px-4 py-2.5 text-[11px] font-medium text-[#6e737d]">
                    <span>Transfer</span>
                    <span>Direction</span>
                    <span>Status</span>
                    <span className="text-right">Actions</span>
                  </div>
                  <div className="min-h-0 flex-1 divide-y divide-white/[0.05] overflow-y-auto">
                    {activityFilteredTrades.map((item) => {
                      const st = statusMeta(item.status);
                      return (
                        <div
                          key={item.id}
                          className="grid grid-cols-[1.5fr_1fr_1fr_auto] items-center gap-4 px-4 py-3.5 text-xs"
                        >
                          <span className="font-num font-medium text-[#f7f8f8]">
                            {item.displayAmount} {item.asset} &rarr;{" "}
                            {item.fiatAmount}{" "}
                            <span className="font-mono-data text-[#8a8f98]">
                              {item.corridor}
                            </span>
                          </span>
                          <span className="text-[#8a8f98]">
                            {item.direction === "CASH_OUT"
                              ? "Cash Out"
                              : "Add Dollars"}
                          </span>
                          <div>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${st.badge}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                              />
                              {st.label}
                            </span>
                          </div>
                          <div className="flex items-center justify-end gap-4">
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
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/[0.05] bg-[#13161c]/50 px-6 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#13161c]">
                    <HugeiconsIcon
                      icon={Clock01Icon}
                      className="size-5 text-[#8a8f98]"
                    />
                  </div>
                  <p className="mt-4 text-sm font-medium text-[#f7f8f8]">
                    No transfers yet
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#8a8f98]">
                    Your protected holds and verifiable receipts appear here
                    once you start a transfer.
                  </p>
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
                      className="bg-[#e6e7e9] text-[#08090a]"
                    >
                      Start a Transfer
                    </GlassButton>
                  </div>
                </div>
              )}
            </section>
          </div>
        ) : null}

        {/* TAB 4: SETTINGS — Clean 2-Column Card Configuration */}
        {tab === "settings" ? (
          <div className="flex flex-1 min-h-0 flex-col gap-4 p-5 lg:p-6">
            <div className="grid flex-1 min-h-0 gap-4 lg:grid-cols-2">
              <form
                onSubmit={handleSavePreferences}
                className="flex min-h-0 flex-col rounded-2xl border border-white/[0.07] bg-[#0e1014] p-6"
              >
                <div className="space-y-5">
                  <div>
                    <h1 className="text-sm font-medium text-[#f7f8f8]">
                      Country &amp; Payout Preferences
                    </h1>
                    <p className="mt-1 text-xs text-[#8a8f98]">
                      Saved on this device to pre-fill your future transfers.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs text-[#8a8f98]">
                      Country
                    </span>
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
                                : "border-white/[0.07] bg-[#13161c] text-[#8a8f98] hover:border-white/[0.16] hover:text-[#f7f8f8]"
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
                              : "border-white/[0.07] bg-[#13161c] text-[#8a8f98] hover:border-white/[0.16] hover:text-[#f7f8f8]"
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
                      className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#13161c] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none focus:border-white/[0.28]"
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

              <div className="flex min-h-0 flex-col rounded-2xl border border-white/[0.07] bg-[#0e1014] p-6">
                <div className="space-y-5">
                  <div>
                    <h2 className="text-sm font-medium text-[#f7f8f8]">
                      Wallet &amp; Account
                    </h2>
                    <p className="mt-1 text-xs text-[#8a8f98]">
                      Manage your JoyID passkey wallet or account session.
                    </p>
                  </div>

                  <div className="rounded-xl border border-white/[0.07] bg-[#13161c] p-4">
                    <CkbWalletPanel />
                  </div>

                  <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06] bg-[#13161c] px-4 text-xs">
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
                    {cccReady ? (
                      <CccSignOutButton
                        onAfterSignOut={() => {
                          clearReturningUser();
                          router.replace("/login");
                        }}
                      />
                    ) : (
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
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
