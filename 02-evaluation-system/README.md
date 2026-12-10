# 2. The evaluation system

Two layers. A **rubric** of 33 weighted criteria answers "does this build do what it claims". A **replay suite**
answers a harder question: "would the rubric notice if it stopped". The first layer is a scorecard; the second
is a mutation control on the scorecard's blind spots.

Sources: [`data/criteria.json`](../data/criteria.json) (33 criteria, four groups); the suite in
[`defects/`](defects/README.md); [`data/defect-matrix.json`](../data/defect-matrix.json).

## The rubric

| Group | Weight | Question | Criteria | Automated |
| --- | ---: | --- | ---: | ---: |
| Protocol | 40 | Does it do what the spec says, provably? | 18 | 12 |
| Security | 25 | Can it be attacked or leaked? | 6 | 5 |
| Experience | 20 | Can a judge understand it in 90 seconds? | 5 | 3 |
| Reproducibility | 15 | Can a stranger run it? | 4 | 4 |
| **Total** | **100** | | **33** | **24** |

A criterion is binary: pass or fail. The intended score is the weighted mean of group pass rates,
`Σ (weight × passed / total_in_group) / 100`. Weights are not a claim of objectivity; they encode a judgement
that a working protocol (40) matters more than a runnable repo (15).

The 24 automated criteria map to concrete checks: Seal encrypt/decrypt and the outsider rejection (P2–P4),
Walrus round-trip (P3), event detection under 5 s (P7), EIP-712 digest equality (P9), tampered-attestation
rejection (P10, P16), receipt and writeback (P12–P14), no keeper (P17), three policy shapes (P18), the five
security checks (S1–S5), three experience checks (E1, E3, E4), and all four reproducibility checks (R1–R4).
The 9 manual criteria are the ones that need a judgement or a live party: two-party authorisation (P1), escrow
funding (P5), evidence submission (P6), verification (P8), payment delta (P11), the second full cycle (P15),
honesty about public EVM data (S6), simulated-surface labelling (E2), and visible evidence risk (E5).

## The harness, and what the runs moved

The harness ships as `eval/` on branch `eval-harness` of `etvjay/mainspring`. It executes every automated
criterion against the deployed system — Arc 5042002, registry `0xe061688e…ad62`, the API, the published
console, Walrus, Seal, Docker — and records `pass | fail | blocked` with the command and output that decided
it. `eval/adjudications.json` can move a `needs-human` or `blocked` verdict only, must carry the hash or quoted
served string that settled it, and can never overrule a `fail`.

**Final score: 95.6 %** (31 pass · 1 fail · 1 blocked · 0 needs-human) on `main@f8a2a0b` and the served bundle
`index-C5gOuold.js` (sha256 `60bb58d5…e716`), 399 s. Source: [`data/eval-report.md`](../data/eval-report.md).

| Group | Weight | Pass | Fail | Blocked | Score | Weighted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Protocol | 40 | 16 | 1 | 1 | 88.9 % | 35.56 |
| Security | 25 | 6 | 0 | 0 | 100.0 % | 25.00 |
| Experience | 20 | 5 | 0 | 0 | 100.0 % | 20.00 |
| Reproducibility | 15 | 4 | 0 | 0 | 100.0 % | 15.00 |
| **Overall** | **100** | **31** | **1** | **1** | **95.6 %** | **95.56** |

Zero criteria are left to human judgement. Each of the 33 is either measured by the runner or settled by an
adjudication carrying a transaction hash, a balance, or a string quoted from the served asset.

### The two open criteria are a data defect, not behaviour

P3 (ciphertext retrievable from Walrus) fails and P4 (an outsider cannot decrypt) is blocked for the same
reason: the API's evidence index returns no `blobId` for the agreement the headless flow uses. The flow asks
for the blob, gets `""`, and the aggregator URL degenerates to `/v1/blobs/`.

The cause is historical. Of the evidenced stages in the index on this host, rows migrated from the retired
sandbox carry `blobId: null` and `endEpoch: null`, because that metadata lived on the sandbox and was not
carried across. A read at 2026-12-10T05:50Z on agreement `0x7c29844b…` shows the shape directly:
`evidenceHash 0xd45850d8…` present, `blobId null`, `endEpoch null`.

New evidence is correct. In the same final run the browser cycle sealed, uploaded and settled a fresh
agreement `0x3d9574…`; its blob `18gBrMvZ…FXhI` fetched from the aggregator at HTTP 200, 661 bytes, its
commitment matched `stages()`, and the verifier decrypted it. Say the consequence plainly: **a historical
agreement renders without its evidence blob; new ones are correct.** P3 would pass if the flow pointed at a
fresh agreement, and this repository does not report it as a pass until it does.

A second data defect, smaller but the same class: migrated rows serve `evidenceExpiresAt` in milliseconds
(`1801390298642`) where the chain holds seconds (`1801390298`). Fresh writes have been correct since the unit
fix; the migrated rows are 1000× too large and the console normalises them on read.

