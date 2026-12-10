# 4. Working-system evidence

Four kinds of evidence: a clean clone passes its gates; one UI session executed the full lifecycle with every
step signed by the party who owns it; the deployed registry answers live reads consistent with the artifacts;
and the measured numbers are small enough for the design to make sense.

Everything here is either a command re-run on 2026-12-09 or a value copied from a named source. Values not
re-verified are labelled as such.

## 1. Clean-clone gates

From a fresh clone of `etvjay/mainspring@a1ba7f4`, on Ubuntu 24.04 with node 24.22.3, pnpm 12.11.2, and
foundry:

```bash
pnpm install --frozen-lockfile
make verify     # exit 0
make audit      # exit 0
```

| Gate | Observed output |
| --- | --- |
| lint | biome + eslint clean |
| typecheck | shared, backend, frontend all pass |
| tests | shared 10/10, console 18/18, backend 33 passed + 4 skipped |
| build | `vite build` succeeds |
| contracts | `forge fmt --check` clean, 38/38 tests |
| slither | `blocking: []`, 3 accepted timestamp Lows |
| semgrep | 0 findings |
| gitleaks | 55 commits scanned, no leaks |
| pnpm audit | no known vulnerabilities |
| licences / pins | 0 offenders / 0 problems |
| coverage | 100.00 / 99.24 / 96.43 / 100 |

Full log: [`data/raw/make-verify.log`](../data/raw/make-verify.log); summary:
[`data/gates.json`](../data/gates.json). The deployed branch `a856f9a` reports a larger suite — 38 contract,
14 shared, 34 console, 46 backend tests, `make verify` green — because it adds the wallet and retention
regressions; those counts are copied from the branch report, not re-run here.

What this proves: a stranger can build and test the tree without the author's machine. What it does not prove:
that the tree is correct. The same clean clone fails the D4 probe
([`data/defect-matrix.json`](../data/defect-matrix.json)).

## 2. Signer-per-step: one continuous UI session

Registry `0xe061688ea455d9b13801f7b52b99407d9514ad62`, Arc testnet. Every row is a click in the console, with
the transaction hash read back from Arc. Source: the console thread report, reproduced in
[`data/signers.json`](../data/signers.json).

| Step | Action | Signed by | Transaction | Key used | Resulting state |
| ---: | --- | --- | --- | --- | --- |
| 1 | draft agreement | — | none (API draft) | — | DRAFT |
| 2 | approve + register | `0x0ac6611F…1399` | `0x3428b61b…c48b0` | client demo key | stage 0 LOCKED |
| 3 | open stage | `0x0163A6Ca…b6D5` | `0xb9e5917d…a8f5` | contractor demo key | stage 0 OPEN |
| 4 | seal + submit evidence | `0x0163A6Ca…b6D5` | evidence `0xf00ea84e…`, expiry `1804066023` | contractor demo key | stage 0 SUBMITTED |
| 5 | evaluate + attest | `0xD1A521f4…15bD` | `0x9de86919…c781` | verifier demo key, browser | stage 0 PAID |
| 6 | withdraw | `0x0163A6Ca…b6D5` | `0x77851f75…2b96` | contractor demo key | escrow released |

One correction from the later adjudication run: row 2's transaction registers a different agreement
(`0x87698177…`, stage 0 LOCKED) than the agreement rows 3–6 act on (`0x7ee1f11a…`, registered by
`0x6c053cf1…`). Each row verifies on its own; the table's continuity between rows 2 and 3 does not. The
adjudication report records this inside P1's evidence rather than smoothing it over.

No row is signed by the service key. This is the closing evidence for the ledger entry that recorded the
opposite gap ("all writes were relayer-signed"). Three negative checks hold the line:

- `POST /sign`, `/open`, `/verify`, `/simulate`, `/decision`, `/withdraw` are deleted, not token-gated;
  `backend/test/api-auth.test.ts` asserts all six return 404.
- An attestation signed with a client key reverts `NotVerifier()`.
- A party API token on `/evaluate` returns `403 role: verifier`.

## 2b. The browser acceptance cycle, after the wallet fix

The first table above was produced with demo keys available. That is exactly how the injected-wallet defect
survived: on every earlier run the local-key branch won before the wallet was asked to send anything. The later
acceptance run built the console with **no** `VITE_DEMO_*` keys and signed through an injected EIP-1193 wallet,
one transaction per step, on agreement `0x6e0f1cc2…`:

