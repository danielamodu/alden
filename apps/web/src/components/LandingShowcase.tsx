"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  BankIcon,
  Home01Icon,
  Key01Icon,
  LockIcon,
  QrCodeIcon,
  Shield01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import React, { useMemo, useState } from "react";
import { GlassCounter } from "@/components/liquid-glass/glass-counter";
import type { AgentListing, CorridorCode } from "@/lib/api-types.generated";

type WorkspaceTab = "summary" | "activity" | "protection";
type StepMode = "lock" | "cash" | "release";

const SHOWCASE_AMOUNT_USD = 20;

const CORRIDOR_DATA: Record<
  CorridorCode,
  {
    country: string;
    desk: string;
    bank: string;
    rate: number;
    feeBps: number;
  }
> = {
  IDR: {
    country: "Indonesia",
    desk: "Jakarta Cash Desk",
    bank: "BRI / BCA Instant",
    rate: 16_250,
    feeBps: 15,
  },
  NGN: {
    country: "Nigeria",
    desk: "Lagos Cash Desk",
    bank: "GTBank / OPay",
    rate: 1_585,
    feeBps: 15,
  },
  PHP: {
    country: "Philippines",
    desk: "Manila Corridor",
    bank: "GCash / InstaPay",
    rate: 58.2,
    feeBps: 15,
  },
};

const STEP_STATES: Record<
  StepMode,
  {
    label: string;
    headline: string;
    detail: string;
    status: string;
  }
> = {
  lock: {
    label: "1. Lock",
    headline: "Dollars lock between you and the desk",
    detail: "Rate and destination are checked automatically before funds move.",
    status: "Protected hold active · 0.06s",
  },
  cash: {
    label: "2. Cash Arrives",
    headline: "Local desk sends cash to your bank",
    detail: "Nobody can claim locked funds without your device release code.",
    status: "Early claim blocked · Protected",
  },
  release: {
    label: "3. Release",
    headline: "Swipe to finish once cash arrives",
    detail: "Your device releases the code and issues an instant receipt.",
    status: "Completed · 0.06s",
  },
};

interface LandingShowcaseProps {
  agents: AgentListing[];
}

