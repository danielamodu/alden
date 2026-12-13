"use client";

import {
  ArrowRight,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { AppTopBar } from "@/components/AppTopBar";
import { EconomicsCompare } from "@/components/EconomicsCompare";
import { QrDisplay } from "@/components/QrHandoff";
import { ReceiptCard } from "@/components/ReceiptCard";
import { RouteMap } from "@/components/RouteMap";
import {
  acceptTrade,
  cancelTrade,
  createSession,
  createTrade,
  getAgents,
  KasaApiError,
  lockTrade,
  markFiatSent,
  probeUnauthorizedSettle,
  releaseTrade,
  subscribeTradeEvents,
} from "@/lib/api-client";
import type {
  AgentId,
  AgentListing,
  AssetSymbol,
  CorridorCode,
  ProbeUnauthorizedSettleResponse,
  TradeDirection,
  TradeRecord,
} from "@/lib/api-types.generated";
import {
  generatePreimageAndHash,
  loadLocalPreimage,
  saveLocalPreimage,
} from "@/lib/preimage";

export default function SplitScreenDemoPage() {
  const [agents, setAgents] = useState<AgentListing[]>([]);
  const [direction, setDirection] = useState<TradeDirection>("CASH_OUT");
  const [corridor, setCorridor] = useState<CorridorCode>("IDR");
  const [asset, setAsset] = useState<AssetSymbol>("CKB");
  const [amountInput, setAmountInput] = useState("2");
  const [agentId, setAgentId] = useState<AgentId>("agent-jakarta");
  const [fiatRefInput, setFiatRefInput] = useState("BRI-DEMO-2026");

  const [activeTrade, setActiveTrade] = useState<TradeRecord | null>(null);
  const [localPreimage, setLocalPreimage] = useState<string | null>(null);
  const [scamProbe, setScamProbe] =
    useState<ProbeUnauthorizedSettleResponse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void createSession("demo").catch(() => {});
    getAgents()
      .then(setAgents)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeTrade) return;
    const saved = loadLocalPreimage(activeTrade.id);
    if (saved) setLocalPreimage(saved);
    return subscribeTradeEvents(activeTrade.id, (ev) => {
      setActiveTrade(ev.trade);
    });
  }, [activeTrade?.id]);

  const activeAgent =
    agents.find((a) => a.id === agentId) ??
    agents[0] ?? {
      id: "agent-jakarta" as AgentId,
      displayName: "Jakarta Cash Desk",
      fxRates: { IDR: 16250, NGN: 1565, PHP: 58.4 },
      feeBps: 35,
    };

  const numericAmount = Number(amountInput) || 0;
  const rate = activeAgent.fxRates[corridor] ?? 16250;
  const netFiat = numericAmount * rate * (1 - activeAgent.feeBps / 10_000);
  const formattedFiat = Number.isFinite(netFiat)
    ? new Intl.NumberFormat("en-US", {
        maximumFractionDigits: corridor === "IDR" ? 0 : 2,
      }).format(netFiat)
    : "0";

  const handleStartTrade = async () => {
    setErrorMsg(null);
    setScamProbe(null);
    if (numericAmount <= 0) {
      setErrorMsg("Enter a valid positive amount.");
      return;
    }
    const units = Math.round(numericAmount * 1e8).toString();
    setBusy("create");
    try {
      await createSession("demo");
      if (direction === "CASH_OUT") {
        const { preimage, paymentHash } = await generatePreimageAndHash();
        const created = await createTrade({
          direction: "CASH_OUT",
          corridor,
          asset,
          amountUnits: units,
          displayAmount: amountInput.trim(),
          fiatAmount: formattedFiat.replace(/,/g, ""),
          agentId,
          paymentHash,
          allowMpp: false,
          allowTrampoline: false,
        });
        saveLocalPreimage(created.id, preimage);
        setLocalPreimage(preimage);
        setActiveTrade(created);
        const locked = await lockTrade(created.id);
        setActiveTrade(locked);
      } else {
        const created = await createTrade({
          direction: "CASH_IN",
          corridor,
          asset,
          amountUnits: units,
          displayAmount: amountInput.trim(),
          fiatAmount: formattedFiat.replace(/,/g, ""),
          agentId,
          paymentHash: null,
          allowMpp: false,
          allowTrampoline: false,
        });
        setLocalPreimage(null);
        setActiveTrade(created);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError
          ? err.message
          : "Could not start live trade on :4000."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleScamProbe = async () => {
    if (!activeTrade) return;
    setErrorMsg(null);
    setBusy("probe");
    try {
      await createSession("demo");
      const res = await probeUnauthorizedSettle(activeTrade.id);
      setScamProbe(res);
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Scam probe failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleAcceptAndLockCashIn = async () => {
    if (!activeTrade) return;
    setErrorMsg(null);
    setBusy("accept");
    try {
      await createSession("demo");
      const { preimage, paymentHash } = await generatePreimageAndHash();
      saveLocalPreimage(activeTrade.id, preimage);
      setLocalPreimage(preimage);
      await acceptTrade(activeTrade.id, { paymentHash });
      const locked = await lockTrade(activeTrade.id);
      setActiveTrade(locked);
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Accept & lock failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleMarkFiatSent = async () => {
    if (!activeTrade) return;
    setErrorMsg(null);
    setBusy("fiat");
    try {
      await createSession("demo");
      const updated = await markFiatSent(activeTrade.id, {
        fiatReference: fiatRefInput.trim() || "DEMO-REF-01",
      });
      setActiveTrade(updated);
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Mark fiat sent failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleRelease = async () => {
    if (!activeTrade) return;
    const secret = localPreimage ?? loadLocalPreimage(activeTrade.id);
    if (!secret) {
      setErrorMsg("Release preimage not found in browser storage.");
      return;
    }
    setErrorMsg(null);
    setBusy("release");
    try {
      const settled = await releaseTrade(activeTrade.id, { preimage: secret });
      setActiveTrade(settled);
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Release failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleCancel = async () => {
    if (!activeTrade) return;
    setErrorMsg(null);
    setBusy("cancel");
    try {
      const cancelled = await cancelTrade(activeTrade.id, {
        reason: "Judge demo cancelled",
      });
      setActiveTrade(cancelled);
    } catch (err) {
      setErrorMsg(
        err instanceof KasaApiError ? err.message : "Cancel failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleReset = () => {
    setActiveTrade(null);
    setLocalPreimage(null);
    setScamProbe(null);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <AppTopBar />

      <main className="flex-1 max-w-[1360px] mx-auto w-full px-5 sm:px-10 py-10 space-y-10">
        {/* Intro */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="font-mono-telemetry text-[11px] uppercase tracking-[0.14em] text-[#E2664B]">
              Split-Screen Judge Mode · 3 Live fnn v0.10.1 Nodes
            </div>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-1">
              Customer vs Local Desk — Side by Side
            </h1>
          </div>

          {activeTrade && (
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 rounded-full border border-[var(--border-subtle)] text-xs font-medium hover:bg-[var(--surface-secondary)] transition self-start"
            >
              Reset Demo
            </button>
          )}
        </div>

        {/* Live Route Map */}
        <RouteMap activeTrade={activeTrade} highlightAgentId={agentId} />

        {errorMsg && (
          <div className="rounded-2xl px-4 py-3 text-xs bg-[var(--status-rejected-bg)] text-[var(--status-rejected-ink)]">
            {errorMsg}
          </div>
        )}

        {/* Side-by-Side Panes */}
        <section className="grid lg:grid-cols-2 gap-8 items-start">
          {/* LEFT PANE: Customer */}
          <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <div className="font-mono-telemetry text-[11px] uppercase tracking-[0.14em] text-[var(--ink-tertiary)]">
                  Pane A · End User
                </div>
                <h2 className="text-xl font-semibold mt-0.5">
                  Customer (`customer-fnn`)
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-[var(--surface-secondary)]">
                {activeTrade ? activeTrade.status : "READY"}
              </span>
            </div>

            {!activeTrade ? (
              <div className="space-y-5">
                <div className="grid grid-cols-2 p-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-secondary)]">
                  {(["CASH_OUT", "CASH_IN"] as TradeDirection[]).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setDirection(dir)}
                      className={`py-2 rounded-full text-xs font-semibold transition ${
                        direction === dir
                          ? "bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                          : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      {dir === "CASH_OUT" ? "Cash Out → Fiat" : "Cash In → Crypto"}
                    </button>
                  ))}
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      Amount ({asset})
                    </span>
                    <input
                      type="number"
                      min="0.5"
                      max="50"
                      step="0.5"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 text-lg font-semibold tabular-nums border border-[var(--border-subtle)] bg-[var(--surface-stone)]"
                    />
                  </label>

                  <div className="space-y-1.5 text-xs">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      Corridor &amp; Desk
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["IDR", "NGN", "PHP"] as CorridorCode[]).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setCorridor(c);
                            setAgentId(
                              c === "NGN" ? "agent-lagos" : "agent-jakarta"
                            );
                          }}
                          className={`py-2 rounded-xl text-xs font-semibold border transition ${
                            corridor === c
                              ? "border-[#E2664B] bg-[var(--surface-stone)]"
                              : "border-[var(--border-subtle)]"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs p-3.5 rounded-xl bg-[var(--surface-stone)] border border-[var(--border-subtle)]">
                  <span>
                    Desk: <strong>{agentId}</strong> ({asset})
                  </span>
                  <div className="flex items-center gap-2">
                    {(["CKB", "RUSD"] as AssetSymbol[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setAsset(s)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          asset === s
                            ? "bg-[#E2664B] text-white"
                            : "bg-[var(--surface-secondary)]"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm font-semibold tabular-nums px-1">
                  <span>Estimated Payout / Due:</span>
                  <span>
                    {formattedFiat} {corridor}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handleStartTrade}
                  className="w-full h-12 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-50"
                >
                  {busy === "create" ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Locking Live Hold Invoice…</span>
                    </>
                  ) : direction === "CASH_OUT" ? (
                    <>
                      <Lock className="w-4 h-4 text-[#E2664B]" />
                      <span>Lock {amountInput} {asset} &amp; Generate Key</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-[#E2664B]" />
                      <span>Create Cash-In Request</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl p-4 bg-[var(--surface-stone)] border border-[var(--border-subtle)] text-xs space-y-1.5">
                  <div className="font-semibold text-base tabular-nums">
                    {activeTrade.displayAmount} {activeTrade.asset} ↔{" "}
                    {Number(activeTrade.fiatAmount).toLocaleString("en-US")}{" "}
                    {activeTrade.corridor}
                  </div>
                  <div className="font-mono-telemetry text-[11px] text-[var(--ink-secondary)] break-all">
                    paymentHash: {activeTrade.paymentHash ?? "Waiting for desk"}
                  </div>
                </div>

                {activeTrade.direction === "CASH_OUT" && localPreimage && (
                  <QrDisplay
                    value={localPreimage}
                    darkSurface={false}
                    label="Customer Preimage Custody"
                    caption="Held locally in browser WebCrypto until fiat transfer clears."
                  />
                )}

                {activeTrade.direction === "CASH_OUT" &&
                  (activeTrade.status === "LOCKED_IN_FLIGHT" ||
                    activeTrade.status === "FIAT_MARKED_SENT") && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={handleRelease}
                      className="w-full h-12 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-50"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#8DB588]" />
                      <span>
                        {busy === "release"
                          ? "Settling on Fiber…"
                          : "Confirm Cash Arrived & Release Preimage"}
                      </span>
                    </button>
                  )}

                {activeTrade.direction === "CASH_IN" &&
                  activeTrade.status === "LOCKED_IN_FLIGHT" && (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={fiatRefInput}
                        onChange={(e) => setFiatRefInput(e.target.value)}
                        className="w-full rounded-full px-4 py-2 text-xs border border-[var(--border-subtle)] bg-[var(--surface-stone)]"
                      />
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={handleMarkFiatSent}
                        className="w-full h-11 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold hover:opacity-90 transition disabled:opacity-50"
                      >
                        Mark Fiat Cash Sent
                      </button>
                    </div>
                  )}

                {(activeTrade.status === "CREATED" ||
                  activeTrade.status === "INVOICE_ISSUED") && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleCancel}
                    className="w-full h-10 rounded-full border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--status-rejected-bg)] transition"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel Trade</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* RIGHT PANE: Local Desk Operator */}
          <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <div className="font-mono-telemetry text-[11px] uppercase tracking-[0.14em] text-[var(--ink-tertiary)]">
                  Pane B · Competing Desk
                </div>
                <h2 className="text-xl font-semibold mt-0.5">
                  Desk Operator ({activeTrade?.agentId ?? agentId})
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-[var(--surface-secondary)]">
                LIVE NODE
              </span>
            </div>

            {!activeTrade ? (
              <div className="rounded-2xl p-8 bg-[var(--surface-stone)] border border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)] leading-relaxed">
                Start a live trade in Pane A. As soon as the Hold Invoice locks
                on `fnn v0.10.1`, this desk receives cryptographic proof and can
                run the live unauthorized-settle scam probe before paying fiat.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl p-4 bg-[var(--surface-stone)] border border-[var(--border-subtle)] text-xs space-y-1.5 font-mono-telemetry">
                  <div>
                    Lock status:{" "}
                    <strong>
                      {activeTrade.lockLatencyMs !== null
                        ? `HTLC HELD (${activeTrade.lockLatencyMs}ms)`
                        : activeTrade.status}
                    </strong>
                  </div>
                  <div>
                    Settle latency:{" "}
                    {activeTrade.settleLatencyMs !== null
                      ? `${activeTrade.settleLatencyMs}ms`
                      : "Awaiting release preimage"}
                  </div>
                </div>

                {/* Live Scam-Protection Probe */}
                {(activeTrade.status === "LOCKED_IN_FLIGHT" ||
                  activeTrade.status === "FIAT_MARKED_SENT") && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={handleScamProbe}
                      className="w-full h-11 rounded-full border border-[#C23B3B]/40 bg-[var(--status-rejected-bg)] text-[var(--status-rejected-ink)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-50"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      <span>
                        {busy === "probe"
                          ? "Calling raw settle_invoice with fake key…"
                          : "Simulate Agent Scam (Unauthorized Settle)"}
                      </span>
                    </button>

                    {scamProbe && (
                      <div className="rounded-xl p-3.5 border border-[#6E8A6A]/40 bg-[var(--status-settled-bg)] text-[var(--status-settled-ink)] text-xs space-y-1">
                        <div className="font-semibold">
                          SCAM BLOCKED ({scamProbe.latencyMs}ms) — Raw fnn
                          settle_invoice Rejected
                        </div>
                        <div className="font-mono-telemetry text-[11px] break-all">
                          {scamProbe.error}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTrade.direction === "CASH_OUT" &&
                  activeTrade.status === "LOCKED_IN_FLIGHT" && (
                    <div className="space-y-2.5 pt-2">
                      <input
                        type="text"
                        value={fiatRefInput}
                        onChange={(e) => setFiatRefInput(e.target.value)}
                        placeholder="Bank payout ref"
                        className="w-full rounded-full px-4 py-2 text-xs border border-[var(--border-subtle)] bg-[var(--surface-stone)]"
                      />
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={handleMarkFiatSent}
                        className="w-full h-11 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition disabled:opacity-50"
                      >
                        <span>Mark Fiat Payout Sent</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                {activeTrade.direction === "CASH_IN" &&
                  activeTrade.status === "CREATED" && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={handleAcceptAndLockCashIn}
                      className="w-full h-12 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold hover:opacity-90 transition disabled:opacity-50"
                    >
                      Accept Cash-In &amp; Lock Agent Funds
                    </button>
                  )}

                {activeTrade.direction === "CASH_IN" &&
                  activeTrade.status === "FIAT_MARKED_SENT" && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={handleRelease}
                      className="w-full h-12 rounded-full bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)] text-xs font-semibold hover:opacity-90 transition disabled:opacity-50"
                    >
                      Confirm Fiat Cleared &amp; Release Preimage
                    </button>
                  )}
              </div>
            )}
          </div>
        </section>

        {/* Settled Receipt Preview */}
        {activeTrade?.status === "SETTLED" && (
          <ReceiptCard trade={activeTrade} />
        )}

        {/* Measured Proof Economics */}
        <EconomicsCompare />
      </main>
    </div>
  );
}
