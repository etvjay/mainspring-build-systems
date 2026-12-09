# Eval automation — Mainspring, scored against the 33 criteria

## Outcome

**Overall 50.6%** (17 pass · 5 fail · 2 blocked · 9 needs-human). Automatic-only score, excluding the nine criteria only a person can judge: **65.8%**.

| Group | Weight | Pass | Fail | Blocked | Needs human | Score | Weighted |
| --- | --- | --- | --- | --- | --- | --- | --- |
| protocol | 40 | 10 | 1 | 1 | 6 | 55.6% | 22.22 |
| security | 25 | 5 | 0 | 0 | 1 | 83.3% | 20.83 |
| experience | 20 | 0 | 2 | 1 | 2 | 0.0% | 0.00 |
| reproducibility | 15 | 2 | 2 | 0 | 0 | 50.0% | 7.50 |
| **Overall** | 100 | 17 | 5 | 2 | 9 | **50.6%** | **50.56** |

The harness is `eval/` in the repo (branch `eval-harness`): a TypeScript/pnpm runner that executes every `auto` criterion against the live deployment — Arc 5042002, registry `0xe061688ea455d9b13801f7b52b99407d9514ad62`, the hosted API, the GitHub Pages console, Walrus, Seal, Docker — records `pass | fail | blocked` with the command and the output that decided it, and emits `eval/report.json` + `eval/report.md`. Full run: **185 s wall clock** (live flow 81 s, browser 67 s, clean-clone build 32 s, security gates 19 s). Every verdict in this report comes from this run; nothing is carried over from `mainspring-build.md` or the spike.

**What was observed working, on chain, this run** — this is the evidence the gate can lean on:
- A two-stage agreement `0x5356648f…c15a` registered by the payer, escrow +20 000 (6 dp USDC) in one tx; stage 0 approved and withdrawn by the payee, stage 1 rejected; both ExecutionReceipts decoded with matching `eventId`s.
- 5/5 invalid attestations rejected live (replayed eventId, out-of-order sequence, expired deadline, tampered evidence hash, wrong signer); the repo's named-reason forge tests (`testRejects*`) pass.
- Seal: threshold-3-of-4 encryption of a fresh document; an outsider Sui identity was refused with "User does not have access to one or more of the requested keys"; the sandbox ciphertext fetched from the Walrus aggregator (774 B, stable across reads) decrypted and settled a stage.
- `ATTESTATION_TYPEHASH` and the EIP-712 domain separator read from the contract equal the source constants and the handoff.
- `gitleaks` clean over the full history, `slither` (baseline) and `semgrep` clean, `pnpm audit --audit-level high` clean, licence gate clean, clean-clone `make verify` green.

## Failures (every one, with its evidence)

**P14 — next stage OPEN after settlement — FAIL.** After stage 0 settled (SETTLED, 4), stage 1 read back **LOCKED (1)**; it reached OPEN only when the payee called `openStage`. The criterion as written expects the registry to advance the agreement itself. The design is explicit-payee-open (ADR 0007 does not list it as a divergence), so this is a criterion/design mismatch rather than a bug — but it is not met as written, and it means an agreement can sit idle at a settled stage until the payee acts.

**E3 — accessibility — FAIL.** axe over the 8 routes: **1 critical** — `aria-valid-attr-value` on the dashboard — plus 1 serious (`aria-progressbar-name` on the agreement page). Everything else is clean.

**E4 — usable at 390 px and 1440 px — FAIL.** No overflow at 1440 px on any route. At 390 px: **agreement +6 px**, **chain state +186 px** horizontal overflow. The chain-state table is the real problem; 186 px is a broken mobile layout, not a rounding artifact.

**R3 — migrations from an empty database — FAIL.** `make db-up` works, but `make migrate` runs `pnpm --filter @milestone/backend migrate`; the package was renamed `@mainspring/backend`, so pnpm prints **"No projects matched the filters in /workspace/mainspring"** and exits 0. The four tables exist only because `docker-entrypoint-initdb.d` applies `001_init.sql` on first boot — the migration path itself has been broken since the rename, and it fails silently because the wrapper target eats the exit code.