export function LandingShowcase({ agents }: LandingShowcaseProps) {
  const [corridor, setCorridor] = useState<CorridorCode>("IDR");
  const [tab, setTab] = useState<WorkspaceTab>("summary");
  const [stepMode, setStepMode] = useState<StepMode>("lock");

  const activeQuote = useMemo(() => {
    const base = CORRIDOR_DATA[corridor];
    const matching = [...agents]
      .filter((a) => a.online && (a.fxRates[corridor] ?? 0) > 0)
      .sort((a, b) => (b.fxRates[corridor] ?? 0) - (a.fxRates[corridor] ?? 0));
    const best = matching[0];
    const rate = best?.fxRates[corridor] ?? base.rate;
    const feeBps = best?.feeBps ?? base.feeBps;
    const rawDesk = best?.displayName ?? base.desk;
    const desk = rawDesk.replace(/\s*\([^)]*\)/g, "").trim() || base.desk;
    const raw = SHOWCASE_AMOUNT_USD * rate * (1 - feeBps / 10_000);
    const feeUsd = (SHOWCASE_AMOUNT_USD * feeBps) / 10_000;
    const payout =
      corridor === "IDR" ? Math.round(raw) : Math.round(raw * 100) / 100;
    return { ...base, rate, feeBps, feeUsd, desk, payout };
  }, [agents, corridor]);

  const step = STEP_STATES[stepMode];

  return (
    <div className="relative pb-14 sm:pb-16">
      {/* Whisper-soft radial volumetric bloom behind the 3-pane workspace */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-[560px] w-[920px] -translate-x-1/2 rounded-full"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(255,255,255,0.038) 0%, rgba(255,255,255,0.012) 45%, transparent 72%)",
        }}
      />

      {/* 3-Pane Top-Lit Linear Desktop Workspace */}
      <div className="relative overflow-hidden rounded-[24px] border border-white/[0.09] bg-gradient-to-b from-[#101114] to-[#0a0b0d] shadow-[0_48px_140px_-24px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.09)]">
        <div className="grid min-h-[560px] md:grid-cols-[56px_220px_minmax(0,1fr)]">
          {/* Pane 1 — 56px Icon Rail */}
          <div className="hidden flex-col items-center justify-between border-r border-white/[0.06] bg-[#0b0c0e] py-5 md:flex">
            <div className="flex flex-col items-center gap-6">
              <Image
                src="/alden-logo.png"
                alt=""
                width={16}
                height={16}
                priority
                className="h-4 w-4 object-contain opacity-90"
              />
              <div className="h-px w-5 bg-white/[0.07]" />
              <span className="text-[#f7f8f8]" title="Home">
                <HugeiconsIcon icon={Home01Icon} className="size-4" />
              </span>
              <span className="text-[#5c616b]" title="Wallet">
                <HugeiconsIcon icon={Wallet01Icon} className="size-4" />
              </span>
              <span className="text-[#5c616b]" title="Bank Rails">
                <HugeiconsIcon icon={BankIcon} className="size-4" />
              </span>
              <span className="text-[#5c616b]" title="In-Person QR">
                <HugeiconsIcon icon={QrCodeIcon} className="size-4" />
              </span>
            </div>

            <span className="h-2 w-2 rounded-full bg-[#30d158]" title="Live" />
          </div>

          {/* Pane 2 — 220px Sidebar */}
          <aside className="hidden flex-col justify-between border-r border-white/[0.06] bg-[#0c0d10] p-5 md:flex">
            <div className="space-y-8">
              <div className="flex items-center justify-between px-2">
                <span className="text-[13px] font-medium text-[#f7f8f8]">
                  Alden
                </span>
                <span className="font-mono-data text-[10px] text-[#5c616b]">
                  TESTNET
                </span>
              </div>

              <div className="space-y-1 text-[12px]">
                <div className="flex items-center gap-2.5 rounded-md bg-white/[0.06] px-2.5 py-2 font-medium text-[#f7f8f8]">
                  <HugeiconsIcon
                    icon={LockIcon}
                    className="size-3.5 text-[#8a8f98]"
                  />
                  <span>Transfers</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[#8a8f98]">
                  <HugeiconsIcon
                    icon={Key01Icon}
                    className="size-3.5 text-[#5c616b]"
                  />
                  <span>Release Code</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[#8a8f98]">
                  <HugeiconsIcon
                    icon={Shield01Icon}
                    className="size-3.5 text-[#5c616b]"
                  />
                  <span>Receipts</span>
                </div>
              </div>

              <div>
                <p className="px-2.5 text-[11px] font-medium text-[#5c616b]">
                  Corridors
                </p>
                <div className="mt-2 space-y-1">
                  {(["IDR", "NGN", "PHP"] as CorridorCode[]).map((code) => {
                    const selected = corridor === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setCorridor(code)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left text-[12px] transition-colors ${
                          selected
                            ? "bg-white/[0.06] font-medium text-[#f7f8f8]"
                            : "text-[#8a8f98] hover:bg-white/[0.03] hover:text-[#f7f8f8]"
                        }`}
                      >
                        <span>{CORRIDOR_DATA[code].country}</span>
                        <span className="font-mono-data text-[10px] text-[#5c616b]">
                          {code}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-2 text-[11px] text-[#5c616b]">
              CKB Pudge testnet · 25 RUSD cap
            </div>
          </aside>

          {/* Pane 3 — Spacious Main Workspace */}
          <div className="flex flex-col p-8 sm:p-12">
            {/* Top Breadcrumb + Right Status */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
              <div className="flex items-center gap-2 text-xs text-[#8a8f98]">
                <span>Corridors</span>
                <span className="text-[#5c616b]">›</span>
                <span className="text-[#f7f8f8]">{activeQuote.desk}</span>
                <span className="text-[#5c616b]">›</span>
                <span className="font-mono-data text-[11px] text-[#5c616b]">
                  #9482
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-3 md:hidden">
                  {(["IDR", "NGN", "PHP"] as CorridorCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setCorridor(code)}
                      className={`font-mono-data text-[11px] ${
                        corridor === code
                          ? "font-medium text-[#f7f8f8]"
                          : "text-[#5c616b]"
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>

                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8a8f98]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />
                  Protected hold
                </span>
              </div>
            </div>

            {/* Borderless View Tab Strip */}
            <div className="flex items-center gap-7 border-b border-white/[0.06] text-[12px]">
              {(
                [
                  { id: "summary", label: "Summary" },
                  { id: "activity", label: "Activity" },
                  { id: "protection", label: "Protection" },
                ] as { id: WorkspaceTab; label: string }[]
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`relative cursor-pointer py-3.5 transition-colors ${
                      active
                        ? "font-medium text-[#f7f8f8]"
                        : "text-[#8a8f98] hover:text-[#f7f8f8]"
                    }`}
                  >
                    {item.label}
                    {active && (
                      <motion.span
                        layoutId="showcase-tab-underline"
                        className="absolute inset-x-0 bottom-0 h-px bg-[#f7f8f8]"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 36,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Airy Payout Block + 3 Clean Ledger Rows */}
            <div className="mt-10 max-w-[480px]">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="font-mono-data text-sm text-[#8a8f98]">
                  {SHOWCASE_AMOUNT_USD.toFixed(2)} USD →
                </span>
                <span className="font-mono-data text-3xl font-medium tracking-[-0.03em] text-[#f7f8f8] sm:text-4xl">
                  <GlassCounter
                    value={activeQuote.payout}
                    follow
                    locales="en-US"
                    format={{
                      minimumFractionDigits: corridor === "IDR" ? 0 : 2,
                      maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                    }}
                  />{" "}
                  <span className="text-base font-normal text-[#8a8f98]">
                    {corridor}
                  </span>
                </span>
              </div>

              <p className="mt-2.5 text-xs text-[#8a8f98]">
                {activeQuote.bank} · Under 1 second
              </p>

              <AnimatePresence mode="wait">
                {tab === "summary" && (
                  <motion.div
                    key="summary"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="mt-10 divide-y divide-white/[0.05] border-t border-white/[0.06] text-[13px]"
                  >
                    <div className="flex items-center justify-between py-4">
                      <span className="text-[#8a8f98]">Exchange rate</span>
                      <span className="font-mono-data text-[#f7f8f8]">
                        1 USD ={" "}
                        {activeQuote.rate.toLocaleString("en-US", {
                          maximumFractionDigits: corridor === "IDR" ? 0 : 2,
                        })}{" "}
                        {corridor}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-4">
                      <span className="text-[#8a8f98]">Transfer fee</span>
                      <span className="font-mono-data text-[#f7f8f8]">
                        {(activeQuote.feeBps / 100).toFixed(2)}% (
                        {activeQuote.feeUsd.toFixed(2)} USD)
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-4">
                      <span className="text-[#8a8f98]">Release control</span>
                      <span className="text-[#f7f8f8]">
                        Private code on your device
                      </span>
                    </div>
                  </motion.div>
                )}

                {tab === "activity" && (
                  <motion.div
                    key="activity"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="mt-10 divide-y divide-white/[0.05] border-t border-white/[0.06] text-[13px]"
                  >
                    {[
                      {
                        dot: "bg-[#f7f8f8]",
                        text: "Private release code created on device",
                        time: "0.00s",
                      },
                      {
                        dot: "bg-[#f5a623]",
                        text: `${SHOWCASE_AMOUNT_USD.toFixed(2)} USD locked in protected hold`,
                        time: "0.06s",
                      },
                      {
                        dot: "bg-[#30d158]",
                        text: `Awaiting ${activeQuote.bank} confirmation`,
                        time: "Live",
                      },
                    ].map((row) => (
                      <div
                        key={row.text}
                        className="flex items-center justify-between gap-4 py-4"
                      >
                        <span className="flex items-center gap-2.5 text-[#f7f8f8]">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${row.dot}`}
                          />
                          {row.text}
                        </span>
                        <span className="font-mono-data text-[11px] text-[#5c616b]">
                          {row.time}
                        </span>
                      </div>
                    ))}
                  </motion.div>
                )}

                {tab === "protection" && (
                  <motion.div
                    key="protection"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="mt-10 divide-y divide-white/[0.05] border-t border-white/[0.06] text-[13px]"
                  >
                    <div className="flex items-center justify-between py-4">
                      <span className="text-[#8a8f98]">Escrow middleman</span>
                      <span className="text-[#f7f8f8]">None</span>
                    </div>
                    <div className="flex items-center justify-between py-4">
                      <span className="text-[#8a8f98]">Early claim attempt</span>
                      <span className="text-[#f7f8f8]">
                        Blocked automatically
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-4">
                      <span className="text-[#8a8f98]">If desk doesn&apos;t pay</span>
                      <span className="text-[#f7f8f8]">
                        Funds stay locked — never lost
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Overlapping Top-Lit Foreground Command Sheet */}
      <div className="relative z-10 mx-4 -mt-8 rounded-2xl border border-white/[0.12] bg-[#121316]/95 p-6 shadow-[0_36px_100px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:mx-0 sm:mt-0 sm:mr-8 sm:ml-auto sm:w-[420px] sm:-translate-y-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
          <div className="flex items-center gap-4 text-[12px]">
            {(["lock", "cash", "release"] as StepMode[]).map((mode) => {
              const active = stepMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStepMode(mode)}
                  className={`cursor-pointer transition-colors ${
                    active
                      ? "font-medium text-[#f7f8f8]"
                      : "text-[#8a8f98] hover:text-[#f7f8f8]"
                  }`}
                >
                  {STEP_STATES[mode].label}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-[#5c616b]">Step by step</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={stepMode}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.16 }}
            className="mt-4 space-y-2.5"
          >
            <p className="text-[13px] font-medium text-[#f7f8f8]">
              {step.headline}
              <motion.span
                aria-hidden
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 1.1, repeat: Infinity }}
                className="ml-0.5 inline-block h-3.5 w-[1.5px] translate-y-[2px] bg-[#f7f8f8]"
              />
            </p>
            <p className="text-xs leading-relaxed text-[#8a8f98]">
              {step.detail}
            </p>
            <p className="pt-1 font-mono-data text-[11px] text-[#8a8f98]">
              → {step.status}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
