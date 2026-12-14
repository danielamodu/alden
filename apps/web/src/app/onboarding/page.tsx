"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ccc } from "@ckb-ccc/connector-react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon, ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "framer-motion";
import { GlassButton } from "@/components/liquid-glass";
import { useAldenContext } from "@/components/Providers";
import { createSession } from "@/lib/api-client";
import {
  getOnboardingProfile,
  saveOnboardingProfile,
  type OnboardingCorridor,
  type OnboardingRole,
} from "@/lib/session-state";

type OnboardingStep = 1 | 2 | 3;

const LINEAR_EASE = [0.22, 1, 0.36, 1] as const;

const CORRIDOR_OPTIONS: {
  code: OnboardingCorridor;
  country: string;
  currency: string;
  railsNote: string;
  rails: string[];
  defaultDeskName: string;
  accountHint: string;
}[] = [
  {
    code: "IDR",
    country: "Indonesia",
    currency: "Indonesian Rupiah",
    railsNote: "BRI · BCA · QRIS · Cash Desks",
    rails: ["BCA", "BRI", "QRIS", "Cash Desk"],
    defaultDeskName: "Jakarta Cash Desk",
    accountHint: "e.g. BCA 8830192841",
  },
  {
    code: "NGN",
    country: "Nigeria",
    currency: "Nigerian Naira",
    railsNote: "GTBank · OPay · Cash Desks",
    rails: ["GTBank", "OPay", "Kuda", "Cash Desk"],
    defaultDeskName: "Lagos Express Desk",
    accountHint: "e.g. OPay 8031234567",
  },
  {
    code: "PHP",
    country: "Philippines",
    currency: "Philippine Peso",
    railsNote: "GCash · InstaPay · Cash Desks",
    rails: ["GCash", "InstaPay", "Maya", "Cash Desk"],
    defaultDeskName: "Manila Cash Desk",
    accountHint: "e.g. GCash 09171234567",
  },
];

const ROLE_OPTIONS: {
  role: OnboardingRole;
  title: string;
  description: string;
}[] = [
  {
    role: "customer",
    title: "Personal Transfers",
    description:
      "Cash out digital dollars to your bank or buy dollars with local cash.",
  },
  {
    role: "agent",
    title: "Cash Desk Operator",
    description:
      "Quote FX rates, fulfill local payouts, and manage desk liquidity.",
  },
];

const STEP_COPY: Record<
  OnboardingStep,
  { number: string; leftTitle: string }
> = {
  1: { number: "01 / 03", leftTitle: "Choose your\ncorridor." },
  2: { number: "02 / 03", leftTitle: "Pick your\nrole." },
  3: { number: "03 / 03", leftTitle: "Ready in\nseconds." },
};

function truncateAddress(address: string): string {
  if (address.length <= 16) return address;
  return `${address.slice(0, 8)}...${address.slice(-6)}`;
}

