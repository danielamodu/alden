"use client";

import React from "react";
import { AldenDesk } from "@/components/AldenDesk";
import { AppTopBar } from "@/components/AppTopBar";
import { CkbWalletPanel } from "@/components/CkbWalletPanel";

export default function DeskPage() {
  return (
    <div className="min-h-screen bg-[#08090a] text-[#f7f8f8]">
      <AppTopBar />

      <main className="mx-auto max-w-[1120px] px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto max-w-[540px] space-y-6">
          <div className="space-y-2">
            <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#5c616b]">
              Zero-Custody Settlement Desk
            </p>
            <h1 className="text-2xl font-medium tracking-[-0.03em] text-[#f7f8f8] sm:text-3xl">
              Swap stablecoins with local cash desks.
            </h1>
            <p className="text-sm leading-relaxed text-[#8a8f98]">
              Lock funds into a Fiber Hold Invoice with client-side preimage
              custody, verify fiat arrival, and slide to settle off-chain.
            </p>
          </div>

          <AldenDesk />

          <CkbWalletPanel />
        </div>
      </main>
    </div>
  );
}
