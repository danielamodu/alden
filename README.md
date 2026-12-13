# Kasa — Zero-Custody Bidirectional P2P Cash Desk on Nervos Fiber

> ***"Binance P2P without Binance."***  
> Instant, non-custodial **CKB / RUSD ↔ Local Currency (`IDR` / `NGN` / `PHP`)** settlement across competing local cash desks in **~53ms**—zero custodial escrow, zero Layer-1 block wait, and zero P2P scam risk—powered by **Nervos Fiber Network (`fnn v0.10.1`) Hold Invoices**.

Built for **Show Me the Use Case: Fiber Network Product Hackathon** (Dec 4 – Dec 18, 2026).

---

## The Problem & Our Fiber Wedge

Millions of freelancers, remote workers, and retail holders in **Indonesia (`IDR`)**, **Nigeria (`NGN`)**, and the **Philippines (`PHP`)** rely on P2P desks to move between digital assets and local bank/mobile-money cash (`BRILink`, `NIP`, `InstaPay` / `GCash`). Every existing rail forces a broken trade-off:

1. **Centralized P2P Exchanges:** Require custodial escrow, freeze accounts arbitrarily, and impose wide spreads.
2. **Direct OTC (WhatsApp / Telegram):** Deadlocks on *"who transfers first?"* — whichever side sends first risks immediate theft.
3. **Layer-1 Smart Contract Escrows:** Force users to pay gas and wait minutes for block confirmations on every single handoff.

### How Kasa Uses Fiber Network Load-Bearingly

Kasa turns a Fiber Network **Hold Invoice** (`new_invoice` with client-supplied `payment_hash` → `settle_invoice(payment_hash, preimage)`) into a sub-second, bidirectional **"cryptographic glass box"**:

- **Client-Side Secret Custody:** The locker's browser generates a 32-byte `preimage` locally via WebCrypto (`crypto.getRandomValues`) and sends only `SHA-256(preimage)` (`payment_hash`). Neither Kasa nor the counterparty ever learns the secret until fiat clears.
- **Anti-Tamper Guard (`parse_invoice`):** Before locking funds, the payer `fnn` node parses the counterparty's invoice and verifies exact `amount`, `payment_hash`, `udt_type_script`, and `payee_pubkey`.
- **Bidirectional Settlement (`CASH_OUT` & `CASH_IN`):** Desks earn spread in both directions, naturally balancing Fiber channels (`customer <-> jakarta <-> lagos`) plus **1-Click Circular Rebalancing** (`allow_self_payment` + `keysend`).
- **Two-Device Camera QR + Split-Screen Judge Demo:** In-person cash handoffs render a Release QR scanned via `html5-qrcode` (or manual key fallback), while `/demo` runs side-by-side live nodes with a **1-click Unauthorized Settle Scam Probe**.

---

## System Architecture

```mermaid
flowchart LR
    Browser["Browser (Customer / Agent / Demo)<br/>WebCrypto preimage · QR · CCC Wallet"]
    Web["Next.js App Router (:3000)<br/>/, /agent, /demo, /receipts/[id]"]
    Api["Rust Axum API (:4000)<br/>SQLx SQLite WAL · Mutex State Machine · SSE"]
    CustomerFnn["customer-fnn (:8227/:8228)"]
    JakartaFnn["agent-jakarta-fnn (:8237/:8238)<br/>IDR / PHP / NGN"]
    LagosFnn["agent-lagos-fnn (:8247/:8248)<br/>NGN / IDR / PHP"]
    Chain["CKB Pudge Testnet<br/>Funding Outpoints & RUSD UDT Whitelist"]

    Browser <-->|"HTTPS / SSE"| Web
    Web -->|"/api/*"| Api
    Api -->|"JSON-RPC 2.0"| CustomerFnn
    Api -->|"JSON-RPC 2.0"| JakartaFnn
    Api -->|"JSON-RPC 2.0"| LagosFnn
    CustomerFnn <-->|"ChannelReady (~53ms HTLC)"| JakartaFnn
    JakartaFnn <-->|"ChannelReady"| LagosFnn
    LagosFnn <-->|"ChannelReady"| CustomerFnn
    CustomerFnn --- Chain
    JakartaFnn --- Chain
    LagosFnn --- Chain
```

### Key Surfaces
- **`/` — Customer Cash Desk:** Compare live desk rates (`IDR`, `NGN`, `PHP`), initiate bidirectional swaps with client-side WebCrypto custody, and connect JoyID/CCC (`@ckb-ccc/connector-react`) to inspect CKB Pudge cells.
- **`/agent` — Multi-Desk Operator Terminal:** Switch between **Jakarta Cash Desk** and **Lagos Liquidity Desk**, monitor live channel inbound/outbound gauges, accept/mark fiat payouts, scan Customer QR codes via `html5-qrcode`, and trigger **1-Click Circular Rebalance**.
- **`/demo` — Split-Screen Judge Mode:** Customer & Local Desk panes side-by-side on live testnet nodes, topped by a live Fiber **Route & Channel Map** (`GET /api/network/graph`), **1-Click Scam Probe** (`POST /api/trades/:id/probe-unauthorized-settle` proving raw `fnn` `Hash mismatch`), and **Corridor Economics Comparator**.
- **`/receipts/[id]` — Thermal Cryptographic Receipt:** Displays lock/settle ms telemetry, hop count, Hold Invoice string, CKB Pudge Explorer funding tx links, and an in-browser WebCrypto **`SHA-256(preimage) === paymentHash`** re-verifier.