function ConnectedWalletObserver({
  onAddress,
}: {
  onAddress: (address: string | null) => void;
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

export default function OnboardingPage() {
  const router = useRouter();
  const { cccReady } = useAldenContext();

  const [step, setStep] = useState<OnboardingStep>(1);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [corridor, setCorridor] = useState<OnboardingCorridor>("IDR");
  const [role, setRole] = useState<OnboardingRole>("customer");
  const [payoutRail, setPayoutRail] = useState<string>("BCA");
  const [payoutAccount, setPayoutAccount] = useState<string>("");
  const [deskName, setDeskName] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const selectedCorridor =
    CORRIDOR_OPTIONS.find((item) => item.code === corridor) ??
    CORRIDOR_OPTIONS[0];

  useEffect(() => {
    const existing = getOnboardingProfile(walletAddress);
    if (!existing) return;
    setCorridor(existing.corridor);
    setRole(existing.role);
    if (existing.payoutRail) setPayoutRail(existing.payoutRail);
    if (existing.payoutAccount) setPayoutAccount(existing.payoutAccount);
    if (existing.deskName) setDeskName(existing.deskName);
  }, [walletAddress]);

  const handleSelectCorridor = (nextCorridor: OnboardingCorridor) => {
    setCorridor(nextCorridor);
    const match = CORRIDOR_OPTIONS.find((item) => item.code === nextCorridor);
    if (match && !match.rails.includes(payoutRail)) {
      setPayoutRail(match.rails[0]);
    }
  };

  const finishOnboarding = async (skipOptional = false) => {
    setSubmitting(true);
    const trimmedAccount = payoutAccount.trim();
    const trimmedDesk = deskName.trim();

    saveOnboardingProfile({
      address: walletAddress ?? "local-passkey",
      corridor,
      role,
      payoutRail:
        role === "customer" && !skipOptional ? payoutRail : undefined,
      payoutAccount:
        role === "customer" && !skipOptional && trimmedAccount
          ? trimmedAccount
          : undefined,
      deskName:
        role === "agent" && !skipOptional && trimmedDesk
          ? trimmedDesk
          : undefined,
      completedAt: new Date().toISOString(),
    });

    await createSession(role).catch(() => undefined);
    router.push(role === "agent" ? "/agent" : "/dashboard");
  };

  const handlePrimaryAction = async () => {
    if (step === 1) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    await finishOnboarding(false);
  };

  const summaryParts = [
    `${selectedCorridor.country} (${selectedCorridor.code})`,
    step >= 2
      ? role === "agent"
        ? "Cash Desk Operator"
        : "Personal Transfers"
      : null,
  ].filter(Boolean);

  return (
    <div className="relative grid min-h-dvh bg-[#08090a] text-[#f7f8f8] lg:h-dvh lg:overflow-hidden lg:grid-cols-2">
      <div aria-hidden className="alden-grain" />
      {cccReady ? (
        <ConnectedWalletObserver onAddress={setWalletAddress} />
      ) : null}

      {/* Left Column: Halftone Classical Horizon + Step Context */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#060708] p-12 lg:flex">
        <Image
          src="/art/sounion-dusk.jpg"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="(max-width: 1024px) 1px, 50vw"
          quality={70}
          className="pointer-events-none select-none object-cover object-center opacity-80 grayscale"
        />

        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background: [
              "linear-gradient(to bottom, rgba(8,9,10,0.82) 0%, rgba(8,9,10,0.22) 32%, rgba(8,9,10,0.34) 58%, rgba(8,9,10,0.92) 86%, #08090a 100%)",
              "linear-gradient(to right, rgba(8,9,10,0.16) 0%, rgba(8,9,10,0.2) 66%, #08090a 100%)",
            ].join(", "),
          }}
        />

        <div
          aria-hidden
          className="alden-divider-y pointer-events-none absolute inset-y-0 right-0 z-10"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-medium tracking-[-0.015em] text-[#f7f8f8] transition-opacity hover:opacity-80"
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

          <span className="font-mono-data text-xs tracking-[0.06em] text-[#8a8f98]">
            {STEP_COPY[step].number}
          </span>
        </div>

        <div className="relative z-10 max-w-md">
          <h2 className="alden-heading-silk whitespace-pre-line text-[2.25rem] leading-[1.1] font-medium tracking-[-0.03em]">
            {STEP_COPY[step].leftTitle}
          </h2>
          <p className="mt-4 text-[13px] tracking-[-0.005em] text-[#9ea4ae]">
            {summaryParts.join(" · ")}
          </p>
        </div>
      </aside>

      {/* Right Column: Quiet 3-Step Onboarding */}
      <main className="relative z-10 flex flex-col justify-between p-8 sm:p-10 lg:overflow-hidden lg:px-12 lg:py-9">
        <header className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium tracking-[-0.015em] text-[#f7f8f8] lg:hidden"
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

          <span className="font-mono-data text-[11px] text-[#6e737d]">
            {walletAddress
              ? truncateAddress(walletAddress)
              : `Step ${STEP_COPY[step].number}`}
          </span>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
          >
            <HugeiconsIcon icon={ArrowLeft02Icon} size={14} strokeWidth={1.8} />
            <span>Back to sign in</span>
          </Link>
        </header>

        <section className="mx-auto my-auto w-full max-w-[380px]">
          {/* 3-Segment Hairline Progress */}
          <div className="mb-6 grid grid-cols-3 gap-2" aria-hidden="true">
            {([1, 2, 3] as OnboardingStep[]).map((idx) => (
              <div
                key={idx}
                className={`h-[2px] rounded-full transition-colors duration-300 ${
                  idx <= step ? "bg-[#e6e7e9]" : "bg-white/[0.1]"
                }`}
              />
            ))}
          </div>

          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2, ease: LINEAR_EASE }}
              >
                <div className="mb-5">
                  <h1 className="alden-heading-silk text-2xl font-medium tracking-[-0.025em]">
                    Where are you settling?
                  </h1>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#8a8f98]">
                    Select your default local currency and payment rails.
                  </p>
                </div>

                <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                  {CORRIDOR_OPTIONS.map((item) => {
                    const selected = corridor === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => handleSelectCorridor(item.code)}
                        className="group relative flex w-full cursor-pointer items-center justify-between py-3.5 pl-4 text-left transition-colors"
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute top-3.5 bottom-3.5 left-0 w-[2px] rounded-full transition-opacity ${
                            selected ? "bg-[#f7f8f8] opacity-100" : "opacity-0"
                          }`}
                        />
                        <div>
                          <div
                            className={`text-[13px] font-medium transition-colors ${
                              selected
                                ? "text-[#f7f8f8]"
                                : "text-[#a0a5af] group-hover:text-[#e5e7eb]"
                            }`}
                          >
                            {item.country}{" "}
                            <span className="font-mono-data text-xs text-[#6e737d]">
                              ({item.code})
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-[#6e737d]">
                            {item.railsNote}
                          </div>
                        </div>
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full transition-all ${
                            selected
                              ? "bg-[#f7f8f8]"
                              : "border border-white/[0.2] bg-transparent"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            ) : step === 2 ? (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2, ease: LINEAR_EASE }}
              >
                <div className="mb-5">
                  <h1 className="alden-heading-silk text-2xl font-medium tracking-[-0.025em]">
                    How will you use Alden?
                  </h1>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#8a8f98]">
                    You can switch between personal and desk views anytime.
                  </p>
                </div>

                <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                  {ROLE_OPTIONS.map((item) => {
                    const selected = role === item.role;
                    return (
                      <button
                        key={item.role}
                        type="button"
                        onClick={() => setRole(item.role)}
                        className="group relative flex w-full cursor-pointer items-center justify-between py-4 pl-4 text-left transition-colors"
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute top-4 bottom-4 left-0 w-[2px] rounded-full transition-opacity ${
                            selected ? "bg-[#f7f8f8] opacity-100" : "opacity-0"
                          }`}
                        />
                        <div className="pr-4">
                          <div
                            className={`text-[13px] font-medium transition-colors ${
                              selected
                                ? "text-[#f7f8f8]"
                                : "text-[#a0a5af] group-hover:text-[#e5e7eb]"
                            }`}
                          >
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-xs leading-relaxed text-[#6e737d]">
                            {item.description}
                          </div>
                        </div>
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full transition-all ${
                            selected
                              ? "bg-[#f7f8f8]"
                              : "border border-white/[0.2] bg-transparent"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2, ease: LINEAR_EASE }}
              >
                {role === "customer" ? (
                  <div>
                    <div className="mb-5">
                      <h1 className="alden-heading-silk text-2xl font-medium tracking-[-0.025em]">
                        Default payout rail
                      </h1>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#8a8f98]">
                        Saved only on this device to pre-fill your transfers.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {selectedCorridor.rails.map((rail) => {
                        const selected = payoutRail === rail;
                        return (
                          <button
                            key={rail}
                            type="button"
                            onClick={() => setPayoutRail(rail)}
                            className={`h-9 cursor-pointer rounded-xl border text-xs font-medium transition-colors ${
                              selected
                                ? "border-white/[0.28] bg-white/[0.08] text-[#f7f8f8]"
                                : "border-white/[0.08] bg-white/[0.02] text-[#8a8f98] hover:border-white/[0.16] hover:text-[#e5e7eb]"
                            }`}
                          >
                            {rail}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-4">
                      <label
                        htmlFor="onboarding-payout-account"
                        className="mb-1.5 block text-xs text-[#8a8f98]"
                      >
                        Account or mobile handle (optional)
                      </label>
                      <input
                        id="onboarding-payout-account"
                        type="text"
                        value={payoutAccount}
                        onChange={(e) => setPayoutAccount(e.target.value)}
                        placeholder={selectedCorridor.accountHint}
                        className="h-10 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none transition-colors focus:border-white/[0.28] focus:bg-white/[0.05]"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="mb-5">
                      <h1 className="alden-heading-silk text-2xl font-medium tracking-[-0.025em]">
                        Name your cash desk
                      </h1>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#8a8f98]">
                        Displayed alongside your {selectedCorridor.code} quotes
                        when active.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="onboarding-desk-name"
                        className="mb-1.5 block text-xs text-[#8a8f98]"
                      >
                        Desk display name (optional)
                      </label>
                      <input
                        id="onboarding-desk-name"
                        type="text"
                        value={deskName}
                        onChange={(e) => setDeskName(e.target.value)}
                        placeholder={selectedCorridor.defaultDeskName}
                        className="h-10 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 text-[13px] text-[#f7f8f8] placeholder:text-[#5c616b] outline-none transition-colors focus:border-white/[0.28] focus:bg-white/[0.05]"
                      />
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-6">
            <GlassButton
              type="button"
              size="md"
              material="tinted"
              pull={false}
              disabled={submitting}
              onClick={handlePrimaryAction}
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
              {submitting
                ? "Opening workspace..."
                : step === 3
                  ? "Enter Alden"
                  : "Continue"}
            </GlassButton>

            {step > 1 ? (
              <div className="mt-4 flex items-center justify-between text-xs text-[#8a8f98]">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                  className="inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-[#f7f8f8]"
                >
                  <HugeiconsIcon
                    icon={ArrowLeft02Icon}
                    size={13}
                    strokeWidth={1.8}
                  />
                  <span>Back</span>
                </button>

                {step === 3 ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => finishOnboarding(true)}
                    className="cursor-pointer transition-colors hover:text-[#f7f8f8]"
                  >
                    Skip for now
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <footer className="flex items-center justify-center gap-3 text-xs text-[#6e737d]">
          <Link
            href="/privacy"
            className="transition-colors hover:text-[#b4b9c2]"
          >
            Privacy Policy
          </Link>
          <span aria-hidden>&middot;</span>
          <Link
            href="/terms"
            className="transition-colors hover:text-[#b4b9c2]"
          >
            Terms of Service
          </Link>
        </footer>
      </main>
    </div>
  );
}