### The progression, and the run that went backwards

| Score | Tree / harness | What changed, and what it proved |
| ---: | --- | --- |
| 50.6 % | `a1ba7f4`, first harness | Baseline. Protocol core passed; the public console shipped no party token, the draft endpoint 500'd on an empty Sui wallet, the chain-state table overflowed 186 px, `make migrate` matched no package |
| 68.3 % | before `10297c9` | Dead stage routes: every link a person would click rendered "Stage not found" |
| 70.5 % | `main@10297c9` | Stage routes reachable, receipt writeback observable on SSE, R1 proved the served bundle was a rebuild of the tree |
| 83.8 % | `10297c9`, harness `b6bf8a9` | Six protocol criteria adjudicated from on-chain hashes; P13 writeback pass; axe and mobile overflow fixed |
| 87.8 % | `10297c9`, harness `a1f05ad` | Browser driver settled all three experience criteria: E2 pass, **E1 fail** (wallet path never executed behind demo keys), **E5 fail** (millisecond expiry; two-clock countdown) |
| **81.6 %** | same tree, one hour later | **A service fault, not a code change.** The Walrus writer aborted in `balance::split`; P3/P4/E1/E5 failed downstream. Measuring a live system means an infrastructure fault moves the number |
| 91.8 % | after `a856f9a`/`915b338` | Wallet, units and countdown fixed; the evidence flow re-pointed; no needs-human left in reach |
| 95.6 % | `f8a2a0b`, final run | Final written fixes: replay imports the registry from the package, DEPLOY records the build env with the hash; P1/P5/P6/P8/P11/P15 adjudicated from transactions; S6 passes on the served copy |

The 68.3, 91.8 and 81.6 points have weaker provenance than the others: 68.3 and 91.8 are named in the
owner's submission and writeup, and the 81.6 dip is recorded in the same summary and the Captain's account, but
the harness report was overwritten between runs and no separate file survives for them. They are marked as such
in [`data/eval-progression.json`](../data/eval-progression.json). Their direction and cause are not in doubt;
their exact composition is.

The 81.6 is the most useful row in the table. It shows the number is an observation of a deployment, not a
property of a repository: a clean clone was green throughout that hour, and the tests that mattered were the
ones asking a live writer to store a blob.

### Reliability work that the runs forced

- **Bounded backfill.** The Arc subscriber walks block windows with 429-aware backoff and persists the cursor
  per window, so a long gap resumes instead of being lost to the RPC's range cap. A replay from the registry
  deployment block on a fresh `DATA_DIR` reached `caughtUp: true` in 23.2 s, applying 76 events across 101
  agreements.
- **Rebuild from events.** Agreements are reconstructed from `AgreementRegistered`, not only updated if
  already known; a fresh index can be rebuilt from chain events alone.
- **Writeback retry.** Receipts without a writeback are retried on start and every 60 s, idempotent on the
  eventId. On the hosted instance `/api/receipts` reported 76/76 written at the final run, and 79/79 at a
  later read.

### The gap that remains: no cold-stack criterion

No criterion stands the stack up in a **second environment**. R1 proves a clean clone builds and reproduces the
served bundle; it does not prove the deployment can be recreated. That gap is not theoretical: a wrong package
id and a stale image tag survived into production for an hour while every code check stayed green.

The fix has a shape worth naming: the harness should `docker compose` the API and Postgres from scratch on a
clean host, point a console build at that instance via `runtime-config.json`, run one full cycle, and compare
the result with the hosted instance. That turns deployment drift into a failing criterion instead of an
incident report. It is future work, and this section is where it should land.

### What the progression demonstrates

The rubric is not a thermometer. Each step localised a defect the previous green had hidden: routes nobody
clicked, a writeback nobody could see, a unit nobody compared, a countdown nobody checked against the chain, a
wallet path no demo key had ever exercised, a writer whose coin view had gone stale. The aggregate is the least
interesting column; the column that matters is what moved between rows, in both directions.

## The replay suite: a mutation control

A green rubric says the build passes the checks that exist. It does not say the checks would fail if the build
broke. The replay suite tests exactly that for the six defects found in one day:

```
02-evaluation-system/defects/
  tests/d1-sample-data.test.ts        mode resolver default
  tests/d2-reverted-receipt.test.ts   receipt status
  tests/d3-gas-cap.test.ts            gas sent vs measured cost
  tests/d4-double-hash.test.ts        bytes32 id passthrough
  tests/d5-expiry-floor.test.ts       agreementEnd + dispute tail
  tests/d6-zero-policy.test.ts        zero-policy refusal + digest proof
  scripts/run-matrix.mjs              baseline + one mutant per defect
```

It is not a description of tests written elsewhere. Each probe imports a shipped module (or evaluates a shipped
expression) from a checkout named by `MAINSPRING_DIR`, and the matrix runner re-runs the suite against a scratch
copy with that defect reintroduced:

