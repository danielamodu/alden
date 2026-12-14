import type { Metadata } from "next";
import Link from "next/link";
import React from "react";
import { AppTopBar } from "@/components/AppTopBar";

export const metadata: Metadata = {
  title: "Terms of Service — Alden",
  description:
    "Terms governing non-custodial testnet usage of the Alden settlement interface.",
};

const SECTIONS = [
  {
    title: "1. Non-Custodial Testnet Software",
    body: "Alden is a non-custodial user interface demonstrating peer-to-peer settlement over Nervos Fiber Network on the CKB Pudge Testnet using testnet RUSD and CKB. Alden never takes custody of user funds and is not a bank, exchange, custodian, or money transmitter.",
  },
  {
    title: "2. Release Key Responsibility",
    body: "You retain sole control over the 32-byte release key generated in your browser during an active transfer. Always verify that local currency has actually arrived in your account or in hand before releasing the key to complete settlement.",
  },
  {
    title: "3. Testnet Limits & Fair Use",
    body: "To keep shared testnet channels liquid for all visitors and evaluators, transfers are subject to per-trade testnet caps (25 RUSD / 50 CKB) and automated request rate limits. Do not send real mainnet assets to testnet addresses.",
  },
  {
    title: "4. No Warranty",
    body: "The software is provided \"as is\" without warranties of any kind, express or implied. Because CKB Pudge Testnet is a public testing environment, testnet channel state, liquidity availability, and demonstration data may be reset or rebalanced at any time.",
  },
];

export default function TermsPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#08090a] text-[#f7f8f8]">
      <div aria-hidden className="alden-grain" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[340px] overflow-hidden"
      >
        <img
          src="/art/parthenon.jpg"
          alt=""
          aria-hidden="true"
          className="h-full w-full select-none object-cover object-right-top opacity-[0.12] grayscale"
        />
        <div
          className="absolute inset-0"
          style={{
            background: [
              "linear-gradient(to bottom, rgba(8,9,10,0.35) 0%, rgba(8,9,10,0.65) 55%, #08090a 100%)",
              "linear-gradient(to right, #08090a 0%, rgba(8,9,10,0.35) 55%, rgba(8,9,10,0.7) 100%)",
            ].join(", "),
          }}
        />
      </div>
      <AppTopBar />

      <main className="relative z-10 mx-auto max-w-[740px] px-6 py-24 sm:px-10 sm:py-32">
        <Link
          href="/"
          className="inline-block text-xs text-[#8a8f98] transition-colors hover:text-white"
        >
          ← Back to Alden
        </Link>

        <h1 className="alden-heading-silk mt-8 text-4xl font-medium tracking-[-0.035em] sm:text-5xl">
          Terms of Service
        </h1>
        <p className="mt-4 font-mono-data text-xs text-[#5c616b]">
          Effective December 2026 · CKB Pudge Testnet
        </p>

        <div aria-hidden className="alden-divider-x my-12" />

        <div className="space-y-12">
          {SECTIONS.map((section) => (
            <section key={section.title} className="space-y-3">
              <h2 className="text-lg font-medium tracking-[-0.02em] text-[#f7f8f8]">
                {section.title}
              </h2>
              <p className="text-[15px] leading-[1.7] text-[#8a8f98]">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div aria-hidden className="alden-divider-x my-14" />

        <div className="flex items-center justify-between text-xs text-[#5c616b]">
          <span>Alden · Zero-Custody Cash Settlement</span>
          <Link href="/privacy" className="text-[#8a8f98] hover:text-white">
            Privacy Policy →
          </Link>
        </div>
      </main>
    </div>
  );
}
