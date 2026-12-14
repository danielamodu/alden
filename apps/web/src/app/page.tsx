"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  BankIcon,
  Clock01Icon,
  DiscordIcon,
  GithubIcon,
  Globe02Icon,
  Home01Icon,
  Key01Icon,
  Layers01Icon,
  LockIcon,
  NewTwitterIcon,
  QrCodeIcon,
  RefreshIcon,
  Settings02Icon,
  Shield01Icon,
  Wallet01Icon,
  ZapIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { AppTopBar } from "@/components/AppTopBar";
import { LandingShowcase } from "@/components/LandingShowcase";
import { PointerGlow } from "@/components/PointerGlow";
import { GlassButton } from "@/components/liquid-glass";
import { getAgents, getProofMetrics } from "@/lib/api-client";
import { getPreferredEntryHref } from "@/lib/session-state";
import type {
  AgentListing,
  CorridorCode,
  ProofMetrics,
} from "@/lib/api-types.generated";

type DirectionFeatureKey = "cash-out" | "cash-in" | "qr-handoff";

const LINEAR_EASE = [0.22, 1, 0.36, 1] as const;

const TRANSFER_STEPS = [
  { id: "01", label: "Lock funds" },
  { id: "02", label: "Desk pays you" },
  { id: "03", label: "Confirm arrival" },
  { id: "04", label: "Instant release" },
];

const MATRIX_ICONS = [
  Globe02Icon,
  BankIcon,
  Clock01Icon,
  Wallet01Icon,
  Layers01Icon,
  Key01Icon,
  LockIcon,
  null, // center elevated Alden mark
  Shield01Icon,
  ZapIcon,
  QrCodeIcon,
  RefreshIcon,
  Home01Icon,
  Settings02Icon,
  ArrowRight02Icon,
];

function matrixFade(idx: number): number {
  const col = idx % 5;
  const row = Math.floor(idx / 5);
  const dist = Math.hypot((col - 2) / 2.2, (row - 1) / 1.2);
  return Math.max(0.18, Math.min(0.85, 1 - dist * 0.65));
}

const DIRECTION_FEATURES: {
  id: DirectionFeatureKey;
  title: string;
  body: string;
  eyebrow: string;
  headline: string;
  rows: { label: string; value: string }[];
}[] = [
  {
    id: "cash-out",
    title: "Cash out to your bank",
    body: "Send digital dollars directly to local bank accounts or mobile wallets. You hold the release key until cash clears.",
    eyebrow: "USD → Local Currency",
    headline: "20.00 USD → 324,513 IDR",
    rows: [
      { label: "Payout destination", value: "BRI · BCA · GTBank · GCash" },
      { label: "Protected hold", value: "Locked until your bank confirms" },
      { label: "Completion time", value: "Under 1 second after swipe" },
    ],
  },
  {
    id: "cash-in",
    title: "Buy dollars with local cash",
    body: "The local desk locks their digital dollars first before you transfer a single naira, rupiah, or peso—zero send-first risk.",
    eyebrow: "Local Currency → USD",
    headline: "31,652 NGN → 20.00 USD",
    rows: [
      { label: "Who locks first", value: "The liquidity desk locks first" },
      { label: "Your protection", value: "Verified before you pay locally" },
      { label: "Claiming funds", value: "Instant upon desk confirmation" },
    ],
  },
  {
    id: "qr-handoff",
    title: "Hand off in person via QR",
    body: "Standing at a physical cash booth? Show your release QR or scan the operator's code on any phone camera to settle face-to-face.",
    eyebrow: "Two-Device Physical Cash",
    headline: "Scan & release in person",
    rows: [
      { label: "Works across devices", value: "Phone camera QR or manual code" },
      { label: "Receipt proof", value: "Instant shareable verification" },
      { label: "Account freeze risk", value: "None — zero platform custody" },
    ],
  },
];

