# Eval automation — Mainspring, scored against the 33 criteria

## Outcome

**Overall 83.8%** (29 pass · 0 fail · 1 blocked · 3 needs-human). Automatic-only score: **93.3%**.

| Group | Weight | Pass | Fail | Blocked | Needs human | Score | Weighted |
| --- | --- | --- | --- | --- | --- | --- | --- |
| protocol | 40 | 18 | 0 | 0 | 0 | 100.0% | 40.00 |
| security | 25 | 5 | 0 | 0 | 1 | 83.3% | 20.83 |
| experience | 20 | 2 | 0 | 1 | 2 | 40.0% | 8.00 |
| reproducibility | 15 | 4 | 0 | 0 | 0 | 100.0% | 15.00 |
| **Overall** | 100 | 29 | 0 | 1 | 3 | **83.8%** | **83.83** |

Arithmetic as the harness emits it: `protocol 100.0% × 40 = 40.00 + security 83.3% × 25 = 20.83 + experience 40.0% × 20 = 8.00 + reproducibility 100.0% × 15 = 15.00 = 83.83 / 100`.

Six protocol criteria moved from needs-human to pass on their own transactions, through `eval/adjudications.json` — a file that can only move a `needs-human` or `blocked` verdict, must carry the reads that settled it, and can never overrule a `fail`. Every line below is re-checkable at the hash named.

**What is being scored.** `main` at `10297c9` (merged into the harness branch at `30c1b31`, harness at `b6bf8a9`) against the published site serving bundle **`index-DCKPXs5d.js`**, read from the served HTML at 2026-12-09T15:29:07Z. Payer `0x0ac6611F…` held **1.35748123776588868 USDC** at 15:29:38Z. Run: 182 s.

## The six protocol criteria, each in one chain fact

The session under test is agreement **`0x7ee1f11a5248fdfc709a03fccea717439c8e3115f622753de26673541deaa763`** ("Halcyon — bridge adapter audit"), three keys, every row signed by a party.

- **P1 two parties create and authorize — PASS.** `agreements(0x7ee1f11a…)` returns payer `0x0ac6611F…`, payee `0x0163A6Ca…`, verifier `0xD1A521f4…`, `active: true`; the registration, the open/submit steps and the attestation are signed by exactly those keys, each `status 0x1`.
- **P5 client funds escrow — PASS.** Inside register tx `0x6c053cf1…`, USDC Transfer from the client to the registry for **100 000 units (0.1 USDC)** = the sum of the two 50 000 stage amounts.
- **P6 contractor submits evidence — PASS.** submitEvidence tx `0x1249a3b4…` from the payee carries `evidenceHash 0xf00ea84e…` and `expiry 1804066023`; the blob behind it fetches from the aggregator at **HTTP 200, 680 bytes**, equal to the record's `ciphertextBytes`; expiry sits 86 400 s above the on-chain floor (`agreementEnd 1801387623 + DISPUTE_TAIL 2592000`).
- **P8 authorized verification — PASS.** attest tx `0x9de86919…` signed by the verifier `0xD1A521f4…` (distinct from payer and payee), action `1` approve, sequence 2; the contract reverts any signature that does not recover to the agreement's verifier (`ReactiveEventRegistry.sol:265`), and the runner's live negative test saw a wrong-signer attestation revert.
- **P11 correct payment — PASS.** withdraw tx `0x77851f75…` moved **USDC 50 000** from the registry to the payee, exactly `stages(0x7ee1f11a…,0).amount`; `pendingWithdrawals(payee)` reads 0 afterwards.
- **P15 full cycle repeats — PASS.** agreement `0x864fa2a3…` (created 12:03Z, after the measured cycle) and the published demo `0x7c29844b…` both read `stages(…,0).state = 4 (PAID)` with the same three roles; the API lists 24 agreements in status COMPLETE with stages SETTLED.

**One correction to the session table.** The register tx given as row 2, `0x3428b61b…c48b0`, registers a *different* agreement (`0x87698177…`) whose stage 0 still reads LOCKED (1). Rows 3–6 act on `0x7ee1f11a…`, registered by `0x6c053cf1…`. Each row verifies on its own; the table's continuity between rows 2 and 3 does not. That is recorded inside P1's evidence rather than smoothed over.

## R1 now proves the artefact, not just the tree

The clean clone builds and passes `make verify`, and then rebuilds the console with the deploy environment (`VITE_BASE=/mainspring/`, `VITE_API_MODE=http`, `VITE_ARC_REGISTRY_ADDRESS=0xe061688e…ad62`, `VITE_SIMULATE_TX=false`) and compares hashes: **the rebuilt asset `index-DCKPXs5d.js` equals the served bundle**. The earlier caveat — that R1 only proved the tree built — is closed, and the comparison is now part of the run rather than a claim in a report.

## The one blocked criterion

**E1 — full cycle at demo scale, in the browser — BLOCKED at verify.** Book passes (draft navigates to `/app/agreements/0x…`; the 6500/9000 template is refused by policy at the 5 USDC cap, 0.5/0.5 returns 200), the stage page and its evidence route render and are reachable, and verify is reached with its signing control — but signing needs a browser wallet the harness does not hold. By design, not a defect.

## What is left for a person, and what they would do

- **S6 — the privacy claim is honest about public EVM data.** Read the privacy copy on the site and compare it to what actually reaches Arc: amounts and evidence commitments are public, the evidence body is Sealed. Judge whether the wording overstates.
- **E2 — every simulated surface is labelled.** Open the console with no wallet attached and confirm each surface that shows sample or simulated values says so, rather than presenting them as live.
- **E5 — evidence risk is visible (blobId, expiry, countdown).** Open a stage with evidence and confirm the blobId, the expiry date and a countdown are all on screen, and that they match `stages()` on chain.

## The rest of the run, unchanged and green

P13 passes (`receipt-written` for eventId `0xefe3d57b…` on SSE after 11.7 s, blob `RJD-ZwVk…` fetched 200 with matching content); P14 passes under ADR 0009 (LOCKED → payee `openStage` → OPEN); P16 rejects replayed, out-of-order, expired, tampered and wrong-signer attestations live; Seal returns a ciphertext and refuses an outsider identity; S1–S5 clean (`gitleaks`, `forge` lint baseline, `slither` with documented Low/Informational findings, `semgrep`, `pnpm audit`, licence gate); R2–R4 green; E3 axe 9 routes, 0 critical, 0 serious; E4 no overflow across 18 route/viewport pairs.

## Notes for whoever repeats this

- Re-run: `cd eval && pnpm install && pnpm eval`, with `EVAL_KEYS` and the drive handoffs. `EVAL_ADJUDICATIONS` overrides the adjudication file; without one, needs-human criteria stay needs-human.
- Offline copy of the harness: `handoffs/eval-harness.bundle` (789 KB, branch `eval-harness` at `b6bf8a9`).
- A host outage is not a product failure: `/health` 503/502 means the preview proxy lost the sandbox; criteria touched in that window are void and must be re-run.
