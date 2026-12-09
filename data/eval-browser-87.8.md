# Eval: browser driver for E1, E2, E5 — jam_01M9DS5ZEG7WCF6ZNKYTNCX3ZB

## Outcome

The harness now settles all three criteria itself, headless, on branch `eval-harness` at **`a1f05ad`**. Two of the
three are fails, and both are real product defects rather than harness limits:

| Criterion | Verdict | The one read that settled it |
| --- | --- | --- |
| **E1** full cycle in a browser | **fail** | The published console never asks the wallet for `eth_sendTransaction`. Clicking "Register 0.20" produced `Transaction failed · 0.20 USDC into AGR-F8CC · r.sendTransaction is not a function`; the wallet saw only `wallet_requestPermissions, eth_requestAccounts, eth_chainId`. |
| **E2** simulated surfaces labelled | **pass** | Mock build (hash recorded per run, e.g. `index-C7d-uxpn.js`, sha256 `50b0f9e6…`); all five sample surfaces render invented amounts under the visible `p[role=status]` notice "Sample data: no protocol connection in this build. Every amount below is invented." |
| **E5** evidence risk visible | **fail** | Stage 0 of `0x7c29844b…` shows `epoch 659 · 0 left` and `0m 00s left`, while `stages()` stores `evidenceExpiresAt = 1801390298642` (= 2027-01-31T10:11:38Z). The displayed expiry is 52.7 days off the chain. |

**Score, recomputed with the harness's own `score()` over the last full run's rows and swapping in these three
verdicts: 87.8%** (was 83.8%). `protocol 100.0% × 40 = 40.00 + security 83.3% × 25 = 20.83 + experience 60.0% × 20 =
12.00 + reproducibility 100.0% × 15 = 15.00 = 87.83 / 100`. Counts: 30 pass · 2 fail · 0 blocked · 1 needs-human (S6).
I did not re-run the full `pnpm eval` here — this machine has no `forge`, `slither`, `semgrep` or `gitleaks`, so the
security and reproducibility groups would have been scored as blocked, not measured. The experience rows are fresh;
the other 28 rows are the b6bf8a9 run's, unchanged.

### What E1 found, and the fix that is ready for you

`frontend/src/lib/chain/registry.ts` builds its signer with wagmi's `getConnectorClient`, which returns a viem **base**
client — reads work, wallet actions do not exist, so the call site's `wallet.sendTransaction(...)` throws. Every demo
that came before this was saved by `VITE_DEMO_*` build-time keys taking the local-key branch first; the published build
correctly holds no keys, so the injected path was never exercised until now.

`eval/findings/console-wallet-injected-provider.patch` is a one-hunk fix (wrap the connector's transport in a real
`createWalletClient`). I verified it by building the console with the deploy environment and driving the same suite:
with that hunk the whole cycle completes — `0x06df4e83…` registered in tx `0x9f8f761b…`, stage opened `0xe4dcf838…`,
evidence committed `0x79cb30ab…`, EIP-712 attestation signed through `eth_signTypedData_v4` and settled by tx
`0x792e58d1…`, `pendingWithdrawals(payee) 100000 → 0`, withdraw `0xb4caafe8…`, `ExecutionReceipt` eventId
`0xefd8f622…`, payee 4.1503 → 4.2471 USDC. Patched bundle was `index-EQGBEUFu.js` (`70112dde…`).

The patch is deliberately **not** in the tree: committing it would break R1, which proves a clean clone reproduces the
served `index-DCKPXs5d.js`. Apply it, rebuild, redeploy, then E1 turns green on the same suite.

### What E5 found

Two clocks are mixed. The stage page derives its countdown from the blob's Walrus storage epoch (`endEpoch 659`)
against the **Sui** epoch number from `/api/walrus/clock` (1308), so 44 storage epochs left renders as `0 left` /
`expired`. Separately, the backend writes `evidenceExpiresAt` in **milliseconds** (`Date.now() + … * 1000`) into a
`uint64` the contract documents as "unix seconds" and validates with `evidenceExpiresAt <= block.timestamp` — so the
on-chain retention bound is 1000× too large and can never fail. The blobId itself is correct: the page shows
`IsrIgmBujR…`, the index holds it, and the index commitment equals `stages()`'s `evidenceHash`.

### What the suite is

