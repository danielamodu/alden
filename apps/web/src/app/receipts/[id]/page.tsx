"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppTopBar } from "@/components/AppTopBar";
import { ReceiptCard } from "@/components/ReceiptCard";
import { getTrade, KasaApiError } from "@/lib/api-client";
import type { TradeRecord } from "@/lib/api-types.generated";

export default function ReceiptDetailPage() {
  const params = useParams<{ id: string }>();
  const tradeId = params?.id ?? "";
  const [trade, setTrade] = useState<TradeRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!tradeId) return;
    getTrade(tradeId)
      .then(setTrade)
      .catch((err) => {
        setErrorMsg(
          err instanceof KasaApiError ? err.message : "Trade not found."
        );
      });
  }, [tradeId]);

  return (
    <div className="min-h-screen flex flex-col">
      <AppTopBar />

      <main className="flex-1 max-w-3xl mx-auto w-full px-5 sm:px-8 py-12 space-y-6">
        <Link
          href="/demo"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Split-Screen Demo</span>
        </Link>

        {errorMsg ? (
          <div className="rounded-2xl p-6 border border-[var(--border-subtle)] bg-[var(--status-rejected-bg)] text-[var(--status-rejected-ink)] text-sm">
            {errorMsg}
          </div>
        ) : trade ? (
          <ReceiptCard trade={trade} showPermalink={false} />
        ) : (
          <div className="rounded-2xl p-8 border border-[var(--border-subtle)] bg-[var(--surface-primary)] text-sm text-[var(--ink-secondary)]">
            Loading cryptographic receipt…
          </div>
        )}
      </main>
    </div>
  );
}
