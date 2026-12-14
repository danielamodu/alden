import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import React from "react";

export const metadata: Metadata = {
  title: "Changelog — Alden",
  description:
    "Product releases, protocol milestones, and interface updates for Alden.",
};

const RELEASES = [
  {
    version: "0.4",
    date: "December 14, 2026",
    title: "3-Pane Linear Dashboard & 3-Step Onboarding",
    summary:
      "Replaced standalone desk screens with a unified Dashboard workspace gated behind JoyID passkey sign-in and three-step onboarding.",
    items: [
      "Added non-scrollable 3-step onboarding for choosing settlement country (IDR, NGN, PHP), account role, and optional payout preferences.",
      "Built the full-viewport 3-pane Dashboard (/dashboard) with a 2-column Transfers split, Activity history tab, and Payouts preferences.",
      "Persisted onboarding settings per wallet address and enforced clean route guards back to /login and /onboarding.",
    ],
  },
  {
    version: "0.3",
    date: "December 14, 2026",
    title: "JoyID Passkey Sign-In & Classical Halftone Visual System",
    summary:
      "Introduced the Alden obsidian design system pairing Geist typography, Apple HIG Liquid Glass controls, and monochrome halftone architecture.",
    items: [
      "Designed the dedicated two-column /login page with JoyID passkey sign-in.",
      "Added frosted Titan-style header transitions and six-act interactive product storytelling on the landing page.",
      "Published dedicated full-length Privacy Policy and Terms of Service documentation pages.",
    ],
  },
  {
    version: "0.2",
    date: "December 12, 2026",
    title: "Bidirectional Hold Invoices & In-Person QR Handoff",
    summary:
      "Shipped zero-custody Cash Out and Cash In settlement flows with client-side WebCrypto preimage generation and local QR scanning.",
    items: [
      "Added client-side 32-byte release key storage with slide-to-release HTLC settlement.",
      "Built in-browser camera QR scanner and offline-safe QR display for physical cash desk handoffs.",
      "Added shareable cryptographic receipt pages for independent payment-hash verification.",
    ],
  },
  {
    version: "0.1",
    date: "December 08, 2026",
    title: "Multi-Node Nervos Fiber Network Core",
    summary:
      "Brought online the Rust coordination engine and three live Fiber v0.10.1 nodes across customer, Jakarta, and Lagos corridors.",
    items: [
      "Launched live RUSD and CKB Pudge Testnet channel routing with multi-hop fallback.",
      "Implemented circular self-payment liquidity rebalancing and automated proof benchmarking.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#08090a] text-[#f7f8f8]">
      <div aria-hidden className="alden-grain" />

      {/* Atmospheric Halftone Header */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] overflow-hidden"
      >
        <Image
          src="/art/column-night.jpg"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          quality={65}
          className="select-none object-cover object-left-top opacity-[0.13] grayscale"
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

      {/* Quiet Editorial Header */}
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
          aria-label="Changelog navigation"
          className="flex items-center gap-5 text-xs"
        >
          <Link
            href="/docs"
            className="text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
          >
            Docs
          </Link>
          <Link href="/changelog" className="font-medium text-[#f7f8f8]">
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

      <main className="relative z-10 mx-auto max-w-[1120px] px-6 pt-12 pb-28 sm:px-10">
        <div className="max-w-[700px]">
          <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#6e737d]">
            Changelog &middot; December 2026
          </p>

          <h1 className="alden-heading-silk mt-4 text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
            Releases &amp; updates
          </h1>

          <p className="mt-5 text-[16px] leading-[1.7] text-[#9ea4ae]">
            Product improvements, settlement upgrades, and interface refinements
            shipped on Alden.
          </p>
        </div>

        <div className="mt-16 divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {RELEASES.map((release) => (
            <article
              key={release.version}
              className="grid gap-6 py-12 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16"
            >
              <div className="space-y-1.5">
                <p className="font-mono-data text-xs font-medium text-[#f7f8f8]">
                  v{release.version}
                </p>
                <p className="text-xs text-[#6e737d]">{release.date}</p>
              </div>

              <div className="max-w-[700px] space-y-4">
                <h2 className="text-xl font-medium tracking-[-0.02em] text-[#f7f8f8]">
                  {release.title}
                </h2>
                <p className="text-[15px] leading-[1.75] text-[#9ea4ae]">
                  {release.summary}
                </p>
                <ul className="space-y-2 border-l border-white/[0.08] pl-4 text-[14px] leading-[1.7] text-[#8a8f98]">
                  {release.items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>

        <div aria-hidden className="alden-divider-x my-10" />
        <footer className="flex flex-col justify-between gap-4 text-xs text-[#6e737d] sm:flex-row sm:items-center">
          <span>Copyright &copy; 2026 Alden</span>
          <div className="flex items-center gap-5 text-[#8a8f98]">
            <Link href="/docs" className="transition-colors hover:text-[#f7f8f8]">
              Docs
            </Link>
            <Link
              href="/contact"
              className="transition-colors hover:text-[#f7f8f8]"
            >
              Contact
            </Link>
            <Link
              href="/terms"
              className="transition-colors hover:text-[#f7f8f8]"
            >
              Terms
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
