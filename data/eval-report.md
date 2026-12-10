# Eval automation — Mainspring, scored against the 33 criteria

## Outcome

**95.6%** (31 pass · 1 fail · 1 blocked · 0 needs-human) on `main@f8a2a0b`, served bundle `index-C5gOuold.js`, hosted API `https://mainspring.64-177-224-185.sslip.io`.

| Group | Weight | Pass | Fail | Blocked | Score | Weighted |
| --- | --- | --- | --- | --- | --- | --- |
| protocol | 40 | 16 | 1 | 1 | 88.9% | 35.56 |
| security | 25 | 6 | 0 | 0 | 100.0% | 25.00 |
| experience | 20 | 5 | 0 | 0 | 100.0% | 20.00 |
| reproducibility | 15 | 4 | 0 | 0 | 100.0% | 15.00 |
| **Overall** | 100 | 31 | 1 | 1 | **95.6%** | **95.56** |

Arithmetic: `protocol 88.9% × 40 = 35.56 + security 100.0% × 25 = 25.00 + experience 100.0% × 20 = 20.00 + reproducibility 100.0% × 15 = 15.00 = 95.56 / 100`.

Run: 399 s, `eval/report.json` written 2026-12-09T22:33:30Z. Bundle read from the served HTML and hashed twice: **`index-C5gOuold.js`, sha256 `60bb58d521e16501345f9a1390a51d022960f42697cd6e638cd9f3cbf9d3e716`**, identical across two downloads. Payer `0x0ac6611F…` held 0.3685 USDC before the browser cycle and 0.1619 after; payee went 2.7251 → 2.8212 USDC, so the settlement moved real value on Arc.

## The two open criteria, and what they actually are

**P3 — ciphertext retrievable from Walrus — FAIL, and P4 — unauthorized party cannot decrypt — BLOCKED.** Both hang on one fact: the API's evidence index reports no blob for the agreement the headless flow uses. The flow asked for `blobId`, got `""`, and the aggregator URL degenerated to `/v1/blobs/` (0 bytes). P4 then has nothing to point Seal at.

It is not the writer and it is not Seal. The same run's browser cycle sealed, uploaded and settled a *fresh* agreement `0x3d9574…` whose evidence the index does report — blob `18gBrMvZfZXTiybLQXluUtD_fncOe6jTL6hQqynFXhI`, endEpoch 650, commitment matching `stages()` — and the verifier decrypted that payload and settled the stage. What is missing is historical: of 62 evidenced stages in the index on this host, the migrated ones carry `blobId: null` and `endEpoch: null`, because the evidence metadata lived on the retired sandbox and was not carried across. The headless flow reads its blob from that same index, so it inherits the hole.

So the honest reading is: **the Walrus path works for new evidence and is unverifiable for pre-migration evidence.** P3 would pass on a fresh agreement; it currently cannot, because the flow's sandbox agreement predates the host move.

**One data defect worth fixing anyway:** several rows serve `evidenceExpiresAt` in milliseconds (`1801390298642`) where the chain holds seconds (`1801390298`). Fresh rows are correct; the migrated ones are 1000× too large.

## Everything else, measured in this run

- **E1 passes end to end in one browser session, 9/9 steps**, draft → register → open → seal → submit → attest → withdraw, stage reaching SETTLED, with the wallet injected by the harness and the keys never leaving Node.
- **E5 passes** on the fresh agreement: blob id visible on the stage page, commitment matching the chain, countdown "44d 23h 55m left" following the registry floor.
- **P13 passes**: `receipt-written` reaches the SSE stream and the named blob fetches from the aggregator with content referencing the eventId. 76/76 receipts on the host carry writebacks.
- **P1, P5, P6, P8, P11, P15 pass** on their transactions (in `eval/adjudications.json`): escrow 100 000 units funded in the register tx, evidence committed with an expiry above the dispute floor, verifier-only attestation, withdrawal of exactly the stage amount, two further agreements at the same terminal state.
- **S6 passes** on the served copy: the previous bundle's "the blob id and its commitment go on chain" is gone, replaced by text that says Arc carries the commitment and the expiry and the indexer records the blob id. Verified in the served asset, not the source.
- **P14** under ADR 0009; **P16** rejects replayed, out-of-order, expired, tampered and wrong-signer attestations; **S1–S6** clean; **R1** clean clone builds and `make verify` passes with the rebuilt asset matching the served bundle; **R2–R4** green, including the replay script now importing `REGISTRY_ADDRESS` instead of hardcoding it; **E3** axe 0 critical / 0 serious; **E4** no overflow at 390 or 1440 px.

## What remains unmeasured or environment-dependent

1. **P3/P4 rest on a stale index row**, not on a product defect; re-pointing the flow at a freshly created agreement would measure them for real.
2. **Needs-human: none left.** Every criterion is either measured by the runner or settled by adjudication with a hash or a quoted served string behind it. That is a stronger claim than the earlier reports could make, and it rests on the browser suite added in `915b338` plus the six transaction-level adjudications.
3. **The VPS is the only host.** The retired sandbox answers 503 and must not be scored; `EVAL_API` must point at the VPS or the run measures nothing.

## Notes for whoever repeats this

- `cd eval && EVAL_API=https://mainspring.64-177-224-185.sslip.io pnpm eval` (~7 min with the browser suite).
- Verify the writer before scoring: `/api/receipts` should show `count == written` with no pending writebacks, and `/health` `subscriber.errors: 0`. A `balance::split` abort means the writer's coin cannot cover the write and P3/P4/E1/E5 will all fail downstream of it.
- A bundle hash is only meaningful with its build env; `docs/DEPLOY.md` now records the four `VITE_*` values beside the hash.
