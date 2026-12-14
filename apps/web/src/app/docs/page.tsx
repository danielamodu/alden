import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon, ArrowRight02Icon } from "@hugeicons/core-free-icons";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import React from "react";

export const metadata: Metadata = {
  title: "Docs — Alden",
  description:
    "How Alden works: protected holds, bidirectional cash settlement, corridors, in-person QR handoff, and client-side key custody.",
};

const SECTIONS = [
  {
    id: "overview",
    number: "01",
    title: "Overview",
    paragraphs: [
      "Alden lets you convert digital dollars into local cash—or buy digital dollars with local currency—without handing custody to a platform, waiting days for wires, or risking account freezes on peer-to-peer marketplaces.",
      "Every transfer uses a conditional payment-channel lock called a Protected Hold, powered by Nervos Fiber Network Hold Invoices on the CKB Pudge Testnet.",
    ],
  },
  {
    id: "protected-holds",
    number: "02",
    title: "How Protected Holds Work",
    paragraphs: [
      "Traditional P2P exchanges fail because one person always has to trust and send money first. Alden removes that asymmetry at the protocol layer:",
    ],
    bullets: [
      "Your browser creates a private 32-byte release code stored strictly on your device.",
      "Only the cryptographic hash of that code locks the funds inside the payment channel.",
      "No operator or intermediary can claim the locked digital dollars without presenting your exact release code.",
      "If cash never arrives before the hold timer expires, locked funds return automatically.",
    ],
  },
  {
    id: "bidirectional-flows",
    number: "03",
    title: "Cash Out & Cash In Flows",
    paragraphs: [
      "Alden supports both directions inside the same Dashboard workspace so travelers, remote workers, and local operators can move seamlessly between digital and physical money:",
    ],
    bullets: [
      "Cash Out (USD → Local Currency): You lock digital dollars first with your browser holding the release code. The matched local operator sends cash to your bank or wallet first, and you slide to release once cash clears.",
      "Cash In (Local Currency → USD): The local operator locks digital dollars onto your invoice first. Once verified in the Dashboard, you send local cash and scan or enter the operator's release code to claim funds immediately.",
    ],
  },
  {
    id: "corridors-caps",
    number: "04",
    title: "Corridors & Testnet Caps",
    paragraphs: [
      "Alden quotes live FX rates across three active corridors during preview:",
    ],
    bullets: [
      "Indonesia (IDR): BRI, BCA, QRIS Instant, and local cash desks.",
      "Nigeria (NGN): GTBank, OPay, Kuda, and local cash desks.",
      "Philippines (PHP): GCash, InstaPay, Maya, and local cash desks.",
      "Testnet safety limits: Individual preview transfers are capped at 25 RUSD or 50 CKB so shared testnet channels stay liquid for everyone.",
    ],
  },
  {
    id: "qr-handoff",
    number: "05",
    title: "In-Person QR Handoff",
    paragraphs: [
      "When settling face-to-face at a physical cash booth, participants do not need bank transfers at all. The sender displays their Release QR directly from the active Dashboard protection panel, and the operator scans it with any phone camera to settle immediately off-chain.",
    ],
  },
  {
    id: "joyid-custody",
    number: "06",
    title: "JoyID Passkey & Key Custody",
    paragraphs: [
      "Alden uses JoyID passkeys via CKB Common Chains Connector (CCC). There are no passwords, emails, or seed phrases to manage—passkey credentials live inside your device authenticator.",
      "During onboarding, your chosen country corridor, account role, and optional default payout rail are stored locally in your browser per connected wallet address.",
    ],
  },
];

