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
[`data/gates.json`](../data/gates.json).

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

No row is signed by the service key. This is the closing evidence for the ledger entry that recorded the
opposite gap ("all writes were relayer-signed"). Three negative checks hold the line:

- `POST /sign`, `/open`, `/verify`, `/simulate`, `/decision`, `/withdraw` are deleted, not token-gated;
  `backend/test/api-auth.test.ts` asserts all six return 404.
- An attestation signed with a client key reverts `NotVerifier()`.
- A party API token on `/evaluate` returns `403 role: verifier`.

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

The rubric's automated half was run against this deployment by the evaluation thread: **50.6 % overall,
65.8 % on automatic criteria, 17 pass / 5 fail / 2 blocked / 9 need human**, in 185 s. It exercised the live
flow, the browser, a clean-clone build, and the security gates. Verbatim:
[`data/eval-report.md`](../data/eval-report.md). That is the strongest single piece of evidence in this
repository *against* the build: the protocol core passes, the judge-facing surface does not.

## 6. What this evidence does not establish

- **The UI session is not re-run here.** It was performed by the console thread and reported with hashes; the
  hashes and the resulting live state are consistent, but this document did not click through the UI.
- **No mainnet evidence.** The deployment is Arc testnet (5042002). Mainnet chain 5042 is a stated intention,
  not a fact.
- **The Walrus site is not durable evidence.** It is published on testnet with 53 epochs; the site object
  exists, the public proxy URL from the run was a sandbox address and should not be relied on.
- **The evaluation score is one run against one deployment.** It is 50.6 % overall, measured on 2026-12-09
  ([02](../02-evaluation-system/README.md#the-harness-run)); the merged tree has no re-scored run, and two of
  its failures (R3, R4) plus one blocker (E1) were addressed after the run.
- **Gas and latency numbers are recorded measurements**, not re-measured here. They come from the spike and
  console reports; their commands are named in `METHOD.md`.
