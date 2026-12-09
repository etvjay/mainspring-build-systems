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

## The harness, and what five runs moved

The harness ships as `eval/` on branch `eval-harness` of `etvjay/mainspring`. It executes every automated
criterion against the deployed system — Arc 5042002, registry `0xe061688e…ad62`, the API, the published
console, Walrus, Seal, Docker — and records `pass | fail | blocked` with the command and output that decided
it. `eval/adjudications.json` can move a `needs-human` or `blocked` verdict only, must carry the reads that
settled it, and can never overrule a `fail`.

**The current scored result is 87.8 %** (30 pass · 2 fail · 0 blocked · 1 needs-human). Source:
[`data/eval-browser-87.8.md`](../data/eval-browser-87.8.md).

| Group | Weight | Pass | Fail | Blocked | Needs human | Score | Weighted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Protocol | 40 | 18 | 0 | 0 | 0 | 100.0 % | 40.00 |
| Security | 25 | 5 | 0 | 0 | 1 | 83.3 % | 20.83 |
| Experience | 20 | 3 | 2 | 0 | 0 | 60.0 % | 12.00 |
| Reproducibility | 15 | 4 | 0 | 0 | 0 | 100.0 % | 15.00 |
| **Overall** | **100** | **30** | **2** | **0** | **1** | **87.8 %** | **87.83** |

The two failures are E1 (the injected wallet path could not send) and E5 (the expiry countdown used the wrong
clock and the stored expiry was in milliseconds). The one needs-human is S6, the honesty of the privacy copy
about public EVM data. Neither failure is a protocol failure; both were real product defects, and both were
fixed after this score was recorded (below).

**This number is a recomputation, not a fresh full run.** The last complete `pnpm eval` was 83.8 %
([`data/eval-report.md`](../data/eval-report.md), harness `b6bf8a9`, `main@10297c9`, serving
`index-DCKPXs5d.js`). The 87.8 replaces three browser verdicts — E1, E2, E5 — in that run's rows using the
harness's own `score()`. The 28 other rows are unchanged from 83.8. The report says so, and this document
keeps that distinction rather than presenting 87.8 as a clean end-to-end run.

### The progression, and why each step is evidence

Every increase follows a defect the harness found, not a loosening of the rubric.

| Score | Tree / harness | What changed, and what it proved |
| ---: | --- | --- |
| 50.6 % | `a1ba7f4`, first harness | Baseline. Protocol core passed; the public console shipped no party token, the draft endpoint 500'd on an empty Sui wallet, the chain-state table overflowed 186 px at 390 px, and `make migrate` matched no package |
| 68.3 % | before `10297c9` | Dead stage routes: every link a person would click rendered "Stage not found". The harness clicked them; the build had not |
| 70.5 % | `main@10297c9` | Stage routes reachable, receipt writeback observable on SSE, R1 proved the served bundle was a rebuild of the tree. E1 now blocked only at the wallet step |
| 83.8 % | `10297c9`, harness `b6bf8a9` | Six protocol criteria adjudicated from on-chain hashes; P13 writeback pass; axe and mobile overflow fixed |
| 87.8 % | `10297c9`, harness `a1f05ad` | The browser driver settled all three experience criteria: E2 pass, **E1 fail** (build-time demo keys had short-circuited the wallet branch on every previous green run), **E5 fail** (milliseconds written where the contract reads seconds; countdown mixed storage and clock epochs) |

The 68.3 entry is weaker evidence than the others: it is named in the owner's summary
([`handoffs/capy-post.md`]) but no separate run report survives on the drive. It is marked as such in
[`data/eval-progression.json`](../data/eval-progression.json).

The two failures at 87.8 are the most useful in the document because of *how* they were found:

- **E1.** `getConnectorClient` returns a viem base client, so `wallet.sendTransaction` did not exist. Every
  earlier green demo took the `VITE_DEMO_*` local-key branch first and never touched the wallet path. The
  published build held no keys, which is why it failed; the fix (`frontend/src/lib/chain/wallet.ts`) builds a
  real wallet client, switches the chain, and maps rejection and wrong-network errors. A regression test feeds
  a base-client-shaped connector and fails if the bug returns.
- **E5.** The backend wrote `Date.now() + epochs × 86,400 × 1000` into a `uint64` the contract validates as
  unix seconds against `block.timestamp`, so the retention floor could never fail — a 1000× value passes every
  bound. The stage page separately subtracted a Walrus storage epoch from the Sui clock epoch, rendering a live
  blob as "0 left". The fix writes seconds behind `assertUnixSeconds`, makes the registry's
  `evidenceExpiresAt` the single clock, and tolerates legacy millisecond rows on read via `toUnixSeconds`.

### After 87.8: the acceptance run

Both defects are fixed on `fix/console-wallet@a856f9a`, deployed as
`index-BAPbb2Fb.js` (sha256 `08aa3322…`). An acceptance run with an injected wallet and **no** `VITE_DEMO_*`
keys completed the full cycle on agreement `0x6e0f1cc2…` — six transactions, stage 0 SETTLED, evidence expiry
`1800729483` (seconds), `pendingWithdrawals` 0. E1 and E5 pass on that run.

Two limits are kept visible. The acceptance run drove **a locally launched API from the same commit**, not the
published API; that distinction is stated in the run report and repeated here. And no full harness run has been
scored on the deployed stack since, so **there is no post-fix overall score**. Reading E1 and E5 into the 87.8
table would give 95.8 %, and this repository does not print that number because no run measured it.

### What the progression demonstrates

The rubric is not a thermometer. Each step localised a defect the previous green had hidden: routes nobody
clicked, a writeback nobody could see, a unit nobody compared, a countdown nobody checked against the chain, a
wallet path no demo key had ever exercised. The aggregate is the least interesting column; the column that
matters is what moved between rows.

The harness also showed that its own criteria can be wrong — P14 is a design decision expressed as a test, and
the honest response was an ADR (0009), not a contrivance to make the test pass.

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

- **A probe can encode the wrong property.** D5 asserts that the expiry arithmetic uses
  `agreementEnd + dispute tail`; it says nothing about the *unit*. The service wrote milliseconds into that
  field and the probe passed, because 1801390298642 is comfortably above any seconds-based floor. The harness
  caught it later as E5. Six green probes did not mean six true properties.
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
