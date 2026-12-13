# Kasa — 2-Minute Judge Demo Script (`<= 115s`)

> **Goal:** Prove the entire value proposition—sub-second Hold Invoice lock, cryptographic scam protection, bidirectional local cash settlement, and verifiable receipts—live in one continuous flow with zero cuts or mocks.

---

## Timeline & Shot-by-Shot Cue Sheet

### 0:00 – 0:15 · The Problem & 10-Second Pitch *(Start on `/demo`)*
- **On screen:** `/demo` showing the live Fiber topology (`customer-fnn`, `agent-jakarta`, `agent-lagos`, public relays) + side-by-side Customer & Desk panes.
- **Say:** *"Binance P2P freezes accounts; direct OTC deadlocks on who sends first. Kasa is Binance P2P without Binance—local cash-out and cash-in in ~53 milliseconds on Nervos Fiber Hold Invoices with zero platform custody."*

### 0:15 – 0:40 · Live Hold Invoice Lock & Route Map *(Pane A: Customer)*
- **Action:** Set `1` or `2 CKB` (`CASH_OUT`, `IDR`, `agent-jakarta`) and click **Lock CKB & Generate Key**.
- **Point out:**
  1. The browser generated a 32-byte `preimage` locally via WebCrypto and sent only its SHA-256 `paymentHash`.
  2. Within ~50–65ms, `customer-fnn` ran `parse_invoice`, locked the HTLC across the live testnet channel (`LOCKED_IN_FLIGHT`), and rendered the Release QR code (`Customer Preimage Custody`).
  3. Notice the SVG `RouteMap` above turned terracotta (`customer-fnn → agent-jakarta`) live.

### 0:40 – 1:05 · Live Scam-Protection Proof *(Pane B: Local Desk)*
- **Action:** Click **Simulate Agent Scam (Unauthorized Settle)**.
- **Point out:** Green banner **`SCAM BLOCKED (1ms) — Raw fnn settle_invoice Rejected: preimage mismatch: Hash mismatch`**.
- **Say:** *"Even if a malicious cash desk tries to claim the locked crypto directly on their Fiber node with a fake key before wiring Rupiah, `fnn v0.10.1` rejects it mathematically in 1 millisecond."*

### 1:05 – 1:25 · Fiat Payout & Atomic Preimage Release *(Pane B → Pane A → `/receipts/[id]`)*
- **Action:**
  1. In Pane B, click **Mark Fiat Payout Sent** (`BRI-DEMO-2026`).
  2. In Pane A, click **Confirm Cash Arrived & Release Preimage** → trade settles cleanly (`SETTLED` in ~1–2ms).
  3. Click **Open Receipt Page** and click **Re-verify Hash Locally**.
- **Point out:** Green **`MATCH — WebCrypto SHA-256(preimage) === paymentHash`** badge, lock/settle ms telemetry, `0 L1 tx`, and clickable CKB Pudge Explorer funding transaction link.

### 1:25 – 1:50 · Bidirectional Cash-In, Circular Rebalance & Benchmarks (`/agent` + `/demo` Bottom)
- **Action:**
  1. Scroll briefly on `/demo` to show `Corridor Economics Comparator` reading live **`PROOF_REPORT.json (25/25 cycles · 10/10 adversarial pass · 52.4ms avg lock / 1.2ms settle)`**.
  2. Open `/agent` (`agent-jakarta` / `agent-lagos`), show live channel capacity gauges, and mention bidirectional `CASH_IN` + **1-Click Circular Rebalance** (`allow_self_payment`).
- **Closing line:** *"Three live `fnn v0.10.1` nodes on CKB Pudge Testnet, Rust backend with SQLite WAL, 25/25 live cycles and 10/10 adversarial tests passing. Kasa turns Fiber Hold Invoices into instant local cash."*