**R4 — one source of truth for deployment params — FAIL.** The registry address is hardcoded in three places outside `packages/shared/src/chain.ts`:
`backend/scripts/eip712-example.ts:15`, `backend/test/deployed.test.ts:20`, `backend/test/eip712.test.ts:19`. Two are tests deliberately pinning the deployed address; that is defensible, but a redeploy still means four edits and the criterion asks for one source.

## Blocked (could not be observed — counted as not passed)

**E1 — three judge-facing flows — BLOCKED, and this is the finding that matters most for funding.** Driving the live console in Chromium:
- **book**: "Load example", fill the contractor/verifier addresses, press "Create draft" → the console itself says *"This build has no party token, so it cannot send writes. Add partyToken to public/runtime-config.json."* The published `runtime-config.json` ships only `demoToken` + `demoAgreementId`, so **no judge can create an agreement from the public site**.
- **stage**: the only public agreement is the sandbox, now SETTLED from the harness run; its stage page offers no evidence entry point.
- **verify**: the surface appears but needs a browser wallet to sign; the harness cannot provide one.

Related, observed directly against the API rather than the console: `POST /api/agreements/draft` returns **500** — *"Unable to perform gas selection due to insufficient SUI balance … to satisfy required budget 80000000"*. The service's Sui writer wallet is empty, so the hosted demo cannot create a Seal policy object even with a party token.

**P13 — receipt written back to Walrus — BLOCKED.** The API indexed 19 receipts during the run, but holding the SSE stream open across both attestations produced **no `receipt-written` event within 60 s**, and no endpoint exposes writeback state. Most likely the same empty Sui wallet: the writeback path is the only other Sui-paying call in the service. It cannot be called a pass.

## Needs human (9)

P1, P5, P6, P8, P11, P15, S6, E2, E5 — each is in `eval/report.md` as a two-minute question with the screen to look at and what YES looks like. Six of the nine already carry the runner's observation (e.g. escrow delta, pending credit vs stage amount, second stage terminal state), so the confirmation is a glance, not an investigation.

## The three things to fix first

1. **Experience is 0 of 20 points and both failures are mechanical.** Fix the dashboard's `aria-valid-attr-value` (one node) and stop the chain-state table from overflowing 186 px at 390 px. That is worth 8 points directly and the whole group is the cheapest 20 on the board.
2. **Ship a party token in the console's runtime config and fund the service's Sui wallet.** Without the token nobody can book from the public site; without SUI the draft endpoint 500s and the Walrus receipt writeback never happens. Together they unblock E1 (4 pts), P13 (3.3 pts) and the judge's first 90 seconds.
3. **Fix `infra/Makefile`'s migrate filter** (`@milestone/backend` → `@mainspring/backend`) and make it fail when pnpm matches nothing. One line, 3.75 points, and it is the difference between "a stranger can run it" being true and being pleasant fiction.

## PR

Branch `eval-harness` in github.com/etvjay/mainspring, one commit `c4dda95`, **not pushed**. Bundle: `handoffs/eval-harness.bundle` (671 KB).

## Needs

1. Push the bundle to the repository so the harness ships with the code: `git clone handoffs/eval-harness.bundle mainspring && git push origin eval-harness`.
2. A decision on P14: either accept the explicit payee open as the protocol's semantics and change the criterion, or make the registry open the next stage on settlement.
3. A second sandbox agreement (stage OPEN, worth ~0.05 USDC) before the next full run — the current one is settled, so the product-path checks fall back to read-only evidence.

## Cost

- Wall clock: one thread; the harness itself runs in **185 s** end to end (and under an hour even with a cold pnpm store and no browser cache).
- Arc testnet: 0.02 USDC escrow per run plus gas across five runs (~0.12 USDC total), from the disposable demo actors.
- No production code was modified. The only repo addition is `eval/`.

## Lesson

A green gate is not the same as a usable product. Every hard criterion passed — attestation validation, negative suite, security gates, clean-clone build — while the first thing a judge clicks (Create draft) is dead for want of a token, and the mobile layout breaks by 186 px. The harness put those two next to the pass list, which is exactly why the score is 50.6% and not 90%.