| Step | Transaction |
| --- | --- |
| approve USDC | `0x2b1f185cc1b05b0404198c886fbfa7a02ed5deace8297de89b440fea2cb05ba8` |
| registerAgreement | `0x9f8cf1dd367ba87965829a70255cb0c175fdf02f7a82471c1a5566b283d30106` |
| openStage | `0x7885ad681f02a007f27fbfb3a5dcbe87adfe88456a8194cec60e1bcc43217cc5` |
| submitEvidence | `0x305ae11f1f2515cc28281c2a211cee83ccfd509e84c53ccd13e7a8858995f467` |
| attest (EIP-712, `eth_signTypedData_v4`) | `0x16d7a3df576c0da2e08b06a5321950a783e77d6eb2973efa77bcc6b168650fc3` |
| withdraw | `0x1712dca9f9fe2bda74f74820a086341098019dd741061b3ef9cd8ac317f05f06` |

Re-read on chain at 2026-12-09T19:05Z: stage 0 is state `4` (SETTLED), amount `100000`, evidenceHash
`0x1a93b199…83d5`, `evidenceExpiresAt 1800729483` (unix seconds), and the register, attest and withdraw
receipts all report `status true`. The evidence expiry is the direct refutation of the millisecond write:
the same field held `1801390298642` on the earlier demo agreement.

The run's limit is named in its report and kept here: the browser ran against **an API launched from the same
commit**, not the published API.

## 2c. The deployed artefacts

| Artefact | What was verified |
| --- | --- |
| Console `https://etvjay.github.io/mainspring/` | HTML references `assets/index-C5gOuold.js`; the served file hashes to `60bb58d5…e716` (395,384 B), built from `main@f8a2a0b` with the four `VITE_*` values recorded in `docs/DEPLOY.md` |
| Hosted API `https://mainspring.64-177-224-185.sslip.io` | `/health` returns `ok: true`, chain 5042002, registry `0xe061688e…ad62`, subscriber running, 0 subscriber errors, `pendingWritebacks: 0` |
| Receipts index | `/api/receipts` returned `count: 79, written: 79` at the 2026-12-10 read; the final harness run recorded 76/76 |
| Registry | live reads match the shared package (section 3) |

One current defect is visible in this same index and belongs here, not in a footnote: stopped on
`0x7c29844b…` it returns `evidenceHash 0xd45850d8…`, `blobId null`, `endEpoch null`, and
`evidenceExpiresAt 1801390298642` (milliseconds). That row was migrated from the retired sandbox; the evidence
metadata did not come with it. On a fresh agreement from the final run (`0x3d9574…`) the blob
`18gBrMvZ…FXhI` fetched at HTTP 200, 661 bytes, with the matching commitment. The consequence is plain: a
historical agreement renders without its evidence blob, and new ones are correct. This is why P3 fails and P4
blocks in section 5.

## 2d. Reliability, observed

| Behaviour | Evidence |
| --- | --- |
| Arc backfill is bounded and resumable | Replay from the registry deployment block on a fresh `DATA_DIR`: `caughtUp: true` in 23.2 s, 76 events applied, 101 agreements, 0 throttled, 0 errors |
| Agreements are rebuilt from `AgreementRegistered` | A fresh index reaches the same agreement set from chain events; no dependence on prior state |
| Receipt writebacks retry | 76/76 written on the host at the final run; 79/79 at the later read; `/health` exposes `pendingWritebacks` and `writebackRetries` |

## 3. Live on-chain state

Read-only `eth_call`/`eth_getCode` at 2026-12-09 10:44 UTC. Raw output:
[`data/raw/arc-reads.log`](../data/raw/arc-reads.log); structured: [`data/onchain.json`](../data/onchain.json).

| Read | Value | Consistency check |
| --- | --- | --- |
| chain id | 5042002 | matches `ARC_CHAIN.id` |
| bytecode | 5,961 bytes (11,924 hex chars) | deployed, not an EOA |
| `domainSeparator()` | `0xe738…31f5` | equals `chain.json` |
| `ATTESTATION_TYPEHASH()` | `0xbd98049b…e984` | equals `packages/shared` constant |
| `DISPUTE_TAIL()` | 2,592,000 s (30 days) | matches `RETENTION.disputeTailSeconds` |
| `MAX_TERM_EPOCHS()` | 53 | matches the tested cap |
| `usdc()` | `0x3600…0000` | matches the Arc USDC interface |
| sandbox agreement parties | payer `0x0ac6…1399`, payee `0x0163…b6D5`, verifier `0xD1A5…15bD` | matches the signer table |
| stage 0 | state `4` (SETTLED, paid out), amount 50,000 µUSDC, evidence `0xd45850d8…6730` | terminal state |
| `nextSequence` | 3 | two actions consumed after registration |

