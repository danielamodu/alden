"use client";

import { RefreshCw } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { getNetworkGraph } from "@/lib/api-client";
import type {
  AgentId,
  NetworkGraphSnapshot,
  TradeRecord,
} from "@/lib/api-types.generated";

const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  "customer-fnn": { x: 150, y: 150 },
  "agent-jakarta": { x: 470, y: 78 },
  "agent-lagos": { x: 470, y: 222 },
};

function shortHex(val: string): string {
  if (val.length <= 14) return val;
  return `${val.slice(0, 8)}…${val.slice(-6)}`;
}

function formatCkb(units?: string): string {
  if (!units) return "—";
  const n = Number(units) / 1e8;
  if (!Number.isFinite(n)) return "—";
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} CKB`;
}

export function RouteMap({
  activeTrade,
  highlightAgentId,
}: {
  activeTrade?: TradeRecord | null;
  highlightAgentId?: AgentId;
}) {
  const [graph, setGraph] = useState<NetworkGraphSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    setLoading(true);
    getNetworkGraph()
      .then(setGraph)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 15_000);
    return () => clearInterval(id);
  }, [refresh]);

  const targetAgent = activeTrade?.agentId ?? highlightAgentId ?? "agent-jakarta";
  const customerNode = graph?.nodes.find((n) => n.alias === "customer-fnn");
  const jakartaNode = graph?.nodes.find((n) => n.alias === "agent-jakarta");
  const lagosNode = graph?.nodes.find((n) => n.alias === "agent-lagos");
  const relayNodes = graph?.nodes.filter((n) => n.role === "relay").slice(0, 2) ?? [];

  const aliasForPubkey = (pub: string): string =>
    graph?.nodes.find((n) => n.pubkey === pub)?.alias ?? shortHex(pub);

  const isInFlight =
    activeTrade?.status === "LOCKED_IN_FLIGHT" ||
    activeTrade?.status === "FIAT_MARKED_SENT";
  const isSettled = activeTrade?.status === "SETTLED";

  const activeStroke = isSettled
    ? "#6E8A6A"
    : isInFlight
      ? "#E2664B"
      : "#B8B2A6";

  const coordsForAlias = (alias: string, idx: number) => {
    if (NODE_POSITIONS[alias]) return NODE_POSITIONS[alias];
    return idx % 2 === 0 ? { x: 650, y: 95 } : { x: 650, y: 205 };
  };

  const displayedNodes = [
    customerNode ?? { pubkey: "02768330…1e8c", alias: "customer-fnn", role: "customer" as const },
    jakartaNode ?? { pubkey: "036df616…5b07", alias: "agent-jakarta", role: "agent" as const },
    lagosNode ?? { pubkey: "03a263c8…64a5", alias: "agent-lagos", role: "agent" as const },
    ...relayNodes,
  ];

  const isEdgeHighlighted = (n1Alias: string, n2Alias: string) => {
    const pair = [n1Alias, n2Alias];
    return pair.includes("customer-fnn") && pair.includes(targetAgent);
  };

  return (
    <div className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-primary)] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-mono-telemetry text-[11px] uppercase tracking-[0.14em] text-[#E2664B]">
            Live Fiber Network Route &amp; Channel Map
          </div>
          <div className="text-sm font-medium text-[var(--ink-secondary)] mt-0.5">
            {activeTrade
              ? `Active HTLC path: customer-fnn ${
                  activeTrade.direction === "CASH_OUT" ? "→" : "←"
                } ${activeTrade.agentId} (${activeTrade.status})`
              : "3 live CKB Pudge Testnet fnn v0.10.1 nodes + public relays"}
          </div>
        </div>

        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--surface-secondary)] transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Graph</span>
        </button>
      </div>

      {/* 3-Node Triangle + Relay SVG */}
      <div className="rounded-[18px] bg-[#141413] text-[#F3F1EC] p-4 overflow-x-auto">
        <svg viewBox="0 0 760 280" className="w-full min-w-[560px] h-56">
          {/* Baseline triangle links */}
          {[
            { a: "customer-fnn", b: "agent-jakarta" },
            { a: "customer-fnn", b: "agent-lagos" },
            { a: "agent-jakarta", b: "agent-lagos" },
          ].map((edge) => {
            const p1 = NODE_POSITIONS[edge.a];
            const p2 = NODE_POSITIONS[edge.b];
            const active = isEdgeHighlighted(edge.a, edge.b);
            return (
              <line
                key={`${edge.a}-${edge.b}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={active ? activeStroke : "rgba(255,255,255,0.22)"}
                strokeWidth={active ? 3.5 : 1.75}
                strokeDasharray={active && isInFlight ? "8 6" : undefined}
              />
            );
          })}

          {/* Relay dashed connections */}
          {relayNodes.map((rn, idx) => {
            const pos = coordsForAlias(rn.alias, idx);
            const anchor = idx % 2 === 0 ? NODE_POSITIONS["agent-jakarta"] : NODE_POSITIONS["agent-lagos"];
            return (
              <line
                key={rn.pubkey}
                x1={anchor.x}
                y1={anchor.y}
                x2={pos.x}
                y2={pos.y}
                stroke="rgba(255,255,255,0.16)"
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
            );
          })}

          {/* Nodes */}
          {displayedNodes.map((node, idx) => {
            const pos = coordsForAlias(node.alias, idx);
            const isTarget = node.alias === targetAgent || node.alias === "customer-fnn";
            const fill =
              node.role === "relay"
                ? "#2A2825"
                : isTarget
                  ? "#E2664B"
                  : "#33312D";
            return (
              <g key={`${node.alias}-${idx}`}>
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={node.role === "relay" ? 18 : 26}
                  fill={fill}
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth={1.5}
                />
                <text
                  x={pos.x}
                  y={pos.y + 44}
                  textAnchor="middle"
                  fill="#F3F1EC"
                  fontSize="12"
                  fontWeight="600"
                >
                  {node.alias}
                </text>
                <text
                  x={pos.x}
                  y={pos.y + 59}
                  textAnchor="middle"
                  fill="rgba(255,255,255,0.55)"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {shortHex(node.pubkey)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Channels List */}
      {graph && graph.channels.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {graph.channels.slice(0, 6).map((ch) => (
            <div
              key={ch.channelOutpoint}
              className="rounded-xl p-3 border border-[var(--border-subtle)] bg-[var(--surface-stone)] space-y-1"
            >
              <div className="font-semibold truncate">
                {aliasForPubkey(ch.node1)} ↔ {aliasForPubkey(ch.node2)}
              </div>
              <div className="font-mono-telemetry text-[11px] text-[var(--ink-secondary)]">
                Cap: {formatCkb(ch.capacityUnits)}
              </div>
              {(ch.localBalance || ch.remoteBalance) && (
                <div className="font-mono-telemetry text-[11px] text-[var(--ink-secondary)]">
                  Local {formatCkb(ch.localBalance)} / Remote{" "}
                  {formatCkb(ch.remoteBalance)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