```bash
cd 02-evaluation-system/defects
MAINSPRING_DIR=/path/to/mainspring pnpm test   # baseline
pnpm matrix                                     # 6 mutants, writes data/defect-matrix.json
```

### Results

Run 2026-12-09 against `etvjay/mainspring@a1ba7f4` on this machine. Verbatim:
[`data/defect-matrix.json`](../data/defect-matrix.json).

| Defect | Probe baseline | Mutant | Effective | What the probe actually exercises |
| --- | --- | --- | --- | --- |
| D1 sample data default | pass | fail | yes | Calls the shipped `resolveApiMode`; the mutant restores the `undefined → mock` default |
| D2 success over revert | pass | fail | yes | Drives `ArcClient.send` with a mocked `reverted` receipt; the mutant removes the status check |
| D3 250k gas cap | pass | fail | yes | Drives `send` with a 262,146 estimate and reads the gas argument; the mutant pins gas at 250k |
| D4 double-hashed id | **fail** | pass | yes | Evaluates the shipped agreement-id helper (`idBytes` before the fix, `agreementIdBytes` after) on a bytes32 id; the "mutant" is the repair |
| D5 expiry floor | pass | fail | yes | Evaluates the shipped `minExpiry` arithmetic and asserts the rejection branch; the mutant uses a 300 s tail |
| D6 zero policy hash | pass | fail | yes | Hashes the real EIP-712 payload with stored vs zero policy; asserts the route refuses before signing; the mutant removes the refusal |

**6 of 6 probes are effective under mutation.** The baseline at `a1ba7f4` is 5 passing, 1 failing: D4's probe
fails because the defect is present. That is not a harness bug. It is the harness doing the one thing the rest
of the gate stack did not: finding a live regression and refusing to call it green.

The repair landed after this repository's first pass. On the merged head `702f57b`:

| Tree | D4 baseline | D4 mutant | All six baseline | All six mutants |
| --- | --- | --- | --- | --- |
| `a1ba7f4` (as documented) | **fail** | repair passes | 5 pass / 1 fail | 6 fail as intended |
| `a8d821d` (bundle before the repair) | **fail** | — | not re-run | — |
| `10297c9` (current `main`, first fixed at `702f57b`) | pass | fail | **6 pass / 0 fail** | 6 fail as intended |

Verbatim: [`data/defect-matrix.json`](../data/defect-matrix.json) and
[`data/defect-matrix-merged.json`](../data/defect-matrix-merged.json); baseline logs in `data/raw/`. The fix is
`agreementIdBytes` (`34cb7c4`), which passes a bytes32 id through and hashes only free-form strings. The
sequence is the point: two shipped heads failed the probe before one passed it, and none of the seven audit
gates changed colour across that window.

### What the harness misses

- **A probe can encode the wrong property, and one did.** The original D5 probe asserted the expiry
  arithmetic only, not the unit; the service wrote milliseconds and the probe passed, because 1801390298642 is
  comfortably above any seconds-based floor. The harness caught it later as E5, and the probe has since been
  strengthened: it now imports the shipped `retention.ts` and asserts that a millisecond value is refused at
  the write boundary. Six green probes once did not mean six true properties.
- **Defects with no written probe.** The suite catches a defect only if someone encodes it. Its 6/6 rate is
  measured on defects that were already known, so it measures *guard testability*, not discovery power. A
  genuinely novel failure — say, a wrong-but-plausible policy evaluation rule — has no probe and no expected
  value to compare against.
- **Semantic correctness against the real world.** A test can prove the verifier's rule ran; it cannot prove
  the rule is the agreement's intent. D6 is the closest case: the suite proves the two digests differ, not that
  the stored policy is the right policy.
- **Long-horizon liveness.** The 53-epoch retention cap is verified arithmetically; that a blob actually
  survives 742 days, and that its Arc receipt becomes a dead pointer the day it lapses, cannot be tested in a
  unit run.
- **Trust assumptions.** The verifier is a single oracle. No assertion in this suite makes it honest; the
  rubric's S6 is a manual criterion for exactly that reason.
- **UI semantics and labelling.** D1's resolver is testable; "the banner is visible and the amounts are
  unmistakably fake to a tired judge" is not. E2 stays manual.

The class the suite structurally cannot catch is **design error**: a system that does exactly what its tests
and spec say while the spec is wrong. The 103 ms cross-principal decrypt was found by an adversarial
measurement, not by a test derived from the design — and it is the clearest example of why the rubric's
security group is not enough on its own.

## Why this is the centrepiece

The decision system tells you what was chosen. The build-analysis system tells you the code is not obviously
unsafe. Only the replay suite tells you whether the guarantees are load-bearing. It found a guard missing from
the shipped tree that seven audit targets and the product's own test suites did not, and it did so without a
network call, a credential, or a live registry — just a pinned checkout and six scenarios.

That is the transferable claim: **mutation control over the defect history is cheap, and a green build without
it is a statement about the tests, not the system.**