export default function DocsPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#08090a] text-[#f7f8f8]">
      <div aria-hidden className="alden-grain" />

      {/* Atmospheric Halftone Header */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] overflow-hidden"
      >
        <Image
          src="/art/colosseum.jpg"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          quality={65}
          className="select-none object-cover object-right-top opacity-[0.13] grayscale"
        />
        <div
          className="absolute inset-0"
          style={{
            background: [
              "linear-gradient(to bottom, rgba(8,9,10,0.38) 0%, rgba(8,9,10,0.68) 58%, #08090a 100%)",
              "linear-gradient(to right, #08090a 0%, rgba(8,9,10,0.45) 45%, rgba(8,9,10,0.45) 55%, #08090a 100%)",
            ].join(", "),
          }}
        />
      </div>

      {/* Clean Quiet Editorial Header */}
      <header className="relative z-20 mx-auto flex h-20 max-w-[1120px] items-center justify-between px-6 sm:px-10">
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

        <nav
          aria-label="Documentation navigation"
          className="flex items-center gap-5 text-xs"
        >
          <Link href="/docs" className="font-medium text-[#f7f8f8]">
            Docs
          </Link>
          <Link
            href="/changelog"
            className="text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
          >
            Changelog
          </Link>
          <Link
            href="/contact"
            className="text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
          >
            Contact
          </Link>
          <span
            aria-hidden
            className="hidden h-3 w-px bg-white/[0.12] sm:block"
          />
          <Link
            href="/"
            className="hidden items-center gap-1.5 text-[#8a8f98] transition-colors hover:text-[#f7f8f8] sm:inline-flex"
          >
            <HugeiconsIcon icon={ArrowLeft02Icon} size={13} strokeWidth={1.8} />
            <span>Back to home</span>
          </Link>
        </nav>
      </header>

      <div
        aria-hidden
        className="alden-divider-x relative z-10 mx-auto max-w-[1120px]"
      />

      <main className="relative z-10 mx-auto max-w-[1120px] px-6 pt-12 pb-28 sm:px-10 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        <aside className="hidden lg:block">
          <div className="sticky top-12 space-y-8">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#5c616b]">
                Documentation
              </p>
              <nav aria-label="Section index" className="mt-4 space-y-2">
                {SECTIONS.map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="group flex items-baseline gap-2.5 text-xs leading-snug text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                  >
                    <span className="font-mono-data text-[10px] text-[#5c616b] group-hover:text-[#9ea4ae]">
                      {s.number}
                    </span>
                    <span className="truncate">{s.title}</span>
                  </a>
                ))}
              </nav>
            </div>

            <div className="border-t border-white/[0.06] pt-5">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
              >
                <span>Sign in with JoyID</span>
                <HugeiconsIcon
                  icon={ArrowRight02Icon}
                  size={13}
                  strokeWidth={1.8}
                />
              </Link>
            </div>
          </div>
        </aside>

        <article className="max-w-[700px]">
          <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#6e737d]">
            Documentation &middot; CKB Pudge Testnet
          </p>

          <h1 className="alden-heading-silk mt-4 text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
            How Alden works
          </h1>

          <p className="mt-5 text-[16px] leading-[1.7] text-[#9ea4ae]">
            Everything you need to know about zero-custody protected holds,
            supported local corridors, and passkey sign-in.
          </p>

          <div className="mt-14 space-y-14">
            {SECTIONS.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-16 space-y-4"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono-data text-xs text-[#5c616b]">
                    {section.number}
                  </span>
                  <h2 className="text-[19px] font-medium tracking-[-0.02em] text-[#f7f8f8]">
                    {section.title}
                  </h2>
                </div>

                <div className="space-y-4 pl-0 sm:pl-7">
                  {section.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      className="text-[15px] leading-[1.8] text-[#9ea4ae]"
                    >
                      {p}
                    </p>
                  ))}

                  {section.bullets ? (
                    <ul className="space-y-2.5 border-l border-white/[0.08] pl-4 text-[14px] leading-[1.7] text-[#8a8f98]">
                      {section.bullets.map((b, bIdx) => (
                        <li key={bIdx}>{b}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </section>
            ))}
          </div>

          <div aria-hidden className="alden-divider-x my-16" />
          <footer className="flex flex-col justify-between gap-4 text-xs text-[#6e737d] sm:flex-row sm:items-center">
            <span>Copyright &copy; 2026 Alden</span>
            <div className="flex items-center gap-5 text-[#8a8f98]">
              <Link
                href="/changelog"
                className="transition-colors hover:text-[#f7f8f8]"
              >
                Changelog
              </Link>
              <Link
                href="/contact"
                className="transition-colors hover:text-[#f7f8f8]"
              >
                Contact
              </Link>
              <Link
                href="/privacy"
                className="transition-colors hover:text-[#f7f8f8]"
              >
                Privacy
              </Link>
            </div>
          </footer>
        </article>
      </main>
    </div>
  );
}
