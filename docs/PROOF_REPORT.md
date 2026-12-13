# PROOF_REPORT.md — Live 25-Cycle Benchmark & 10-Case Adversarial Suite

- **Generated:** `1797186320007` ms epoch
- **Network:** CKB Pudge Testnet (`fnn v0.10.1` · 3 live nodes)
- **Cycles:** `25/25` settled
- **Adversarial Suite:** `10/10` passed

## Hold Invoice Latency Summary

| Metric | min | p50 | avg | p95 | max |
|---|---|---|---|---|---|
| **HTLC Lock (`parse_invoice` + `send_payment` -> `Received`)** | 40ms | 53ms | 52.4ms | 57ms | 60ms |
| **Preimage Settle (`settle_invoice` -> `Paid`)** | 1ms | 1ms | 1.2ms | 1ms | 4ms |

## Adversarial & Fault-Injection Matrix

| # | Test Case | Result | Time | Observed Evidence |
|---|---|---|---|---|
| 1 | `wrong_preimage_rejected` | PASS | 102ms | HTTP 400 Bad Request code="PREIMAGE_MISMATCH" |
| 2 | `premature_preimage_rejected` | PASS | 2ms | HTTP 400 Bad Request code="PREMATURE_PREIMAGE" |
| 3 | `parse_invoice_tamper_guard` | PASS | 13ms | Rejected mismatched amount, payment_hash, and payee_pubkey before send_payment |
| 4 | `double_settle_replay_idempotency` | PASS | 3ms | Replay HTTP 409 Conflict code="INVALID_TRANSITION", persisted status=SETTLED |
| 5 | `concurrent_release_cancel_race` | PASS | 109ms | release=200 OK, cancel=409 Conflict, final=SETTLED |
| 6 | `open_invoice_cancel` | PASS | 15ms | API=200 OK, fnn invoice status=Cancelled |
| 7 | `received_invoice_unauthorized_settle` | PASS | 89ms | rejected=true fnn_error="preimage mismatch: Hash mismatch" |
| 8 | `over_capacity_cap_guard` | PASS | 0ms | HTTP 400 Bad Request code="TRADE_CAP_EXCEEDED" |
| 9 | `circular_rebalance_self_payment` | PASS | 15ms | HTTP 200 OK paymentHash=0x711b31474eb0e629da09ed8e6c081bbc72d3a515b0039916eabc0ffe64854aca |
| 10 | `external_settle_reconciliation_sync` | PASS | 213ms | Direct fnn settle_invoice synced via GET /api/trades/:id -> SETTLED |

## 25-Cycle Bidirectional Trade Trace

| Cycle | Trade ID | Direction | Corridor | Agent | Lock | Settle |
|---|---|---|---|---|---|---|
| 1 | `8a8938bc-cbb0-48c8-9f02-a5fcf080983c` | `CASH_OUT` | `IDR` | `agent-jakarta` | 59ms | 1ms |
| 2 | `0c82c294-a12f-4bf5-b314-f2d217e3c16b` | `CASH_IN` | `NGN` | `agent-lagos` | 49ms | 1ms |
| 3 | `9678848b-68d7-4dda-9fc4-ecfc7e18814a` | `CASH_OUT` | `NGN` | `agent-lagos` | 55ms | 1ms |
| 4 | `8d47453c-1d04-464e-a563-64392fd73be8` | `CASH_IN` | `PHP` | `agent-jakarta` | 60ms | 1ms |
| 5 | `9498f543-f8af-4d70-bec2-3b770b05f43b` | `CASH_OUT` | `IDR` | `agent-jakarta` | 54ms | 1ms |
| 6 | `2e65c007-9618-4ad1-8808-d74fc1373134` | `CASH_IN` | `NGN` | `agent-lagos` | 56ms | 1ms |
| 7 | `ab0e8c9b-7f5b-4c96-8d1b-e7387bc4b8b8` | `CASH_OUT` | `NGN` | `agent-lagos` | 55ms | 1ms |
| 8 | `c2e31894-1cca-47aa-adf6-ffc9e7cc4b55` | `CASH_IN` | `PHP` | `agent-jakarta` | 40ms | 4ms |
| 9 | `edf760ba-02a8-4f27-88b9-6a63cdf1bc80` | `CASH_OUT` | `IDR` | `agent-jakarta` | 53ms | 1ms |
| 10 | `5341cf80-a4c0-4d72-95ef-4b00efcf26c3` | `CASH_IN` | `NGN` | `agent-lagos` | 53ms | 2ms |
| 11 | `dd2977f5-0cec-4145-a7e0-1860517136e4` | `CASH_OUT` | `NGN` | `agent-lagos` | 43ms | 1ms |
| 12 | `b4870f90-5f79-435b-9ec0-05cb4111345b` | `CASH_IN` | `PHP` | `agent-jakarta` | 52ms | 1ms |
| 13 | `187afb0d-80e7-47e7-b1b3-140b1ad84568` | `CASH_OUT` | `IDR` | `agent-jakarta` | 57ms | 1ms |
| 14 | `da15df07-5332-41af-8339-7d9a8dd41ea2` | `CASH_IN` | `NGN` | `agent-lagos` | 51ms | 1ms |
| 15 | `5ed1672c-0f9c-4349-9523-c742691f6d46` | `CASH_OUT` | `NGN` | `agent-lagos` | 56ms | 1ms |
| 16 | `23969771-819e-407d-8bbd-1282da79b63c` | `CASH_IN` | `PHP` | `agent-jakarta` | 55ms | 1ms |
| 17 | `849c0676-d709-49fe-acf7-979c1dc4dd6d` | `CASH_OUT` | `IDR` | `agent-jakarta` | 45ms | 1ms |
| 18 | `3c4a16dc-faf1-4b6e-8efd-e4b4e271ce8b` | `CASH_IN` | `NGN` | `agent-lagos` | 50ms | 1ms |
| 19 | `0b1529ad-e95c-4995-a6fe-297fd9605f9c` | `CASH_OUT` | `NGN` | `agent-lagos` | 51ms | 1ms |
| 20 | `a4a7cb6b-b702-443e-9582-ebfad3eb4da9` | `CASH_IN` | `PHP` | `agent-jakarta` | 53ms | 1ms |
| 21 | `3d4cb276-72e9-4be9-94b6-2802e408baa3` | `CASH_OUT` | `IDR` | `agent-jakarta` | 57ms | 1ms |
| 22 | `80dc83ef-7094-4c18-b760-6f7ad2124109` | `CASH_IN` | `NGN` | `agent-lagos` | 49ms | 1ms |
| 23 | `7a995d49-1c5f-4026-a4e4-a58a5a61f428` | `CASH_OUT` | `NGN` | `agent-lagos` | 52ms | 1ms |
| 24 | `6a68152b-fca8-4468-8ccf-ef38e482a8a9` | `CASH_IN` | `PHP` | `agent-jakarta` | 54ms | 1ms |
| 25 | `e1e50cd6-23c9-44b9-9c89-911475169825` | `CASH_OUT` | `IDR` | `agent-jakarta` | 50ms | 1ms |
