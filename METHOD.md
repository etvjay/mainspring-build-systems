# Method

Every claim in this repository was produced by one of four methods. This file names them, the artefact that
supports each, and the limit of each.

## Methods

| Method | What it means here | Used for |
| --- | --- | --- |
| **Re-run** | A command executed on 2026-12-09 against a clean clone at `a1ba7f4` on one machine; output kept verbatim | Build gates, audit gates, on-chain reads, Walrus read, defect matrix |
| **Copy with a source** | A value transcribed from a named file with its section; not recomputed | Gas, latency, retention limits, signer table, historical defect symptoms |
| **Mutation** | A defect reintroduced in a scratch copy of the tree, then the probe re-run; a probe counts only if it fails on the mutant | The six-defect effectiveness matrix |
| **Document analysis** | A structured reading of the ledger, rubric, and CI configuration | Section 1, the rubric inventory, gate design |

## Claim → evidence → limit

| Claim | Produced by | Artefact | Limit |
| --- | --- | --- | --- |
| The tree builds, tests, and passes its audit from a clean clone | Re-run | `data/raw/make-verify.log`, `data/gates.json` | One OS and toolchain; a different solc or node could differ |
| Six of six defects are detected by the replay suite under mutation | Mutation | `data/defect-matrix.json` | Probes were written knowing the defects; measures guard testability, not discovery |
| One guard (D4) is absent from the shipped tree | Re-run (probe fails on baseline) + source read | `data/defect-matrix.json`, `frontend/src/lib/chain/registry.ts:69` | The probe evaluates the shipped expression; it does not exercise the browser bundle |
| The registry is deployed and its constants match the shared package | Re-run (`eth_call`) | `data/raw/arc-reads.log`, `data/onchain.json` | Read-only; does not prove every stored agreement is correct |
| Every UI step was signed by its owning party | Copy with source | `data/signers.json`, console report | The session was not re-run here; hashes and live state are consistent |
| A ciphertext blob is retrievable today | Re-run (HTTP GET) | `data/onchain.json#walrus_read` | Proves liveness, not that the bytes decrypt to a specific agreement |
| The 33 criteria have weights 40/25/20/15 and 24 are automatable | Copy with source | `data/criteria.json` | The weights are a builder judgement, not an external standard |
| The harness score moved from 50.6 % to 95.6 % | Eight measurements by the evaluation thread; copied with their reports | `data/eval-report.md`, `data/eval-browser-87.8.md`, `data/eval-progression.json` | 68.3, 81.6 and 91.8 survive only in summaries; the reports that produced them were overwritten |
| The migration data defect is real | Re-run (`curl /api/agreements/0x7c29…`) plus the final harness report | `data/deployment.json#migrated_row_defect` | One agreement inspected; the harness reports the same shape across 62 evidenced stages |
| Fresh evidence verifies | Re-run (aggregator GET) plus the harness browser cycle | `data/deployment.json#fresh_evidence` | 661 bytes retrieved; decryption was performed by the harness, not here |
| The deployed console and API are the artifacts described | Re-run (`curl`, sha256, `/health`) | `data/deployment.json` | Health and asset identity only; the hosted index was empty at the read |
| The post-fix browser cycle landed | Re-run (`cast call`, `cast receipt`) | `data/onchain.json#acceptance_cycle` | Read-only chain check; the acceptance run itself used a locally launched API |

## Mutation procedure

1. Take a checkout of `etvjay/mainspring` at `a1ba7f4`.
2. Run the six probes; record baseline status.
3. For each defect, copy the tree to a temporary directory (excluding `.git` and `node_modules`), apply one
   string replacement that restores the defect, and run the suite.
4. A probe is effective if it fails on the mutant. D4 is inverted because the defect is live: the replacement
   is the repair, and effectiveness means failing on the shipped tree and passing on the repaired copy.
5. Write the four statuses per defect, the tree path, and the timestamp to `data/defect-matrix.json`.

The runner refuses to proceed if a patch target is not found, so a silent refactor cannot turn a mutant into a
no-op. It does not verify that the patch is semantically the original defect; that is done by reading the diff
of the reported fix (commits `3f5e1bd`, `b49dda2`/`2c6992d`, `35ca602`, `a1ba7f4`) and reproducing its inverse.

## Threats to validity

- **Selection.** The six defects are a convenience sample: the ones a live run surfaced in one day. They are
  not a random sample of defect classes.
- **Researcher bias.** The same crew built the system and wrote the probes. The rubric weights, the choice of
  which decisions to log, and this document all reflect builder judgement. Independent reproduction is the
  missing check.
- **Single environment.** Gate results come from one Linux machine; latency and gas come from one testnet
  window. Neither is a distribution.
- **Time.** Testnet parameters, dependency advisories, and the deployed contract can change. The defect matrix
  records `a1ba7f4` (D4 live) and `10297c9` (all six pass); on-chain reads are timestamped.
- **Deployment drift.** The served bundle plus its four `VITE_*` build values is the only reliable identifier of
  the scored console. No check stands the stack up cold, so a green code tree does not prove the service can be
  recreated; that is named as future work, not claimed.
- **Environment state.** The harness's blocked criteria (E1, P13) depend on a hosted API and a Sui wallet
  balance at run time. They are observations of that deployment, not necessarily of the code.

## Reproduce

```bash
git clone https://github.com/etvjay/mainspring && cd mainspring && git checkout a1ba7f4
pnpm install --frozen-lockfile && make verify && make audit

cd ../mainspring-build-systems/02-evaluation-system/defects
pnpm install
MAINSPRING_DIR=../../../mainspring pnpm test
pnpm matrix
```
