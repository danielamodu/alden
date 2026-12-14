"use client";

import {
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Repeat,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import { AppTopBar } from "@/components/AppTopBar";
import { QrDisplay, QrScanner } from "@/components/QrHandoff";
import { ReceiptCard } from "@/components/ReceiptCard";
import {
  acceptTrade,
  createSession,
  getAgents,
  KasaApiError,
  listTrades,
  lockTrade,
  markFiatSent,
  rebalanceAgent,
  releaseTrade,
  subscribeTradeEvents,
} from "@/lib/api-client";
import type {
  AgentId,
  AgentListing,
  TradeRecord,
} from "@/lib/api-types.generated";
import {
  generatePreimageAndHash,
  loadLocalPreimage,
  saveLocalPreimage,
} from "@/lib/preimage";
import { getOnboardingProfile, isReturningUser } from "@/lib/session-state";

function fmtCkb(units?: string): string {
  const n = Number(units || "0") / 1e8;
  return Number.isFinite(n)
    ? n.toLocaleString("en-US", { maximumFractionDigits: 1 })
    : "0";
}

export default function AgentTerminalPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [deskId, setDeskId] = useState<AgentId>("agent-jakarta");
  const [agents, setAgents] = useState<AgentListing[]>([]);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [fiatRef, setFiatRef] = useState("BRI-DESK-2026");
  const [adminSecret, setAdminSecret] = useState("kasa-local-dev-admin-secret");
  const [rebalanceResult, setRebalanceResult] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [agentPreimage, setAgentPreimage] = useState<string | null>(null);

  useEffect(() => {
    if (!isReturningUser()) {
      router.replace("/login");
      return;
    }
    const profile = getOnboardingProfile();
    if (!profile || !profile.completedAt) {
      router.replace("/onboarding");
      return;
    }
    setAuthorized(true);
  }, [router]);

  const refreshData = useCallback(async () => {
    try {
      const [agList, trList] = await Promise.all([getAgents(), listTrades()]);
      setAgents(agList);
      setTrades(trList);
    } catch {
      // Keep previous view if transient poll fails.
    }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    void createSession("agent").catch(() => {});
    void refreshData();
    const id = setInterval(() => {
      void refreshData();
    }, 5000);
    return () => clearInterval(id);
  }, [authorized, refreshData]);

  const deskTrades = trades.filter((t) => t.agentId === deskId);
  const selectedTrade =
    deskTrades.find((t) => t.id === selectedTradeId) ?? deskTrades[0] ?? null;

  useEffect(() => {
    if (!selectedTrade) {
      setAgentPreimage(null);
      return;
    }
    setAgentPreimage(loadLocalPreimage(selectedTrade.id));
    const unsub = subscribeTradeEvents(selectedTrade.id, (ev) => {
      setTrades((prev) => {
        const idx = prev.findIndex((p) => p.id === ev.trade.id);
        if (idx === -1) return [ev.trade, ...prev];
        const copy = [...prev];
        copy[idx] = ev.trade;
        return copy;
      });
    });
    return unsub;
  }, [selectedTrade?.id]);

  const activeAgent = agents.find((a) => a.id === deskId);
  const inboundCkb = Number(activeAgent?.availableInbound || "0") / 1e8;
  const outboundCkb = Number(activeAgent?.availableOutbound || "0") / 1e8;
  const totalCap = inboundCkb + outboundCkb;
  const outboundPct =
    totalCap > 0 ? Math.round((outboundCkb / totalCap) * 100) : 50;

  const handleRebalance = async () => {
    setErrorMsg(null);
    setRebalanceResult(null);
    setBusy("rebalance");
    try {
      const res = await rebalanceAgent(deskId, "100000000", adminSecret.trim());
      setRebalanceResult(
        `Circular rebalance complete · tx hash ${res.paymentHash.slice(0, 14)}…`
      );
      await refreshData();
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError
          ? err.message
          : "Circular rebalance failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleMarkFiatSent = async () => {
    if (!selectedTrade) return;
    setErrorMsg(null);
    setBusy("fiat");
    try {
      await createSession("agent");
      const updated = await markFiatSent(selectedTrade.id, {
        fiatReference: fiatRef.trim() || "DESK-PAYOUT-01",
      });
      setTrades((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Could not mark fiat sent."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleCashInAcceptAndLock = async () => {
    if (!selectedTrade) return;
    setErrorMsg(null);
    setBusy("accept");
    try {
      await createSession("agent");
      const { preimage, paymentHash } = await generatePreimageAndHash();
      saveLocalPreimage(selectedTrade.id, preimage);
      setAgentPreimage(preimage);
      await acceptTrade(selectedTrade.id, { paymentHash });
      const locked = await lockTrade(selectedTrade.id);
      setTrades((prev) => prev.map((t) => (t.id === locked.id ? locked : t)));
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Failed to accept & lock."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleRelease = async (preimageHex: string) => {
    if (!selectedTrade) return;
    setErrorMsg(null);
    setBusy("release");
    try {
      const settled = await releaseTrade(selectedTrade.id, {
        preimage: preimageHex,
      });
      setTrades((prev) =>
        prev.map((t) => (t.id === settled.id ? settled : t))
      );
      await refreshData();
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Release failed."
      );
    } finally {
      setBusy(null);
    }
  };

  if (!authorized) {
    return <div className="min-h-dvh bg-[#08090a]" />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <AppTopBar />

      <main className="flex-1 max-w-[1360px] mx-auto w-full px-5 sm:px-10 py-10 space-y-8">
        {/* Desk Switcher + Channel Gauge + Circular Rebalance */}
        <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="font-mono-telemetry text-[11px] uppercase tracking-[0.14em] text-[#E2664B]">
                Local Liquidity Desk Terminal
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                {activeAgent?.displayName ?? "Desk Operator"}
              </h1>
              <p className="text-xs text-[var(--ink-secondary)] font-mono-telemetry">
                Pubkey: {activeAgent?.nodePubkey ?? "Loading…"} · Corridors:{" "}
                {activeAgent?.supportedCorridors.join(" / ") ?? "IDR / PHP / NGN"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["agent-jakarta", "agent-lagos"] as AgentId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setDeskId(id);
                    setSelectedTradeId(null);
                    setRebalanceResult(null);
                  }}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                    deskId === id
                      ? "bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                      : "border border-[var(--border-subtle)] bg-[var(--surface-secondary)] hover:opacity-80"
                  }`}
                >
                  {id === "agent-jakarta"
                    ? "Jakarta Desk (IDR / PHP)"
                    : "Lagos Desk (NGN)"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 pt-4 border-t border-[var(--border-subtle)] items-center">
            <div className="lg:col-span-7 space-y-2.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span>
                  Outbound Capacity:{" "}
                  <strong>{fmtCkb(activeAgent?.availableOutbound)} CKB</strong>
                </span>
                <span>
                  Inbound Capacity:{" "}
                  <strong>{fmtCkb(activeAgent?.availableInbound)} CKB</strong>
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--surface-secondary)] overflow-hidden flex">
                <div
                  className="bg-[#E2664B] transition-all duration-300"
                  style={{ width: `${outboundPct}%` }}
                />
                <div
                  className="bg-[#6E8A6A] transition-all duration-300"
                  style={{ width: `${100 - outboundPct}%` }}
                />
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)]">
                Live balance across {activeAgent?.channelOutpoints.length ?? 2}{" "}
                ChannelReady Fiber channels ({outboundPct}% outbound /{" "}
                {100 - outboundPct}% inbound)
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="password"
                value={adminSecret}
                onChange={(e) => setAdminSecret(e.target.value)}
                aria-label="Admin secret for rebalance"
                placeholder="Admin secret"
                className="flex-1 rounded-full px-4 py-2 text-xs border border-[var(--border-subtle)] bg-[var(--surface-stone)] focus:outline-none"
              />
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleRebalance}
                className="px-5 py-2.5 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-50 shrink-0"
              >
                <Repeat
                  className={`w-3.5 h-3.5 text-[#E2664B] ${
                    busy === "rebalance" ? "animate-spin" : ""
                  }`}
                />
                <span>1-Click Circular Rebalance (1 CKB)</span>
              </button>
            </div>
          </div>

          {rebalanceResult && (
            <div className="rounded-xl px-4 py-2.5 text-xs bg-[var(--status-settled-bg)] text-[var(--status-settled-ink)] font-medium">
              {rebalanceResult}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl px-4 py-2.5 text-xs bg-[var(--status-rejected-bg)] text-[var(--status-rejected-ink)]">
              {errorMsg}
            </div>
          )}
        </section>

        {/* Order Queue + Selected Trade Operator Console */}
        <section className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left 5 Cols: Order Queue */}
          <div className="lg:col-span-5 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Live Desk Queue</h2>
              <button
                type="button"
                onClick={() => void refreshData()}
                className="inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>

            {deskTrades.length === 0 ? (
              <div className="rounded-2xl p-6 text-center text-xs text-[var(--ink-secondary)] bg-[var(--surface-stone)] space-y-2">
                <p>No trades queued for this desk yet.</p>
                <Link
                  href="/demo"
                  className="inline-flex items-center gap-1 font-semibold text-[#E2664B] hover:underline"
                >
                  Launch Split-Screen Demo <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                {deskTrades.slice(0, 20).map((tr) => {
                  const active = selectedTrade?.id === tr.id;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => setSelectedTradeId(tr.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition ${
                        active
                          ? "border-[#E2664B] bg-[var(--surface-stone)]"
                          : "border-[var(--border-subtle)] hover:bg-[var(--surface-secondary)]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold tabular-nums">
                          {tr.displayAmount} {tr.asset} ↔{" "}
                          {Number(tr.fiatAmount).toLocaleString("en-US")}{" "}
                          {tr.corridor}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            tr.status === "SETTLED"
                              ? "bg-[var(--status-settled-bg)] text-[var(--status-settled-ink)]"
                              : tr.status === "LOCKED_IN_FLIGHT" ||
                                  tr.status === "FIAT_MARKED_SENT"
                                ? "bg-[#E2664B]/15 text-[#E2664B]"
                                : "bg-[var(--surface-secondary)] text-[var(--ink-secondary)]"
                          }`}
                        >
                          {tr.status}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] font-mono-telemetry text-[var(--ink-secondary)]">
                        <span>{tr.direction}</span>
                        <span>{tr.id.slice(0, 8)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 7 Cols: Active Trade Workspace */}
          <div className="lg:col-span-7 space-y-6">
            {selectedTrade ? (
              selectedTrade.status === "SETTLED" ? (
                <ReceiptCard trade={selectedTrade} />
              ) : (
                <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                    <div>
                      <div className="font-mono-telemetry text-[11px] uppercase tracking-[0.14em] text-[#E2664B]">
                        {selectedTrade.direction} · {selectedTrade.corridor}
                      </div>
                      <h2 className="text-2xl font-semibold tabular-nums mt-1">
                        {selectedTrade.displayAmount} {selectedTrade.asset} ↔{" "}
                        {Number(selectedTrade.fiatAmount).toLocaleString("en-US")}{" "}
                        {selectedTrade.corridor}
                      </h2>
                    </div>

                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--surface-secondary)]">
                      {selectedTrade.status}
                    </span>
                  </div>

                  {/* Cryptographic Lock Proof Card */}
                  <div className="rounded-2xl p-4 bg-[var(--surface-stone)] border border-[var(--border-subtle)] space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold">
                      <ShieldCheck className="w-4 h-4 text-[#6E8A6A]" />
                      <span>Hold Invoice Lock Proof</span>
                    </div>
                    <div className="font-mono-telemetry text-[11px] text-[var(--ink-secondary)] break-all">
                      payment_hash: {selectedTrade.paymentHash ?? "Pending acceptance"}
                    </div>
                    <div className="font-mono-telemetry text-[11px] text-[var(--ink-secondary)]">
                      Lock latency:{" "}
                      {selectedTrade.lockLatencyMs !== null
                        ? `${selectedTrade.lockLatencyMs}ms`
                        : "Waiting for HTLC lock"}
                    </div>
                  </div>

                  {/* CASH_OUT Agent Actions */}
                  {selectedTrade.direction === "CASH_OUT" && (
                    <div className="space-y-5">
                      {selectedTrade.status === "LOCKED_IN_FLIGHT" && (
                        <div className="space-y-3">
                          <label className="block text-xs font-medium">
                            Fiat Bank Transfer Reference
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              type="text"
                              value={fiatRef}
                              onChange={(e) => setFiatRef(e.target.value)}
                              className="flex-1 rounded-full px-4 py-2.5 text-xs border border-[var(--border-subtle)] bg-[var(--surface-stone)] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={handleMarkFiatSent}
                              className="px-6 py-2.5 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold hover:opacity-90 transition disabled:opacity-50"
                            >
                              {busy === "fiat"
                                ? "Submitting…"
                                : "Mark Fiat Sent"}
                            </button>
                          </div>
                        </div>
                      )}

                      {(selectedTrade.status === "LOCKED_IN_FLIGHT" ||
                        selectedTrade.status === "FIAT_MARKED_SENT") && (
                        <QrScanner
                          onSubmitKey={handleRelease}
                          disabled={busy !== null}
                          submitLabel="Scan / Paste Customer Preimage & Settle"
                        />
                      )}
                    </div>
                  )}

                  {/* CASH_IN Agent Actions */}
                  {selectedTrade.direction === "CASH_IN" && (
                    <div className="space-y-5">
                      {selectedTrade.status === "CREATED" && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={handleCashInAcceptAndLock}
                          className="w-full h-12 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#E2664B]" />
                          <span>
                            {busy === "accept"
                              ? "Generating Preimage & Locking…"
                              : "Accept Cash-In & Lock Funds on Customer Invoice"}
                          </span>
                        </button>
                      )}

                      {(selectedTrade.status === "LOCKED_IN_FLIGHT" ||
                        selectedTrade.status === "FIAT_MARKED_SENT") &&
                        agentPreimage && (
                          <div className="space-y-4">
                            <QrDisplay
                              value={agentPreimage}
                              darkSurface={false}
                              label="Agent Release QR (CASH_IN)"
                              caption="Customer scans this after cash receipt clears, or click Release below once bank credit settles."
                            />
                            {selectedTrade.status === "FIAT_MARKED_SENT" && (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void handleRelease(agentPreimage)}
                                className="w-full h-12 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold hover:opacity-90 transition disabled:opacity-50"
                              >
                                Confirm Fiat Cleared &amp; Release Crypto
                              </button>
                            )}
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-12 text-center text-sm text-[var(--ink-secondary)]">
                Select a trade from the queue on the left to manage settlement.
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
