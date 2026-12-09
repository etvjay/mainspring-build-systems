# 3. The build-analysis system

A single `make audit` target and a CI job that runs it on every push. Its job is narrow and mechanical: reject
code that is unsafe, secret-bearing, dependency-vulnerable, licence-contaminated, unpinned, or under-covered.
It is not a correctness gate and does not pretend to be one; the product's own tests and the replay suite cover
behavior.

Sources: `Makefile`, `.github/workflows/ci.yml`, `scripts/`, `security/`, and the spike report's audit section.

## The seven gates

| Target | Tool | Fails when | What it proves |
| --- | --- | --- | --- |
| `audit-slither` | slither | any High/Medium finding not in `security/slither-baseline.json` | No known static-analysis class in the contract |
| `audit-semgrep` | semgrep (`p/typescript`, `p/secrets`, `p/nodejsscan`) | any finding at error severity | No obvious injection, CORS, or secret patterns in the service |
| `audit-secrets` | gitleaks over full history | any detected secret | No credential in any commit, not just HEAD |
| `audit-deps` | `pnpm audit --audit-level high` | a high/critical advisory in the production tree | Shipped dependencies have no known vulnerability |
| `audit-licences` | `scripts/check-licenses.mjs` | a copyleft or unknown licence in a shipped package | No licence contamination |
| `audit-pins` | `scripts/check-pins.mjs` | a floating range in a shipped dependency | Reproducible installs |
| `audit-coverage` | forge coverage + `scripts/audit-coverage.mjs` | lines <95, statements <95, functions <100, branches <90 | The tests exercise the contract, not just compile it |

`make verify` is the separate correctness gate: lint, typecheck, tests, build, forge fmt and forge tests. CI
runs three jobs — `contracts`, `js`, `audit` — with `fetch-depth: 0` on the audit job because gitleaks needs
the full history, not a shallow clone.

## What the gates found

| Scanner | Finding | Disposition |
| --- | --- | --- |
| slither | **Medium** `uninitialized-local` on `total` in `registerAgreement` | Fixed (`uint256 total = 0`), not baselined |
| slither | 3× **Low** `timestamp` | Accepted and baselined: deadlines and evidence expiry are wall-clock by design |
| slither | 2× **Low** `reentrancy-events` | Accepted: checks-effects-interactions holds; only an event follows the USDC call |
| semgrep | 1 warning, `header_cors_star` in the SSE handler | Fixed structurally — the handler spreads the shared CORS object |
| gitleaks (13 commits at the time) | 3× `generic-api-key` | False positives: TypeScript type annotations; narrowed in `.gitleaks.toml` |
| pnpm audit | 16 advisories (4 critical, 1 high) | All dev-only via `vitest`→`vite`/`tinypool`; vitest 2.1.8 → 5.1.2 cleared every one. `--prod` was already clean |
| forge coverage | lines 100 %, statements 91.6 %, branches 57.14 %, functions 100 % | Floors set at 95/95/100/90 — at or above the measured numbers, enforced by script |

The coverage entry is the one worth dwelling on. The initial branches figure (57 %) was not a passing grade
with a lenient floor; it identified branches the tests never took, and the floor was set above the measured
value so the number could not silently regress.

## Gate integrity: the audit that could not have passed

`make audit` was green before the checks were actually wired. `scripts/audit-slither.mjs` hard-coded
`cwd: "contracts"` while the Makefile already ran the script from inside `contracts`, so slither was pointed at
`contracts/contracts` — a directory that does not exist. The failure was swallowed and reported as "blocking:
[]". A second integrity bug: the console's formatter was not part of the lint gate, so a formatting failure
appeared only when a later thread ran the full check.

Both are the same class: **a gate that cannot fail is worse than no gate, because it is counted.** The fix was
to make every target fail loudly and to paste the tool's real output
([`data/raw/slither.json`](../data/raw/slither.json), [`data/raw/gitleaks.log`](../data/raw/gitleaks.log)).

## This run

Re-run on 2026-12-09 from a clean clone of `a1ba7f4` on Ubuntu 24.04, with foundry (solar 0.3.1), slither
0.11.6, semgrep via pipx, gitleaks 8.28.0:

| Gate | Result |
| --- | --- |
| `make verify` | exit 0 — lint clean, typecheck ×3, shared 10/10, console 18/18, backend 33 + 4 skipped, vite build, forge 38/38 |
| slither | exit 0, `blocking: []`, 3 accepted timestamp Lows |
| semgrep | exit 0, 0 findings |
| gitleaks | 55 commits scanned, `no leaks found` |
| pnpm audit | `No known vulnerabilities found` |
| licences | 0 offenders, 0 unknowns, 47 packages |
| pins | 0 problems |
| coverage | registry 100.00 / 99.24 / 96.43 / 100 (lines/statements/branches/functions), exit 0 |

Verbatim logs: [`data/raw/make-verify.log`](../data/raw/make-verify.log),
[`data/gates.json`](../data/gates.json). The product manifest recorded console 20/20 at bundle head `a8d821d`;
this checkout at `a1ba7f4` has 18 console tests. The trees differ; both pass.

## What the gate cannot see

Mapping each of the six defects to the gate that should have caught it:

| Defect | slither | semgrep | gitleaks | audit | coverage | Caught by analysis? |
| --- | --- | --- | --- | --- | --- | --- |
| D1 sample data default | — | — | — | — | — | **no** |
| D2 success over revert | — | — | — | — | — | **no** |
| D3 250k gas cap | — | — | — | — | — | **no** |
| D4 double-hashed id | — | — | — | — | — | **no** |
| D5 expiry floor | — | — | — | — | — | **no** |
| D6 zero policy hash | — | — | — | — | — | **no** |

None of the six is a static-analysis finding, and that is not a failure of the tools. D1 is a build-time
default; D2 and D3 are runtime values; D4 is a semantic mismatch across a JS/RPC boundary; D5 depends on a
contract constant at runtime; D6 is a cross-system digest rule. Static analysis answers "is this code
pattern unsafe", not "does this system mean what it says".

**The gate is necessary and insufficient.** It caught the one Medium contract finding and cleared a
dependency tree of 16 advisories, which is real. It cannot substitute for a behavioural probe, and the
sequence proves it: all seven gates were green on `a1ba7f4` and `a8d821d`, both of which double-hashed every
post-registration id. The repair in `702f57b` changed no gate result — it changed a replay probe from fail to
pass.

## Reproduce

```bash
cd mainspring
pnpm install --frozen-lockfile
make verify
pipx install slither-analyzer; pipx install semgrep
curl -sL https://github.com/gitleaks/gitleaks/releases/download/v8.21.2/gitleaks_8.21.2_linux_x64.tar.gz | tar -xz gitleaks
sudo mv gitleaks /usr/local/bin/
make audit
```