---

## Verified Proof Artifacts (`fnn v0.10.1` on CKB Pudge Testnet)

All metrics below are directly measured by [`verify_proofs.rs`](crates/kasa-proofs/src/bin/verify_proofs.rs) and exported to [`docs/PROOF_REPORT.json`](docs/PROOF_REPORT.json) / [`docs/PROOF_REPORT.md`](docs/PROOF_REPORT.md):

| Benchmark / Adversarial Suite | Measured Result |
|---|---|
| **Live Hold-Invoice Cycles (`CASH_OUT` & `CASH_IN`)** | **25 / 25 settled** (`IDR`, `NGN`, `PHP`) |
| **HTLC Lock Latency (`parse_invoice` + `send_payment` → `Received`)** | min **40ms** · p50 **53ms** · avg **52.4ms** · p95 **57ms** · max **60ms** |
| **Preimage Settle Latency (`settle_invoice` → `Paid`)** | min **1ms** · p50 **1ms** · avg **1.2ms** · p95 **1ms** · max **4ms** |
| **10-Case Adversarial & Fault-Injection Suite** | **10 / 10 passed** *(wrong preimage, premature preimage, tampered `parse_invoice`, double-settle replay, concurrent release+cancel race, open invoice cancel, raw `fnn` unauthorized settle `Hash mismatch`, demo cap guard, circular `allow_self_payment` rebalance, external settle reconciliation)* |
| **Playwright Live E2E Suite (`tests/e2e/kasa.spec.ts`)** | End-to-end `/agent`, `/demo` (`CASH_OUT` + scam probe + `CASH_IN`), `/receipts/[id]`, and `PROOF_REPORT.json` verified against live nodes |

> **Testnet Asset Note:** Both `RUSD` (8 decimals, UDT whitelist configured in `infra/*/config.yml` and `crates/fiber-client/src/rusd.rs`) and `CKB` are supported. Because StablePP's testnet faucet returned server error `26`, live testnet channels operate `CKB`-primary cleanly while keeping full `RUSD` UDT parity ready (`DECISIONS.md`).

### Live Testnet Node Pubkeys & Explorer Channel Proofs
- `customer-fnn`: `02768330622840889b443583d8c148b9fc7c525d4c7f6b195cb96a08a9f9201e8c`
- `agent-jakarta-fnn`: `036df6164bbb53998a0cf9bc189d24864a13492e5e867b80d68280cd3a3abe5b07`
- `agent-lagos-fnn`: `03a263c8cd65fb29d70e0bb6ef615903f2e56aca84d12344f5428799efef7c64a5`
- Channel `customer <-> jakarta`: [`0x4bc4a1afa96742802e4f176614aae37f81f54068fe5653373bc35f284e7ec960`](https://pudge.explorer.nervos.org/transaction/0x4bc4a1afa96742802e4f176614aae37f81f54068fe5653373bc35f284e7ec960)
- Channel `jakarta <-> lagos`: [`0x08e7f663063d21a3309d7ccf44da4e5be87c022eb28643181347a7073ed717b8`](https://pudge.explorer.nervos.org/transaction/0x08e7f663063d21a3309d7ccf44da4e5be87c022eb28643181347a7073ed717b8)
- Channel `lagos <-> customer`: [`0x05a7aaa36741ad7a0371a3eb50b7943b5de69a2aadd6ac3a2a88a51c1fc5e5dd`](https://pudge.explorer.nervos.org/transaction/0x05a7aaa36741ad7a0371a3eb50b7943b5de69a2aadd6ac3a2a88a51c1fc5e5dd)

---

## Local Clean-Room Setup & Verification

### Prerequisites
- Rust toolchain (`rustc` / `cargo`)
- Node.js 22+ & `pnpm`
- `fnn v0.10.1` binary in `bin/` + funded testnet node keys in `infra/*/ckb/key`

### Build & Run
```bash
# 1. Verify Rust unit tests & strict lints
cargo test --workspace
cargo clippy --workspace -- -D warnings

# 2. Boot 3 fnn v0.10.1 daemons (:8227/:8228, :8237/:8238, :8247/:8248)
# 3. Start Rust Axum backend (:4000)
cargo run -p kasa-api --bin kasa-api

# 4. Build & run Next.js frontend (:3000)
pnpm --filter web typecheck && pnpm --filter web build
pnpm --filter web dev

# 5. Reproduce live 25-cycle benchmark + 10-case adversarial proof suite
cargo run --release -p kasa-proofs --bin verify-proofs

# 6. Run live Playwright E2E suite
pnpm exec playwright test
```

---

## Go-To-Market Brief

- **Wedge Customer:** Cross-border freelancers, remote devs, and diaspora senders in **Indonesia (`BRILink`)**, **Nigeria (`NIP`)**, and the **Philippines (`InstaPay`/`GCash`)** losing 1–4% and suffering P2P bank/exchange freezes.
- **Supply-Side Distribution:** Existing local cash/POS agents (such as Indonesia's 700,000+ BRILink stalls and Nigerian POS liquidity operators) already hold local float and earn ~0.35%–0.40% per turnover without ever entrusting capital to a centralized CEX.
- **Path Beyond Testnet:** Replace mock bank reference strings with regional instant-payment webhook confirmation (`QRIS`/`BI-FAST`, `NIP`, `InstaPay`), add mainnet `RUSD` stablecoin channels so desks avoid native token volatility, and enable public watchtower + MPP capacity scaling across regional agent hubs.
