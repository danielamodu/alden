import type { Metadata } from "next";
import Link from "next/link";
import React from "react";
import { AppTopBar } from "@/components/AppTopBar";

export const metadata: Metadata = {
  title: "Privacy Policy — Alden",
  description:
    "How Alden handles browser-side release keys, session cookies, and camera permissions.",
};

const SECTIONS = [
  {
    title: "1. Client-Side Key Custody",
    body: "When you initiate a protected transfer on Alden, your browser generates a 32-byte random release key locally via the WebCrypto API and stores it only in your device's localStorage. The backend server never receives, logs, or stores your release key until you explicitly authorize settlement.",
  },
  {
    title: "2. Session & Technical Data",
    body: "Alden uses strictly necessary HttpOnly session cookies to separate Customer, Agent, and Demo interactions, along with transient request rate-limiting counters to protect shared testnet liquidity. We do not run advertising trackers, analytics pixels, or third-party data brokers.",
  },
  {
    title: "3. Camera Access for QR Handoff",
    body: "If you choose to scan a release QR code with your device camera, video frames are decoded locally inside your browser. No camera feed, image, or video frame is ever uploaded or stored on any server.",
  },
  {
    title: "4. Public Testnet Ledger",
    body: "Channel funding transactions settle on the public CKB Pudge Testnet and are visible on public block explorers. Individual off-chain Fiber Hold Invoices and local transfer references remain off-chain and are not broadcast to Layer 1.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#08090a] text-[#f7f8f8]">
      <div aria-hidden className="alden-grain" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[340px] overflow-hidden"
      >
        <img
          src="/art/caryatids.jpg"
          alt=""
          aria-hidden="true"
          className="h-full w-full select-none object-cover object-left-top opacity-[0.12] grayscale"
        />
        <div
          className="absolute inset-0"
          style={{
            background: [
              "linear-gradient(to bottom, rgba(8,9,10,0.35) 0%, rgba(8,9,10,0.65) 55%, #08090a 100%)",
              "linear-gradient(to right, rgba(8,9,10,0.7) 0%, rgba(8,9,10,0.35) 50%, #08090a 100%)",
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
          Privacy Policy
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
          <Link href="/terms" className="text-[#8a8f98] hover:text-white">
            Terms of Service →
          </Link>
        </div>
      </main>
    </div>
  );
}
