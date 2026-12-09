# The systems that built Mainspring

Mainspring is an event-settled escrow protocol deployed on Arc, with private agreement evidence stored through
Walrus and Seal. This repository documents the three systems used to build it and tests the claim that the
result is a working system rather than a convincing demo.

The claim, stated so it can fail:

> The build systems caught real defects, the fixes are guarded, and the deployed protocol executes an escrow
> lifecycle end to end under the signatures of the parties who own each step — not the service's.

Two kinds of evidence are offered. **Observed evidence** is a table of on-chain transactions, decoded events,
and measured durations, each traceable to a file in [`data/`](data/). **Replay evidence** is a runnable suite that
reintroduces each of the six defects found in one day and shows whether the harness notices:
[`02-evaluation-system/defects/`](02-evaluation-system/defects/).

The result is mixed, and the mix is the point. The same 33-criterion harness, run against successive builds,
moved **50.6 % → 68.3 % → 70.5 % → 83.8 % → 87.8 %**, and every step was a defect it found: routes nobody
clicked, a receipt writeback no endpoint exposed, a unit written in milliseconds where the contract reads
seconds, a countdown mixing two clocks, a wallet path that build-time keys had short-circuited on every green
run. The latest scored result is **87.8 %** (30 pass · 2 fail · 1 needs-human), not green: both remaining
failures were fixed afterwards, but no full harness run has been scored on the deployed stack since, so there
is no post-fix overall number.

The six-defect replay suite is separate from the rubric and mutates each recovery: six of six probes fail when
their defect is reintroduced. One of those fixes was **not in the shipped tree** for two heads — the
double-hashed agreement id was still there at `a1ba7f4` and `a8d821d`, repaired at `702f57b` — while CI stayed
green throughout. Sections [02](02-evaluation-system/README.md) and [05](05-findings/README.md) treat the
progression and that sequence as the argument, not a footnote.

## Terms

| Term | Meaning here |
| --- | --- |
| **Agreement** | An escrow record: a payer funds stages, a payee performs them, a verifier attests each stage. |
| **Stage** | One milestone of an agreement. States: `LOCKED → OPEN → SUBMITTED → SETTLED/REJECTED → PAID`. |
| **Attestation** | An EIP-712 signature by the verifier over `(eventId, agreementId, milestoneId, action, evidenceHash, policyHash, policyVersion, actionSequence, deadline)`. The registry executes payment only against a valid one. |
| **Seal** | Client-side threshold encryption. A policy object on Sui decides which identity may decrypt; the key servers release shares only if that policy approves. |
| **Walrus** | Decentralised blob storage. Evidence ciphertext lives here; the Arc receipt stores a commitment, not the bytes. |
| **Reactive / event-settled** | The stage advances when an event is observed. There is no cron and no keeper in the normal path. |

## The three systems at a glance

| System | Artefact | What it is for | What it produced | Evidence |
| --- | --- | --- | --- | --- |
| **Decision** | [`decisions/ledger.md`](data/ledger.md) + [guardrails](01-decision-system/README.md) | Record consequential choices with the evidence, reversal cost, and the guard that keeps the decision true | 6 ledger entries, 10 guardrails, each guard citeable by number | [01](01-decision-system/README.md) |
| **Evaluation** | 33 weighted criteria + replay suite | Score the build against a fixed rubric, and prove the score can fail | Five scored runs 50.6 → 87.8 %; 6/6 replay probes proven; two product defects found by the browser driver | [02](02-evaluation-system/README.md), [`data/eval-progression.json`](data/eval-progression.json) |
| **Build analysis** | `make audit` + CI | Reject code that is unsafe, secret-bearing, licence-contaminated, or under-covered | 7 gates; 6 findings resolved or baselined; one class of defect it cannot see | [03](03-build-analysis/README.md), [`data/gates.json`](data/gates.json) |

## The six defects, and whether the harness catches them

Found in one day of wiring the console to the live registry. Full table with symptoms and guards:
[`data/defects.json`](data/defects.json).