const CORRIDORS: {
  code: CorridorCode;
  country: string;
  currencyName: string;
  rails: string;
  fallbackRate: number;
}[] = [
  {
    code: "IDR",
    country: "Indonesia",
    currencyName: "Indonesian Rupiah",
    rails: "BRI · BCA · QRIS · Cash Desks",
    fallbackRate: 16_250,
  },
  {
    code: "NGN",
    country: "Nigeria",
    currencyName: "Nigerian Naira",
    rails: "GTBank · OPay · Cash Desks",
    fallbackRate: 1_585,
  },
  {
    code: "PHP",
    country: "Philippines",
    currencyName: "Philippine Peso",
    rails: "GCash · InstaPay · Cash Desks",
    fallbackRate: 58.2,
  },
];

export default function AldenLandingPage() {
  const [agents, setAgents] = useState<AgentListing[]>([]);
  const [metrics, setMetrics] = useState<ProofMetrics | null>(null);
  const [activeDirection, setActiveDirection] =
    useState<DirectionFeatureKey>("cash-out");
  const [entryHref, setEntryHref] = useState<"/login" | "/dashboard" | "/agent">(
    "/login",
  );

  useEffect(() => {
    setEntryHref(getPreferredEntryHref());
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([getAgents(), getProofMetrics()]).then(
      ([aRes, mRes]) => {
        if (!active) return;
        if (aRes.status === "fulfilled") setAgents(aRes.value);
        if (mRes.status === "fulfilled") setMetrics(mRes.value);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const speedLabel = metrics
    ? `${Math.max(1, Math.round(metrics.avgSettleLatencyMs))}ms verified`
    : "Under 1 second";

  const corridorCards = useMemo(() => {
    return CORRIDORS.map((c) => {
      const online = agents
        .filter((a) => a.online && (a.fxRates[c.code] ?? 0) > 0)
        .sort((a, b) => (b.fxRates[c.code] ?? 0) - (a.fxRates[c.code] ?? 0));
      const best = online[0];
      const rate = best?.fxRates[c.code] ?? c.fallbackRate;
      const feeBps = best?.feeBps ?? 15;
      return {
        ...c,
        rate,
        feePct: (feeBps / 100).toFixed(2),
        desks: online.length || 2,
      };
    });
  }, [agents]);

  const currentFeature =
    DIRECTION_FEATURES.find((f) => f.id === activeDirection) ??
    DIRECTION_FEATURES[0];

  return (
    <div className="relative min-h-screen bg-[#08090a] text-[#f7f8f8]">
      {/* Matte-velvet 2.8% micro-grain overlay */}
      <div aria-hidden className="alden-grain" />

      {/* Subtle monochrome atmospheric wash + halftone oculus behind blended header + hero */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] overflow-hidden"
      >
        <Image
          src="/art/pantheon-oculus.jpg"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          quality={65}
          className="select-none object-cover object-top opacity-[0.11] grayscale"
        />
        <div
          className="absolute inset-0"
          style={{
            background: [
              "radial-gradient(ellipse 80% 50% at 50% -15%, rgba(255,255,255,0.045), transparent 70%)",
              "linear-gradient(to bottom, rgba(8,9,10,0.28) 0%, rgba(8,9,10,0.45) 55%, #08090a 100%)",
              "linear-gradient(to right, #08090a 0%, transparent 18%, transparent 82%, #08090a 100%)",
            ].join(", "),
          }}
        />
      </div>

      <AppTopBar />

      <main className="relative z-10">
        {/* ACT 1 — Left-Aligned Hero + 3-Pane Linear Workspace */}
        <section className="mx-auto max-w-[1240px] px-6 pt-40 pb-20 sm:px-10 sm:pt-52 sm:pb-28">
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: LINEAR_EASE }}
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.03] px-3 py-1 text-xs text-[#9da2ab]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />
              <span>Live on CKB Pudge testnet · 25 RUSD cap</span>
            </div>

            <h1 className="alden-heading-silk max-w-[780px] text-[40px] font-medium leading-[1.04] tracking-[-0.04em] sm:text-[56px] lg:text-[64px]">
              Turn digital dollars
              <br />
              into local cash in seconds.
            </h1>

            <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <GlassButton
                  asChild
                  size="md"
                  material="tinted"
                  pull={false}
                  className="bg-[#e6e7e9] text-[#08090a]"
                >
                  <Link href={entryHref}>Start a Transfer</Link>
                </GlassButton>
              </div>

              <Link
                href={entryHref}
                className="inline-flex items-center gap-2 text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
              >
                <span>Indonesia, Nigeria &amp; Philippines</span>
                <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5" />
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: LINEAR_EASE }}
            className="mt-14"
          >
            <LandingShowcase agents={agents} />
          </motion.div>
        </section>

        {/* ACT 2 — How Protected Transfers Work (Pipeline + Borderless Layered Artifacts) */}
        <motion.section
          id="how-it-works"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55, ease: LINEAR_EASE }}
          className="mx-auto max-w-[1240px] px-6 pt-28 pb-32 sm:px-10 sm:pt-44 sm:pb-48"
        >
          <h2 className="max-w-[740px] text-[32px] font-medium leading-[1.1] tracking-[-0.035em] sm:text-[44px]">
            <span className="alden-heading-silk">
              No middleman holds your money.
            </span>
            <br />
            <span className="text-[#8a8f98]">Nobody has to trust first.</span>
          </h2>

          {/* 4 Quiet Horizontal Pipeline Steps */}
          <div className="mt-20 grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
            {TRANSFER_STEPS.map((stage) => (
              <PointerGlow
                key={stage.id}
                className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-gradient-to-b from-[#101114] to-[#0b0c0e] px-5 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
              >
                <span className="relative z-10 text-[13px] font-medium text-[#f7f8f8]">
                  {stage.label}
                </span>
                <span className="relative z-10 font-mono-data text-[11px] text-[#5c616b]">
                  {stage.id}
                </span>
              </PointerGlow>
            ))}
          </div>

          {/* Hairline SVG Circuit Connector */}
          <div aria-hidden className="hidden h-14 w-full sm:block">
            <svg
              viewBox="0 0 1160 56"
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              <path
                d="M145 0 V28 H580 V56 M435 0 V28 M725 0 V28 M1015 0 V28 H580"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
            </svg>
          </div>

          {/* 3 Borderless Dark-on-Dark Layered Visual Artifacts */}
          <div aria-hidden className="alden-divider-x mt-8 sm:mt-0" />
          <div className="grid md:grid-cols-3">
            {/* Artifact 1 — 5×3 Recessed Icon Matrix */}
            <div className="relative py-12 md:pr-10">
              <div
                aria-hidden
                className="alden-divider-y pointer-events-none absolute top-0 right-0 bottom-0 hidden md:block"
              />
              <PointerGlow className="relative flex h-48 items-center justify-center overflow-hidden rounded-2xl">
                <div className="relative z-10 grid grid-cols-5 gap-2.5">
                  {MATRIX_ICONS.map((IconDef, idx) => {
                    const isCenter = idx === 7;
                    if (isCenter) {
                      return (
                        <div
                          key={idx}
                          className="relative z-10 flex size-12 items-center justify-center rounded-xl border border-white/[0.16] bg-gradient-to-b from-[#1a1c22] to-[#111216] shadow-[0_14px_34px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.2)]"
                        >
                          <Image
                            src="/alden-logo.png"
                            alt=""
                            width={20}
                            height={20}
                            className="h-5 w-5 object-contain"
                          />
                        </div>
                      );
                    }
                    return (
                      <div
                        key={idx}
                        style={{ opacity: matrixFade(idx) }}
                        className="flex size-12 items-center justify-center rounded-xl border border-white/[0.06] bg-[#0d0e11]"
                      >
                        {IconDef && (
                          <HugeiconsIcon
                            icon={IconDef}
                            className="size-4 text-[#8a8f98]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </PointerGlow>

              <p className="mt-6 text-[15px] leading-relaxed text-[#8a8f98]">
                <strong className="font-medium text-[#f7f8f8]">
                  You hold the key.
                </strong>{" "}
                Only your device holds the private release code until local cash
                arrives.
              </p>
            </div>

            {/* Artifact 2 — Stacked Angled Dark Verification Sheets */}
            <div className="relative py-12 md:px-10">
              <div
                aria-hidden
                className="alden-divider-y pointer-events-none absolute top-0 right-0 bottom-0 hidden md:block"
              />
              <div
                className="relative flex h-48 items-end justify-center overflow-hidden pt-4"
                style={{
                  maskImage:
                    "linear-gradient(to bottom, black 58%, transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to bottom, black 58%, transparent 100%)",
                }}
              >
                {/* Back sheet */}
                <div
                  aria-hidden
                  className="absolute top-5 h-36 w-[82%] -rotate-3 rounded-2xl border border-white/[0.06] bg-[#0c0d10]"
                />
                {/* Front top-lit sheet */}
                <div className="relative z-10 h-40 w-[86%] rounded-2xl border border-white/[0.1] bg-gradient-to-b from-[#14161a] to-[#0b0c0e] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.1)]">
                  <div className="flex items-center justify-between text-[11px] text-[#5c616b]">
                    <span>Transfer Check</span>
                    <span>Verified</span>
                  </div>
                  <div className="mt-3.5 space-y-2.5 text-[12px]">
                    <div className="flex items-center justify-between text-[#8a8f98]">
                      <span>Exact payout</span>
                      <span className="text-[#f7f8f8]">Matched</span>
                    </div>
                    <div className="flex items-center justify-between text-[#8a8f98]">
                      <span>Exchange rate</span>
                      <span className="text-[#f7f8f8]">Locked</span>
                    </div>
                    <div className="flex items-center justify-between text-[#8a8f98]">
                      <span>Local desk</span>
                      <span className="text-[#f7f8f8]">Verified</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-6 text-[15px] leading-relaxed text-[#8a8f98]">
                <strong className="font-medium text-[#f7f8f8]">
                  Checked before you send.
                </strong>{" "}
                Every rate and payout destination is verified automatically
                before funds lock.
              </p>
            </div>

            {/* Artifact 3 — Open Indented Protection Tree (Zero Outer Box) */}
            <div className="py-12 md:pl-10">
              <div
                className="flex h-48 flex-col justify-center overflow-hidden pl-4"
                style={{
                  maskImage:
                    "linear-gradient(to bottom, black 60%, transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to bottom, black 60%, transparent 100%)",
                }}
              >
                <div className="space-y-3 text-[12px]">
                  <div className="flex items-center gap-2 text-[#f7f8f8]">
                    <HugeiconsIcon
                      icon={Shield01Icon}
                      className="size-3.5 text-[#8a8f98]"
                    />
                    <span className="font-medium">Protected Hold #9482</span>
                  </div>

                  <div className="ml-2 space-y-2.5 border-l border-white/[0.08] pl-4">
                    <div className="flex items-center gap-2.5 text-[#8a8f98]">
                      <span className="h-2 w-2 rounded-full border border-[#5c616b]" />
                      <span>Early claim without code · Blocked</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[#f7f8f8]">
                      <span className="h-2 w-2 rounded-full bg-[#30d158]" />
                      <span>Release key stored on your device</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[#8a8f98]">
                      <span className="h-2 w-2 rounded-full border border-[#f5a623]" />
                      <span>Waiting for cash arrival</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-6 text-[15px] leading-relaxed text-[#8a8f98]">
                <strong className="font-medium text-[#f7f8f8]">
                  Scam-proof by design.
                </strong>{" "}
                If a desk never sends your cash, they can never touch your locked
                money.
              </p>
            </div>
          </div>
        </motion.section>

        {/* ACT 3 — Interactive Linear Editorial Split (Move in either direction) */}
        <div aria-hidden className="alden-divider-x mx-auto max-w-[1240px]" />
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55, ease: LINEAR_EASE }}
          className="py-32 sm:py-48"
        >
          <div className="mx-auto max-w-[1240px] px-6 sm:px-10">
            <h2 className="max-w-[760px] text-[32px] font-medium leading-[1.1] tracking-[-0.035em] sm:text-[44px]">
              <span className="alden-heading-silk">
                Move in either direction.
              </span>
              <br />
              <span className="text-[#8a8f98]">
                Cash out to your bank, or buy dollars with local cash.
              </span>
            </h2>

            <div className="mt-20 grid items-start gap-12 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-16">
              {/* Left — 3 Borderless Clickable Items */}
              <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                {DIRECTION_FEATURES.map((feat) => {
                  const active = activeDirection === feat.id;
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => setActiveDirection(feat.id)}
                      className="relative w-full cursor-pointer py-6 pl-5 text-left transition-colors"
                    >
                      {active && (
                        <motion.span
                          layoutId="direction-active-bar"
                          className="absolute top-6 bottom-6 left-0 w-[2px] rounded-full bg-[#f7f8f8]"
                          transition={{
                            type: "spring",
                            stiffness: 380,
                            damping: 32,
                          }}
                        />
                      )}
                      <p
                        className={`text-[15px] font-medium transition-colors ${
                          active ? "text-[#f7f8f8]" : "text-[#8a8f98]"
                        }`}
                      >
                        {feat.title}
                      </p>
                      <p className="mt-2 text-[14px] leading-relaxed text-[#8a8f98]">
                        {feat.body}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Right — Single Top-Lit Stage with Tactile Pointer Glow */}
              <PointerGlow className="relative overflow-hidden rounded-[24px] border border-white/[0.09] bg-gradient-to-b from-[#111216] to-[#090a0c] p-8 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.09)] sm:p-10">
                <Image
                  src="/art/colonnade.jpg"
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="(max-width: 1024px) 100vw, 60vw"
                  quality={60}
                  className="pointer-events-none select-none object-cover object-right opacity-[0.09] grayscale"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to right, #090a0c 0%, rgba(9,10,12,0.72) 52%, rgba(9,10,12,0.92) 100%), linear-gradient(to bottom, rgba(9,10,12,0.55) 0%, transparent 35%, #090a0c 100%)",
                  }}
                />
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentFeature.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: LINEAR_EASE }}
                    className="relative z-10"
                  >
                    <p className="font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#5c616b]">
                      {currentFeature.eyebrow}
                    </p>
                    <p className="mt-4 font-mono-data text-2xl font-medium tracking-[-0.03em] text-[#f7f8f8] sm:text-3xl">
                      {currentFeature.headline}
                    </p>

                    <div className="mt-8 divide-y divide-white/[0.06] border-t border-white/[0.07] text-[13px]">
                      {currentFeature.rows.map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between gap-6 py-4"
                        >
                          <span className="text-[#8a8f98]">{row.label}</span>
                          <span className="text-right text-[#f7f8f8]">
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-8">
                      <Link
                        href={entryHref}
                        className="inline-flex items-center gap-2 text-xs font-medium text-[#f7f8f8] transition-opacity hover:opacity-75"
                      >
                        <span>Try this flow on Dashboard</span>
                        <HugeiconsIcon
                          icon={ArrowRight02Icon}
                          className="size-3.5"
                        />
                      </Link>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </PointerGlow>
            </div>
          </div>
        </motion.section>

        {/* ACT 4 — Competing Local Desks & Live Corridors */}
        <div aria-hidden className="alden-divider-x mx-auto max-w-[1240px]" />
        <motion.section
          id="corridors"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55, ease: LINEAR_EASE }}
          className="relative overflow-hidden py-32 sm:py-48"
        >
          <Image
            src="/art/aqueduct.jpg"
            alt=""
            aria-hidden="true"
            fill
            sizes="100vw"
            quality={60}
            className="pointer-events-none select-none object-cover object-bottom opacity-[0.12] grayscale"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background: [
                "linear-gradient(to bottom, #08090a 0%, rgba(8,9,10,0.42) 30%, rgba(8,9,10,0.55) 75%, #08090a 100%)",
                "linear-gradient(to right, #08090a 0%, transparent 20%, transparent 80%, #08090a 100%)",
              ].join(", "),
            }}
          />
          <div className="relative z-10 mx-auto max-w-[1240px] px-6 sm:px-10">
            <h2 className="max-w-[760px] text-[32px] font-medium leading-[1.1] tracking-[-0.035em] sm:text-[44px]">
              <span className="alden-heading-silk">
                Local desks compete for your rate.
              </span>
              <br />
              <span className="text-[#8a8f98]">
                Transparent fees, live availability, automatic backup.
              </span>
            </h2>

            <div className="mt-20">
              <div aria-hidden className="alden-divider-x" />
              <div className="grid md:grid-cols-3">
                {corridorCards.map((c, idx) => (
                  <div
                    key={c.code}
                    className="relative flex flex-col justify-between py-10 md:px-10 first:md:pl-0 last:md:pr-0"
                  >
                    {idx < corridorCards.length - 1 && (
                      <div
                        aria-hidden
                        className="alden-divider-y pointer-events-none absolute top-0 right-0 bottom-0 hidden md:block"
                      />
                    )}
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#5c616b]">
                        <span>{c.currencyName}</span>
                        <span className="font-mono-data">
                          {c.desks} active desks
                        </span>
                      </div>

                      <p className="mt-5 text-2xl font-medium tracking-[-0.025em] text-[#f7f8f8]">
                        {c.country}
                      </p>

                      <p className="mt-2 font-mono-data text-base text-[#f7f8f8]">
                        1 USD ≈{" "}
                        {c.rate.toLocaleString("en-US", {
                          maximumFractionDigits: c.code === "IDR" ? 0 : 2,
                        })}{" "}
                        {c.code}
                      </p>
                      <p className="mt-1 text-xs text-[#5c616b]">
                        {c.feePct}% fee · {c.rails}
                      </p>
                    </div>

                    <div className="mt-8">
                      <Link
                        href={entryHref}
                        className="inline-flex items-center gap-2 text-xs font-medium text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                      >
                        <span>Open {c.code} corridor</span>
                        <HugeiconsIcon
                          icon={ArrowRight02Icon}
                          className="size-3.5"
                        />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
              <div aria-hidden className="alden-divider-x" />
            </div>
          </div>
        </motion.section>

        {/* ACT 5 — Vercel-Style Alden Eclipse + Plain-English Comparison */}
        <div aria-hidden className="alden-divider-x mx-auto max-w-[1240px]" />
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55, ease: LINEAR_EASE }}
          className="relative overflow-hidden bg-[#08090a] py-36 sm:py-52"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44 overflow-hidden"
          >
            <Image
              src="/art/horse-frieze.jpg"
              alt=""
              aria-hidden="true"
              fill
              sizes="100vw"
              quality={60}
              className="select-none object-cover object-bottom opacity-[0.09] grayscale"
            />
            <div
              className="absolute inset-0"
              style={{
                background: [
                  "linear-gradient(to bottom, #08090a 0%, rgba(8,9,10,0.35) 55%, #08090a 100%)",
                  "linear-gradient(to right, #08090a 0%, transparent 22%, transparent 78%, #08090a 100%)",
                ].join(", "),
              }}
            />
          </div>
          <div className="relative z-10 mx-auto grid max-w-[1240px] items-center gap-16 px-6 sm:px-10 lg:grid-cols-[1.05fr_auto_1.25fr]">
            <div>
              <h2 className="alden-heading-silk text-[34px] font-medium leading-[1.06] tracking-[-0.035em] sm:text-[44px]">
                Instant settlement.
                <br />
                No frozen accounts.
              </h2>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <GlassButton
                  asChild
                  size="md"
                  material="tinted"
                  pull={false}
                  className="bg-[#e6e7e9] text-[#08090a]"
                >
                  <Link href={entryHref}>Start a Transfer</Link>
                </GlassButton>
              </div>
            </div>

            <div
              aria-hidden
              className="relative mx-auto flex h-60 w-60 items-center justify-center"
            >
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.05) 42%, transparent 72%)",
                }}
              />
              <Image
                src="/alden-logo.png"
                alt=""
                width={96}
                height={96}
                className="relative h-24 w-24 object-contain drop-shadow-[0_0_24px_rgba(255,255,255,0.25)]"
              />
            </div>

            <div className="space-y-4 border-t border-white/[0.08] pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-12">
              {[
                {
                  rail: "Alden",
                  detail: `${speedLabel} · Zero custody`,
                  primary: true,
                },
                {
                  rail: "P2P Exchanges",
                  detail: "15–45 min · Freeze risk",
                  primary: false,
                },
                {
                  rail: "Standard Crypto",
                  detail: "1–2 min · Gas each step",
                  primary: false,
                },
                {
                  rail: "Bank Wires",
                  detail: "1–3 days · 2–4% markup",
                  primary: false,
                },
              ].map((item) => (
                <div
                  key={item.rail}
                  className="flex items-baseline justify-between gap-6 border-b border-white/[0.06] pb-3.5 last:border-b-0 last:pb-0"
                >
                  <span
                    className={`whitespace-nowrap text-sm ${
                      item.primary
                        ? "font-medium text-[#f7f8f8]"
                        : "text-[#8a8f98]"
                    }`}
                  >
                    {item.rail}
                  </span>
                  <span
                    className={`whitespace-nowrap font-mono-data text-xs ${
                      item.primary ? "text-[#f7f8f8]" : "text-[#5c616b]"
                    }`}
                  >
                    {item.detail}
                  </span>
                </div>
              ))}

              <div className="pt-2">
                <a
                  href="https://pudge.explorer.nervos.org/transaction/0x4bc4a1afa96742802e4f176614aae37f81f54068fe5653373bc35f284e7ec960"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                >
                  <span>Inspect live Pudge testnet channel proof</span>
                  <HugeiconsIcon
                    icon={ArrowUpRight01Icon}
                    className="size-3.5"
                  />
                </a>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ACT 6 — Spacious Closing Band */}
        <div aria-hidden className="alden-divider-x mx-auto max-w-[1240px]" />
        <section className="relative overflow-hidden">
          <Image
            src="/art/arch.jpg"
            alt=""
            aria-hidden="true"
            fill
            sizes="100vw"
            quality={65}
            className="pointer-events-none select-none object-cover object-right opacity-[0.16] grayscale"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background: [
                "linear-gradient(to bottom, #08090a 0%, rgba(8,9,10,0.35) 28%, rgba(8,9,10,0.35) 72%, #08090a 100%)",
                "linear-gradient(to right, #08090a 0%, rgba(8,9,10,0.72) 40%, rgba(8,9,10,0.2) 78%, #08090a 100%)",
                "radial-gradient(ellipse 75% 75% at 74% 55%, transparent 25%, rgba(8,9,10,0.85) 85%, #08090a 100%)",
              ].join(", "),
            }}
          />

          <div className="relative z-10 mx-auto max-w-[1240px] px-6 py-32 sm:px-10 sm:py-44">
            <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
              <div>
                <h2 className="text-[34px] font-medium leading-[1.08] tracking-[-0.035em] sm:text-[48px]">
                  <span className="alden-heading-silk">
                    Ready in under a minute.
                  </span>
                  <br />
                  <span className="text-[#8a8f98]">
                    Zero custody. No middleman.
                  </span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <GlassButton
                  asChild
                  size="md"
                  material="tinted"
                  pull={false}
                  className="bg-[#e6e7e9] text-[#08090a]"
                >
                  <Link href={entryHref}>Open Dashboard</Link>
                </GlassButton>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Seamless Nile-Style Directory Footer */}
      <footer>
        <div className="mx-auto max-w-[1240px] px-6 pt-20 pb-12 sm:px-10">
          <div className="flex flex-col justify-between gap-16 lg:flex-row lg:items-start">
            <div className="grid grid-cols-2 gap-x-14 gap-y-10 sm:grid-cols-3 sm:gap-x-20">
              <div>
                <p className="text-[13px] font-medium text-[#f7f8f8]">
                  Product
                </p>
                <ul className="mt-5 space-y-3.5 text-[13px] text-[#9da2ab]">
                  <li>
                    <Link
                      href="/demo"
                      className="transition-colors hover:text-white"
                    >
                      Live Demo
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/docs"
                      className="transition-colors hover:text-white"
                    >
                      Docs
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/changelog"
                      className="transition-colors hover:text-white"
                    >
                      Changelog
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/contact"
                      className="transition-colors hover:text-white"
                    >
                      Contact
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-[13px] font-medium text-[#f7f8f8]">
                  Resources
                </p>
                <ul className="mt-5 space-y-3.5 text-[13px] text-[#9da2ab]">
                  <li>
                    <a
                      href="https://pudge.explorer.nervos.org/transaction/0x4bc4a1afa96742802e4f176614aae37f81f54068fe5653373bc35f284e7ec960"
                      target="_blank"
                      rel="noreferrer"
                      className="transition-colors hover:text-white"
                    >
                      Channel Proof (Pudge)
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://github.com/danielamodu/alden/blob/main/docs/PROOF_REPORT.md"
                      target="_blank"
                      rel="noreferrer"
                      className="transition-colors hover:text-white"
                    >
                      Proof Report
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://www.nervos.org/"
                      target="_blank"
                      rel="noreferrer"
                      className="transition-colors hover:text-white"
                    >
                      Nervos Fiber
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-[13px] font-medium text-[#f7f8f8]">
                  Project &amp; Community
                </p>
                <ul className="mt-5 space-y-3.5 text-[13px] text-[#9da2ab]">
                  <li>
                    <a
                      href="https://github.com/danielamodu/alden"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                    >
                      <HugeiconsIcon
                        icon={GithubIcon}
                        className="size-4 text-[#f7f8f8]"
                      />
                      <span>Alden Repo</span>
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://x.com/NervosNetwork"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                    >
                      <HugeiconsIcon
                        icon={NewTwitterIcon}
                        className="size-4 text-[#f7f8f8]"
                      />
                      <span>Nervos X</span>
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://discord.com/invite/nervosnetwork"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                    >
                      <HugeiconsIcon
                        icon={DiscordIcon}
                        className="size-4 text-[#f7f8f8]"
                      />
                      <span>Nervos Discord</span>
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-end">
              <div className="flex items-center gap-2.5">
                <Image
                  src="/alden-logo.png"
                  alt="Alden"
                  width={24}
                  height={24}
                  className="h-6 w-6 object-contain"
                />
                <span className="text-lg font-medium tracking-[-0.02em] text-white">
                  Alden
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2.5 text-[11px] text-[#8a8f98]">
                <Link href="/privacy" className="transition-colors hover:text-white">
                  Privacy Policy
                </Link>
                <span className="text-[#5c616b]">|</span>
                <Link href="/terms" className="transition-colors hover:text-white">
                  Terms of Service
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-24 flex flex-col justify-between gap-4 text-xs text-[#8a8f98] sm:flex-row sm:items-center">
            <Link
              href={entryHref}
              className="inline-flex items-center gap-2 transition-colors hover:text-white"
            >
              <span className="h-2 w-2 rounded-full bg-[#30d158]" />
              <span>All Desks Operational · CKB Pudge Testnet</span>
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                className="size-3.5 text-[#8a8f98]"
              />
            </Link>
            <span>Copyright © 2026 Alden</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
