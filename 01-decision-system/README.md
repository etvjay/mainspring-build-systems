# 1. The decision system

An append-only ledger of consequential choices, written when the choice is made, plus a set of guardrails
distilled from mistakes that had already shipped. The ledger is small — six entries in one day — and that is
its intended shape: it records decisions that are expensive to reverse, not a work log.

Source: [`data/ledger.md`](../data/ledger.md) (verbatim); guardrails: the crew's `build-guardrails` skill.

## Format

Every entry has the same five fields:

| Field | What it must contain | Why it is there |
| --- | --- | --- |
| **Date** | Calendar day | Lets a reader order the decision against the code and the measurements. |
| **Decision** | One sentence, imperative and specific | If it cannot be written in one sentence, it is not decided yet. |
| **Evidence** | What the decision rested on — a spec section, a measurement, a reproduced failure | Makes the decision falsifiable: a later reader can check whether the evidence still holds. |
| **Reversal cost** | high / medium / low, and what would have to change | Prices the decision. High-cost entries get guards; low-cost ones do not need them. |
| **Guard** | The test, revert, type, or document line that keeps the decision true | A decision without a guard is a preference. This is the field that makes the ledger operational. |

The ledger header states the rule: *written when the decision is made, not after the outcome is known.* That
matters because the interesting entries are the ones that turned out wrong or incomplete; a ledger written
retrospectively only contains decisions that worked.

## Six entries, abbreviated

Full text in [`data/ledger.md`](../data/ledger.md).

| Decision | Evidence it rested on | Reversal cost | Guard created |
| --- | --- | --- | --- |
| The product is a protocol; the milestone app is application #1 | Spec v0.2 §1/§5 requires one interface for SLAs and invoices | high — contract shape and every UI assumption | A forge test settling three policies from one deployment; nothing is "done" while it fails |
| The EIP-712 domain stays `ReactiveEventProtocol` v1 | Spec §7; an already-deployed contract used the wrong name and could never match | medium — redeploy plus invalidate the digest fixture | A digest fixture pinned independently of the SDK; a mismatch fails two tests |
| One Seal policy package, per-agreement policy objects, one client per principal | 1.03 SUI per package vs $0.004 per agreement; a measured 103 ms cross-principal decrypt | high — the privacy claim | One client per principal by construction; a decrypt-as-A-then-B regression test |
| Retention capped at 53 epochs, no renewal cron | 53 is the purchase ceiling; the spec forbids scheduled execution | low for the MVP, high for a decade-long agreement | Contract reverts on an out-of-range term; renewal documented as an extension, never implied |
| Both seeded agreements settle to PAID through the console | On-chain states, 4 receipts, measured gas; **open gap: all writes were relayer-signed** | medium — the demo's credibility | A run holding only the client key must fail to attest |
| Morse is v2, not MVP | It matches evidence storage 1:1 but has no execution semantics | low now, medium later | Submission must describe it as roadmap in one sentence |

Two things to notice. The fifth entry records a gap **at the moment of the decision** ("all writes were
relayer-signed, so parties were not authorizing their own transactions") rather than hiding it until it was
fixed; the later signer table in [04](../04-evidence/README.md) is the closing evidence. And the third entry's
evidence includes a number that would have been invisible from documentation: the key cache leak was reproduced
at 103 ms, not suspected.

## The guardrails

Ten rules, each tied to a mistake that actually reached a build. They are the ledger's guard field generalised
past individual decisions.

| # | Rule | Mistake behind it | Where it now lives |
| --- | --- | --- | --- |
| 1 | Name the protocol, not the demo | Shipped `ArcMilestoneRegistry` for a general event protocol | Rename to `ReactiveEventRegistry`; ADR 0006 |
| 2 | Frozen identifiers are frozen | Contract name and EIP-712 domain drifted apart | Pinned digest fixture on both sides |
| 3 | Never reconstruct a signed type from memory | Client typehash differed from the deployed contract's | Type string imported from the package that verifies it; hash equality asserted |
| 4 | Compute what the chain computes | `eth_estimateGas` under-estimated a registration 3×; sequence stepped by 2 | Gas estimated per call; `nextSequence` read from the chain |
| 5 | Measure anything that changes a design decision | Package publish cost, key caching, retention ceiling, latency | Measurements in [`data/measurements.json`](../data/measurements.json) |
| 6 | One key scope per principal | A cached derived key let a non-member decrypt in 103 ms | One Seal client per principal; regression test |
| 7 | Every "not built" claim needs a guard | Renewal and disputes could be assumed into existence | Contract revert, test, or doc line for each |
| 8 | Reproducibility before the demo | Gates that only passed on the author's machine | `make verify`, lockfile, pinned toolchain |
| 9 | Label simulation | Invented amounts rendered as live | Mode resolver, banner, aggregation tests |
| 10 | Report what you observed, with the command | "Tests pass" without output | Pasted gate output in [04](../04-evidence/README.md) |

Rules 1–10 are not independent wisdom. Each one is the residue of a specific failure, and the failure is named
in the rule. That is the property worth copying: a guardrail without an incident behind it is advice.

## What this system did and did not do

**Did.** It forced two expensive corrections before they were expensive: the domain rename before deployment,
and the per-principal Seal client before the privacy claim was published. It also produced a guard for every
high-reversal-cost decision except one — the double-hashed agreement id, which never got a ledger entry and
never got a guard. It was live at `a1ba7f4` and `a8d821d` and repaired only after the replay suite found it
([D4](../data/defects.json)).

**Did not.** The ledger has no outcome field, no owner, and no review date. A decision whose evidence expires
(network parameters, dependency versions, a hackathon deadline) is not flagged. Guard citations are manual:
nothing checks that a guard referenced by an entry still exists or still runs. Six entries is too few to claim
the format is validated rather than merely used.

The honest summary is that the ledger improved the decisions it touched and missed one decision entirely. The
missing one is the most useful data point in this repository, because it shows the failure mode of a
documentation-based system: it only guards what someone thought to write down.