`eval/src/browser/` — `wallet.ts` injects an EIP-1193 provider and forwards every request over a Playwright binding to
Node, so the demo keys never enter the page; `eth_sendTransaction` signs with viem and broadcasts to Arc, and
`eth_signTypedData_v4` signs the attestation. `mirror.ts` downloads the published files verbatim, checks the entry
bundle's sha256 against a second download (both `932d1498…`), and serves those bytes beside a `runtime-config.json`
that adds the deployment's party and verifier tokens — the public copy carries only a draft token, which is why the
live console could never call `/evaluate`. `cycle.ts` (E1), `simulated.ts` (E2, builds with `VITE_API_MODE=mock`) and
`evidence.ts` (E5) feed `run-browser.ts`, which `pnpm eval` invokes once and maps into `report.json` in the same shape
as the other criteria. Screenshots go to `eval/artifacts/` (git-ignored); Chromium is pinned by the lockfile and
installed with `pnpm browsers`. `eval/pnpm-workspace.yaml` fixes `pnpm install` on pnpm 12, which no longer reads the
`pnpm` field in `package.json` (it was failing on esbuild's build script before).

## PR

None — pushing to `eval-harness` only, as instructed. Commit **`a1f05ad`** (`eval: drive E1, E2 and E5 from a browser
wallet, a mock build and the chain`), pushed to `origin/eval-harness`.

## Needs

1. Decide whether to ship `eval/findings/console-wallet-injected-provider.patch` and redeploy the console. I cannot do
   either within this brief (no deploy, and a product edit would break R1's reproduction check on the branch).
2. A ruling on E5's expected behaviour: should the stage page use the registry's `evidenceExpiresAt` (then the backend's
   millisecond write must be fixed first), or is the storage-epoch countdown intended and the Sui clock the bug?
3. If you want the headline 87.8% confirmed end-to-end, run `pnpm eval` on a machine with forge/slither/semgrep/gitleaks.

## Cost

0.62 USDC of testnet funds consumed from the payer (1.35748 → 0.73747), all of it escrow plus gas across development
iterations; 0.2 USDC of it was released back to the contractor by the two verified cycles. The final published-bundle
E1 run spends nothing: it fails before any transaction is signed. No mainnet signing, chain 5042 untouched.

## Lesson

A green demo can hide a broken integration when a build-time key takes a shortcut around it. The `VITE_DEMO_*` keys
made the local-key branch win on every run that was ever reported, so "blocked, needs a browser wallet" was never the
real reason verify could not finish — the injected path had never been executed. Any capability the product claims for
a wallet should be exercised in a build that holds no keys, which is exactly what the published bundle is.

---

# Measurement run — published site × hosted API (2026-12-09 19:05Z)

No code changed, nothing deployed. Suite: `EVAL_API=https://mainspring.64-177-224-185.sslip.io pnpm exec tsx src/browser/run-browser.ts --only e1,e5`.

**What was scored.** Served HTML names `assets/index-BAPbb2Fb.js`; the file downloaded from
`https://etvjay.github.io/mainspring/` hashes to `08aa3322ed0978db6dd59ec33d14f251dd7b2301aa2beef90c37fe211f8ea089`
and a second independent download matches it byte for byte. `runtime-config.json` points `apiBase` at
`https://mainspring.64-177-224-185.sslip.io` and still carries only `publicToken`, `demoToken`, `demoAgreementId`
(no party/verifier token), so the mirror again supplied those two from the handoff — they are the same tokens the
instance accepts (`publicToken`/`demoToken` compare equal to the handoff).

**Book counts.** `GET /api/agreements` → `{"agreements": []}` before the run and `[]` after it. The difference is zero
because no draft could be created (below). The new instance has never indexed an agreement: the demo agreement
`0x7c29844b…` returns `{"error":"agreement not found"}` although the chain still holds it.

**API health.** Start: `ok: true`, subscriber running, `suiPolls 81`, `arcPolls 27`, `errors 0`, `receipts 0`,
`lastArcBlock 76469483`. End (≈21 min later): `ok: true`, `suiPolls 352`, `arcPolls 117`, `errors 0`, `receipts 0`,
`lastArcBlock 76470323`. The service is up and polling; it simply has no history.

### E1 — blocked (a judge hits a dead end, but the console is not the cause)

The console drafted correctly and the API refused it:

```
POST /api/agreements/draft -> HTTP 500
{ "error": "Transaction resolution failed: FunctionNotFound in command 0" }
```

The browser asked the wallet for nothing (`wallet_requestPermissions, eth_requestAccounts, eth_chainId`) because it
never got past the draft. Reproduced three more times against the same host with the published `publicToken`, and
A/B'd against the old sandbox instance in the same minute:

| host | POST /api/agreements/draft |
| --- | --- |
| old sandbox `4000-cs6x2fgx…capysandbox.net` | **200**, returns `agreementId 0x7c9263b9…` |
| new host `mainspring.64-177-224-185.sslip.io` | **500**, `FunctionNotFound in command 0` |

Same code, same registry, same token — so the new instance's Seal policy creation is misconfigured (the Move call
target for its `SEAL_PACKAGE_ID` does not exist on the Sui network it talks to; the repo default is
`0x9b5adb9c0d9ec20944014ebdf07eb7915a1471122c7a2c5b41574c2ce54e2af0`). Nothing can be drafted on this host, so the
cycle cannot begin. Recorded as **blocked**, not `fail`: the criterion was not observed to break, it could not be
observed at all because the deployment's own service errors. If you would rather score "a judge pressing Create draft
gets an error" as a dead end, it is a `fail` — the harness JSON reports the cycle as `ok: false` either way.

### E5 — blocked (the instance has no agreement to render)

Chain side, read directly: `stages(0x7c29844b…, 0)` → `state 4` (SETTLED), `evidenceHash 0xd45850d8…6730`,
`evidenceExpiresAt 1801390298642` (= 2027-01-31T10:11:38Z). Console side: `GET /api/agreements/0x7c29844b…` →
`{"error":"agreement not found"}`, so the stage page has no blobId, no epoch and no countdown to audit —
`blobIdVisible false`, `epochLine ""`, `countdown ""`. The evidence card cannot be judged until the instance indexes
an agreement, and no new agreement can be created (E1). The complaint is unchanged from the previous run and would
reappear as soon as the index has data: the stage derives its countdown from Walrus storage epochs against the Sui
epoch clock, and the stored `evidenceExpiresAt` is written in milliseconds where the contract documents seconds.

### Not changed

No code edits, no deploy, no `main`. Branch `eval-harness` remains at `a1f05ad`.
