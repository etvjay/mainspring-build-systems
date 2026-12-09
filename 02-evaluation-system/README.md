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

## The harness run

The harness ships as `eval/` on branch `eval-harness` of `etvjay/mainspring` (commit `c4dda95`). It executes
every automated criterion against the live deployment — Arc 5042002, registry `0xe061688e…ad62`, the hosted
API and console, Walrus, Seal, Docker — records `pass | fail | blocked` with the command and output that
decided it, and emits a report. The full run took 185 s.

Score, verbatim from [`data/eval-report.md`](../data/eval-report.md):

| Group | Weight | Pass | Fail | Blocked | Needs human | Score | Weighted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Protocol | 40 | 10 | 1 | 1 | 6 | 55.6 % | 22.22 |
| Security | 25 | 5 | 0 | 0 | 1 | 83.3 % | 20.83 |
| Experience | 20 | 0 | 2 | 1 | 2 | 0.0 % | 0.00 |
| Reproducibility | 15 | 2 | 2 | 0 | 0 | 50.0 % | 7.50 |
| **Overall** | **100** | **17** | **5** | **2** | **9** | **50.6 %** | **50.56** |

Automatic-only score, excluding the nine criteria that need a person: **65.8 %**.

This is the number the rest of the document has to live with. The protocol core passed its hard checks —
two-stage settlement with decoded receipts, 5/5 invalid attestations rejected live, Seal outsider refusal,
Walrus ciphertext decrypt and settle, typehash and domain equality, clean security gates. The first surface a
judge touches scored zero:

- **E1 blocked.** The published console shipped only a demo token, so "Create draft" told the visitor the
  build has no party token. The hosted API's draft endpoint also returned 500 — the service's Sui writer
  wallet was empty.
- **E3 failed.** axe found one critical (`aria-valid-attr-value`, dashboard) and one serious
  (`aria-progressbar-name`, agreement).
- **E4 failed.** At 390 px the chain-state table overflowed by 186 px; the agreement page by 6 px.
- **R3 failed.** `make migrate` filtered on `@milestone/backend`, a package renamed to `@mainspring/backend`;
  pnpm matched nothing and exited 0. Tables existed only because the container's init script created them.
- **P14 failed as written.** After stage 0 settled, stage 1 stayed LOCKED until the payee called `openStage`.
  The design is explicit-payee-open; ADR 0009 records the criterion as the defect, not the contract. It is
  still a criterion the build does not meet, so it counts as a failure here.

Two of the five failures and one blocker were addressed in the merged tree after the harness run: the migrate
filter, the registry address source of truth, and a public draft token (`34cb7c4`). **No re-scored run exists
yet**, so this table is the only measured score and is reported as of its run, not as of the final tree.

### What the score demonstrates about the rubric

The rubric separated capability from presentation and the build split exactly along that line: 83 % security,
56 % protocol, 0 % experience. A single aggregate number would have hidden the useful signal. The harness also
showed that its own criteria can be wrong — P14 is a design decision expressed as a test, and the honest
response was an ADR, not a contrivance to make the test pass.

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
| `702f57b` (merged) | pass | fail | **6 pass / 0 fail** | 6 fail as intended |

Verbatim: [`data/defect-matrix.json`](../data/defect-matrix.json) and
[`data/defect-matrix-merged.json`](../data/defect-matrix-merged.json); baseline logs in `data/raw/`. The fix is
`agreementIdBytes` (`34cb7c4`), which passes a bytes32 id through and hashes only free-form strings. The
sequence is the point: two shipped heads failed the probe before one passed it, and none of the seven audit
gates changed colour across that window.

### What the harness misses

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
