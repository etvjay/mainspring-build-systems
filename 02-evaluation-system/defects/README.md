# Defect replay suite

Six scenarios, one per defect found while wiring the Mainspring console to the live registry. Each probe runs
against a checkout of `etvjay/mainspring`; none uses a fixture invented here in place of shipped behavior.

## Run

```bash
pnpm install
MAINSPRING_DIR=/path/to/mainspring pnpm test    # baseline
pnpm matrix                                     # baseline + one mutant per defect
```

`MAINSPRING_DIR` defaults to `../../../mainspring` (a sibling checkout). The matrix runner writes
`../../data/defect-matrix.json`.

## What a probe may do

1. **Import a shipped module.** `resolveApiMode`, `ArcClient`, `RETENTION`, `attestationTypedData`. The
   mutant changes that module and the probe must fail.
2. **Evaluate a shipped expression.** `idBytes`, the `minExpiry` arithmetic. The expression is lifted from
   source at run time with a regex and evaluated with only its free variables bound. This is used where the
   guard is a one-liner inside a module too heavy to import in isolation; the expression, not a copy, is what
   runs.
3. **Assert a shipped guard exists in the right order.** D6's route-level refusal is inside a React callback,
   so the suite checks that the refusal precedes the signing call and that the zero-hash test is present. This
   is the weakest probe type and is labelled as such in the matrix (`direction: reintroduce` still proves the
   probe fails when the guard is removed).

## Why mutation, not just passing tests

A test that passes on the fixed tree proves only that the tree currently satisfies it. The matrix reintroduces
each defect in a scratch copy and requires the probe to fail. If a probe still passes with the defect present,
it is not testing the guard and the matrix reports `NOT PROVEN` rather than counting it.

D4 is inverted: the defect is still in the shipped tree, so the "mutant" is the repair and effectiveness means
the probe fails on the tree as shipped and passes on the repaired copy.

## Limits

- Probes were written with knowledge of the six defects. 6/6 effectiveness measures whether the guards are
  testable, not whether the suite would have discovered these defects unaided.
- The suite exercises code paths with stubs; it does not run the HTTP server, Arc, Walrus, or Seal.
- It cannot judge whether a passing behavior is the *right* behavior. See
  [the evaluation README](../README.md#what-the-harness-misses).
