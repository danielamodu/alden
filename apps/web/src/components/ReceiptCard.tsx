"use client";

import {
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import React, { useState } from "react";
import type { TradeRecord } from "@/lib/api-types.generated";
import { verifyPreimageLocally } from "@/lib/preimage";

export function explorerTxUrl(channelOutpoint: string): string {
  const txHash = channelOutpoint.startsWith("0x")
    ? channelOutpoint.slice(0, 66)
    : `0x${channelOutpoint.slice(0, 64)}`;
  return `https://pudge.explorer.nervos.org/transaction/${txHash}`;
}

export function ReceiptCard({
  trade,
  showPermalink = true,
}: {
  trade: TradeRecord;
  showPermalink?: boolean;
}) {
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    computedHash: string;
  } | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleVerifyHash = async () => {
    setVerifyErr(null);
    if (!trade.preimage || !trade.paymentHash) {
      setVerifyErr("Both preimage and paymentHash are required once settled.");
      return;
    }
    try {
      const res = await verifyPreimageLocally(trade.preimage, trade.paymentHash);
      setVerifyResult(res);
    } catch (err) {
      setVerifyErr(
        err instanceof Error ? err.message : "Local SHA-256 verification failed."
      );
    }
  };

  const handleCopyShareLink = async () => {
    try {
      const url = `${window.location.origin}/receipts/${trade.id}`;
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  };

  return (
    <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-dashed border-[var(--border-subtle)]">
        <div className="space-y-1">
          <div className="font-mono-telemetry text-[11px] uppercase tracking-[0.14em] text-[#E2664B]">
            Cryptographic Receipt
          </div>
          <h3 className="text-2xl font-semibold tracking-tight tabular-nums">
            {trade.displayAmount} {trade.asset} ↔{" "}
            {Number(trade.fiatAmount).toLocaleString("en-US")} {trade.corridor}
          </h3>
          <div className="font-mono-telemetry text-xs text-[var(--ink-secondary)]">
            {trade.direction} · {trade.agentId} · Ref:{" "}
            {trade.fiatReference ?? "—"}
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold ${
            trade.status === "SETTLED"
              ? "bg-[var(--status-settled-bg)] text-[var(--status-settled-ink)]"
              : "bg-[var(--surface-secondary)] text-[var(--ink-primary)]"
          }`}
        >
          {trade.status}
        </span>
      </div>

      {/* Measured Latency & Routing Telemetry */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-dashed border-[var(--border-subtle)] tabular-nums">
        <div>
          <div className="text-[11px] text-[var(--ink-secondary)]">Lock Latency</div>
          <div className="text-lg font-semibold">
            {trade.lockLatencyMs !== null ? `${trade.lockLatencyMs}ms` : "—"}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--ink-secondary)]">
            Settle Latency
          </div>
          <div className="text-lg font-semibold">
            {trade.settleLatencyMs !== null ? `${trade.settleLatencyMs}ms` : "—"}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--ink-secondary)]">Fiber Hops</div>
          <div className="text-lg font-semibold">
            {trade.routeHops !== null ? `${trade.routeHops} hop` : "1 hop"}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--ink-secondary)]">L1 Gas Paid</div>
          <div className="text-lg font-semibold text-[#6E8A6A]">0 L1 tx</div>
        </div>
      </div>

      {/* Hash & Preimage Proofs */}
      <div className="space-y-3 text-xs">
        <div className="rounded-xl p-3.5 bg-[var(--surface-stone)] border border-[var(--border-subtle)] space-y-2">
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              Trade ID
            </div>
            <div className="font-mono-telemetry break-all">{trade.id}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              Payment Hash (SHA-256)
            </div>
            <div className="font-mono-telemetry break-all">
              {trade.paymentHash ?? "Pending"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              Revealed Preimage
            </div>
            <div className="font-mono-telemetry break-all">
              {trade.preimage ?? "Not revealed yet (locked in browser custody)"}
            </div>
          </div>
        </div>

        {trade.channelOutpoint && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-[var(--ink-secondary)] font-mono-telemetry truncate max-w-md">
              Channel: {trade.channelOutpoint}
            </span>
            <a
              href={explorerTxUrl(trade.channelOutpoint)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#E2664B] hover:underline shrink-0"
            >
              View Funding Tx on CKB Pudge Explorer
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
            </a>
          </div>
        )}

        {trade.invoiceAddress && (
          <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowInvoice((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium bg-[var(--surface-secondary)]/50 hover:bg-[var(--surface-secondary)] transition"
            >
              <span>Hold Invoice String (Fibt)</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${
                  showInvoice ? "rotate-180" : ""
                }`}
              />
            </button>
            {showInvoice && (
              <div className="p-3.5 font-mono-telemetry text-[11px] break-all bg-[var(--surface-stone)] border-t border-[var(--border-subtle)]">
                {trade.invoiceAddress}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Local WebCrypto Verifier */}
      <div className="pt-2 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleVerifyHash}
            disabled={!trade.preimage || !trade.paymentHash}
            className="px-5 py-2.5 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 transition disabled:opacity-45"
          >
            <ShieldCheck className="w-4 h-4 text-[#8DB588]" strokeWidth={2} />
            <span>Re-verify Hash Locally</span>
          </button>

          {showPermalink && (
            <>
              <Link
                href={`/receipts/${trade.id}`}
                className="px-4 py-2.5 rounded-full border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--surface-secondary)] transition"
              >
                Open Receipt Page
              </Link>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="px-4 py-2.5 rounded-full border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--surface-secondary)] transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedUrl ? "Link Copied" : "Copy Link"}</span>
              </button>
            </>
          )}
        </div>

        {verifyResult && (
          <div
            className={`rounded-xl px-4 py-3 text-xs flex items-start gap-2.5 ${
              verifyResult.valid
                ? "bg-[var(--status-settled-bg)] text-[var(--status-settled-ink)]"
                : "bg-[var(--status-rejected-bg)] text-[var(--status-rejected-ink)]"
            }`}
          >
            {verifyResult.valid ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 min-w-0">
              <div className="font-semibold">
                {verifyResult.valid
                  ? "MATCH — WebCrypto SHA-256(preimage) === paymentHash"
                  : "MISMATCH — Hash verification failed"}
              </div>
              <div className="font-mono-telemetry text-[11px] break-all opacity-85">
                Computed: {verifyResult.computedHash}
              </div>
            </div>
          </div>
        )}

        {verifyErr && (
          <div className="rounded-xl px-4 py-2.5 text-xs bg-[var(--status-rejected-bg)] text-[var(--status-rejected-ink)]">
            {verifyErr}
          </div>
        )}
      </div>
    </div>
  );
}
