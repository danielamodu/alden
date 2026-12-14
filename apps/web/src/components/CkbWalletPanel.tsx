"use client";

import { ccc } from "@ckb-ccc/connector-react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  LinkSquare02Icon,
  Shield01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import React, { useEffect, useState } from "react";
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";
import { GlassButton } from "@/components/liquid-glass";
import { useAldenContext } from "./Providers";

interface CkbWalletPanelProps {
  compact?: boolean;
}

function InnerWalletPopover({ compact = false }: CkbWalletPanelProps) {
  const { open, disconnect, wallet } = ccc.useCcc();
  const signer = ccc.useSigner();
  const [address, setAddress] = useState<string | null>(null);
  const [balanceCkb, setBalanceCkb] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!signer) {
      setAddress(null);
      setBalanceCkb(null);
      return;
    }

    setLoading(true);
    Promise.all([signer.getRecommendedAddress(), signer.getBalance()])
      .then(([addr, shannons]) => {
        if (!active) return;
        setAddress(addr);
        const ckb = Number(shannons) / 1e8;
        setBalanceCkb(ckb.toLocaleString("en-US", { maximumFractionDigits: 2 }));
      })
      .catch(() => {
        if (!active) return;
        setAddress(null);
        setBalanceCkb(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [signer]);

  if (!compact) {
    return (
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0e0f11] p-5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#8a8f98]">
            <HugeiconsIcon icon={Wallet01Icon} className="size-3.5 text-[#f7f8f8]" />
            <span>CKB Pudge Wallet Inspector (JoyID / CCC)</span>
          </div>
          {address ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#30d158]/30 bg-[#30d158]/10 px-2.5 py-0.5 text-xs font-medium text-[#30d158]">
                <HugeiconsIcon icon={Shield01Icon} className="size-3.5" />
                {wallet?.name ?? "Connected"}
              </span>
              <span className="font-mono-data text-xs text-[#8a8f98]">
                {address.slice(0, 12)}…{address.slice(-8)}
              </span>
              <span className="font-mono-data font-medium text-[#f7f8f8]">
                {loading ? "Loading…" : `${balanceCkb ?? "0"} CKB`}
              </span>
              <a
                href={`https://pudge.explorer.nervos.org/address/${address}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[#8a8f98] hover:text-[#f7f8f8]"
              >
                Explorer
                <HugeiconsIcon icon={LinkSquare02Icon} className="size-3" />
              </a>
            </div>
          ) : (
            <p className="text-sm text-[#8a8f98]">
              Connect JoyID or a CKB wallet to inspect on-chain Pudge balances alongside Fiber channels.
            </p>
          )}
        </div>

        <div className="shrink-0">
          {address ? (
            <GlassButton size="md" onClick={() => disconnect()}>
              Disconnect
            </GlassButton>
          ) : (
            <GlassButton
              size="md"
              material="tinted"
              className="bg-white text-neutral-950"
              onClick={() => open()}
            >
              Connect CKB
            </GlassButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <GlassPopover from="top">
      <GlassPopoverTrigger
        className="!h-10 !px-3.5 !text-xs border-white/[0.12] bg-white/[0.06] text-[#f7f8f8]"
      >
        <HugeiconsIcon icon={Wallet01Icon} />
        {address ? (
          <span className="font-mono-data">
            {loading ? "…" : `${balanceCkb ?? "0"} CKB`}
          </span>
        ) : (
          <span>Wallet</span>
        )}
      </GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="bottom" align="end" className="w-80">
        <GlassPopoverTitle className="text-sm">CKB Pudge Wallet</GlassPopoverTitle>
        <GlassPopoverDescription className="text-xs">
          Inspect on-chain testnet balances via JoyID / CCC alongside Fiber off-chain channels.
        </GlassPopoverDescription>

        {address ? (
          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-black/25 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#30d158]">
                <HugeiconsIcon icon={Shield01Icon} className="size-3.5" />
                {wallet?.name ?? "Connected"}
              </span>
              <span className="font-mono-data text-[#f7f8f8]">
                {loading ? "Loading…" : `${balanceCkb ?? "0"} CKB`}
              </span>
            </div>
            <p className="font-mono-data text-[11px] text-[#8a8f98] break-all">
              {address}
            </p>
            <a
              href={`https://pudge.explorer.nervos.org/address/${address}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#f7f8f8] underline underline-offset-4 opacity-80 hover:opacity-100"
            >
              View on Pudge Explorer
              <HugeiconsIcon icon={LinkSquare02Icon} className="size-3" />
            </a>
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-[#8a8f98]">
            Optional for judges &amp; users — Fiber Hold Invoices settle off-chain via Alden nodes without wallet popups.
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
          {address ? (
            <GlassPopoverClose onClick={() => disconnect()}>
              Disconnect
            </GlassPopoverClose>
          ) : (
            <>
              <GlassPopoverClose>Close</GlassPopoverClose>
              <GlassPopoverClose variant="solid" onClick={() => open()}>
                Connect JoyID
              </GlassPopoverClose>
            </>
          )}
        </div>
      </GlassPopoverContent>
    </GlassPopover>
  );
}

export function CkbWalletPanel({ compact = false }: CkbWalletPanelProps) {
  const { cccReady } = useAldenContext();

  if (!cccReady) {
    if (compact) {
      return (
        <div className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs text-[#8a8f98]">
          <HugeiconsIcon icon={Wallet01Icon} className="size-4" />
          <span>Wallet</span>
        </div>
      );
    }
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#0e0f11] p-5 text-xs text-[#8a8f98]">
        Initializing CKB Pudge wallet connector…
      </div>
    );
  }

  return <InnerWalletPopover compact={compact} />;
}