| # | Defect | Guard that now exists | Guard type | Replay suite |
| --- | --- | --- | --- | --- |
| D1 | Sample data rendered as live on a public URL | mode resolver defaults to live; mock opt-in; banner; aggregation tests | test + runtime check | catches |
| D2 | Success reported over a reverted transaction | `receipt.status === "success"` or throw | runtime check + test | catches |
| D3 | Flat 250k gas cap under a 262,146-gas call | gas estimated per call and padded; floors | runtime check + test | catches |
| D4 | Already-bytes32 id hashed again → every post-registration call hits a missing agreement | `agreementIdBytes` passes bytes32 through (fixed at `702f57b`, present on `main@10297c9`); absent at `a1ba7f4` and `a8d821d` | runtime + test | catches — failed on two shipped heads, passes on the merged one |
| D5 | Evidence expiry below the on-chain floor | reject `expiry < agreementEnd + dispute tail`; draft term covers it | runtime check + test | catches the arithmetic; missed the unit (found later as E5) |
| D6 | Valid signature over a zero policy hash presents as `BadSignature` | refuse to sign a zero hash; read policy at signing time | runtime check + document | catches |

The matrix, including the mutation that proves each probe can fail, is generated by
`02-evaluation-system/defects/scripts/run-matrix.mjs` and written to
[`data/defect-matrix.json`](data/defect-matrix.json). Baseline on the pinned tree: 5 passing probes, 1 failing
probe (D4). Under mutation: every defect reintroduced makes its probe fail, and repairing D4 makes its probe
pass.

## Numbers, each with a source

| Metric | Value | Source |
| --- | --- | --- |
| Registry (`Arc` testnet, chain 5042002) | `0xe061688ea455d9b13801f7b52b99407d9514ad62` | [`data/gates.json`](data/gates.json), verified `exact_match` on Sourcify |
| Deploy gas | 1,345,668 | [`data/measurements.json`](data/measurements.json) |
| `registerAgreement`, two stages | 262,146 gas | ADR 0006, spike §4.1 |
| `openStage` / `submitEvidence` | 31,126–31,138 / 84,961–102,049 gas | console report, UI run |
| Seal decrypt, 1 MB, 3-of-4 (cold) | 324–570 ms | spike §3 |
| Seal ciphertext overhead | +480 B (+0.046 %) | spike §3 |
| Cross-principal key-cache leak | 103 ms (defect, fixed by one client per principal) | spike §3 |
| Sui `BlobRegistered` / `BlobCertified` latency | 79 ms / 142 ms | spike §5 |
| Arc first log after subscribe | 195 ms | spike §5 |
| Retention ceiling | 53 epochs = 742 mainnet days | spike §9, ADR 0003 |
| Tests | 38 forge; 10 shared, 33 backend + 4 skipped, 18 console at the pinned commit (20 at bundle head `a8d821d`) | [`data/gates.json`](data/gates.json) |
| Evaluation harness score | **87.8 %** (30 pass · 2 fail · 1 needs human), last scored run; earlier full run 83.8 %; no post-fix re-score | [`data/eval-browser-87.8.md`](data/eval-browser-87.8.md), [`data/eval-progression.json`](data/eval-progression.json) |
| Served console | `index-BAPbb2Fb.js`, sha256 `08aa3322…a089`, built from `fix/console-wallet@a856f9a` | [`data/deployment.json`](data/deployment.json) |
| Hosted API | `https://mainspring.64-177-224-185.sslip.io` — `/health` ok, chain 5042002, registry match | [`data/deployment.json`](data/deployment.json) |

## Index

- [`01-decision-system/`](01-decision-system/README.md) — the ledger format, six real entries, ten guardrails, and a critique of the format.
- [`02-evaluation-system/`](02-evaluation-system/README.md) — 33 criteria in four weighted groups, the harness design, and the six-defect replay suite.
- [`03-build-analysis/`](03-build-analysis/README.md) — `make audit`, the scanners, the findings they produced, and what they cannot see.
- [`04-evidence/`](04-evidence/README.md) — the signer-per-step table, on-chain states, measured numbers, clean-clone gates.
- [`05-findings/`](05-findings/README.md) — what generalises, what does not, and what failed.
- [`06-deployment/`](06-deployment/README.md) — what is deployed, how it was verified, and the two operational rules a fresh operator needs.
- [`METHOD.md`](METHOD.md) — how each claim was produced, and its limits.

## Reproduce

```bash
git clone https://github.com/etvjay/mainspring && cd mainspring && git checkout 10297c9
pnpm install --frozen-lockfile
(make verify && make audit)          # the product's own gates

cd ../mainspring-build-systems/02-evaluation-system/defects
pnpm install && pnpm test            # a1ba7f4: 6 passing, 1 failing (D4); 702f57b: 7 passing
pnpm matrix                          # 6 mutants; writes ../../data/defect-matrix.json
```

The suite runs against a checkout named by `MAINSPRING_DIR`; it imports shipped modules and reads shipped
sources. It is not a paraphrase of tests with fixtures invented locally.