Earlier seeded agreements (`0x6bb4…6d62` stages 0 and 1, invoice `0x9ba4…1f09` stage 0) were reported at
state 4 with four indexed receipts at head `0xdc5d63f0…e6a7`; those values are copied from the console report
and were not re-queried here (the public RPC rejects the block range needed to re-scan logs).

Contract verification: Sourcify `exact_match` (creation and runtime), explorer `is_verified`, solc 0.8.28,
optimizer 200 runs, EVM Prague, deployment tx `0x4546cda5…efba` at block 76,385,499, 1,345,668 gas.

## 4. Measured numbers

From [`data/measurements.json`](../data/measurements.json). These are the values that changed a design
decision, not headline benchmarks.

| Measurement | Value | Why it matters |
| --- | --- | --- |
| Seal encrypt, 1 MB | 372 ms, +480 B (0.046 %) | Overhead is negligible; encryption cost is acceptable for a one-shot upload |
| Seal decrypt, 1 MB, 3-of-4, cold | 324–570 ms | A verifier can decrypt synchronously during evaluation |
| Seal decrypt, warm (same identity/client) | 46–103 ms | The same cache that makes this fast leaked across principals at 103 ms — fixed by one client per principal |
| Outsider decrypt | rejected in 149 ms | The policy denies before any share is released |
| Sui `BlobRegistered` / `BlobCertified` | 79 ms / 142 ms | Event settlement is viable without polling |
| Arc first log after subscribe | 195 ms, ~500 ms blocks | Sub-second detection on the execution chain |
| `registerAgreement`, two stages | 262,146 gas | The number the 250k cap missed |
| `openStage` / `submitEvidence` | 31,126–31,138 / 84,961–102,049 gas | Per-step cost is fractions of a cent |
| Deploy | 1,345,668 gas = 0.0267 USDC | Deployment dominates lifecycle cost |
| Two-stage lifecycle | 657,719 gas = 0.0132 USDC | The full demo costs less than the deploy |

Walrus liveness check: the evidence blob `EO-y3cNnSzNWg2uhzjcYSE3dRD72L9WZSwDU2mJ6GBU` returned HTTP 200,
774 bytes, 237 distinct byte values, 38.6 % printable — ciphertext, retrievable today. This proves the storage
layer is live; it does not prove the bytes decrypt to a particular agreement, because no session key was used.

## 5. The evaluation harness

The harness was run against successive deployments by the evaluation thread. The final score is **95.6 %**
(31 pass · 1 fail · 1 blocked · 0 needs-human) on `main@f8a2a0b` and the served bundle `index-C5gOuold.js`,
in a 399 s run. The progression — 50.6 → 68.3 → 70.5 → 83.8 → 87.8 → 91.8 → 95.6, with one 81.6 dip caused by a
Walrus writer fault — is in [02](../02-evaluation-system/README.md#the-harness-and-what-the-runs-moved); every
step names the defect it exposed. Verbatim: [`data/eval-report.md`](../data/eval-report.md) and
[`data/eval-progression.json`](../data/eval-progression.json).

The score is not "complete", and the two open criteria are a data defect rather than behaviour: the index does
not carry `blobId` for agreements migrated from the retired sandbox (already visible above), so P3 fails and
P4 blocks on the historical flow while a fresh agreement verifies end to end.

## 6. What this evidence does not establish

- **The UI session is not re-run here.** It was performed by the console thread and reported with hashes; the
  hashes and the resulting live state are consistent, but this document did not click through the UI.
- **No mainnet evidence.** The deployment is Arc testnet (5042002). Mainnet chain 5042 is a stated intention,
  not a fact.
- **The console is hosted on GitHub Pages, not Walrus Sites.** Pages is durable while the account and repo
  exist, but it is a single account-scoped host; Walrus Sites was abandoned because its portal chunking made
  route loading unreliable. The bundle hash, not the URL, is the identity of what was scored.
- **No criterion stands the stack up cold.** R1 proves a clean clone builds and reproduces the served bundle;
  it does not prove the deployment can be recreated. A wrong package id and a stale image tag survived in
  production for an hour with every code check green. The fix is future work, described in
  [02](../02-evaluation-system/README.md#the-gap-that-remains-no-cold-stack-criterion).
- **Gas and latency numbers are recorded measurements**, not re-measured here. They come from the spike and
  console reports; their commands are named in `METHOD.md`.
