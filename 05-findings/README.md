# 5. Findings

## What generalises

**1. The guard column is what makes a decision log useful.** Date, decision, evidence, and reversal cost are
context. The guard — a test, a revert, a type, or a named doc line — is the only field that keeps the decision
true after the author stops thinking about it. Of the six ledger entries, five have guards that still run; the
one decision never written down is the one still broken.

**2. Rubrics and probes answer different questions, and you need both.** The 33-criterion rubric asks whether
the build does what it claims. The replay suite asks whether the checks would notice if it stopped. A build can
score well on the first and fail the second — this one does, at D4. And a build can pass the hard protocol
checks while scoring zero on the interface a judge touches, which is what the harness measured: 83 % security,
56 % protocol, **0 % experience**.

**3. Mutation is the cheap part.** Reintroducing each known defect in a scratch copy and requiring the probe to
fail took one runner script and 14 seconds of compute. Without it, 6/6 "covered" would be an assertion about
test count; with it, each claim has a counterfactual.

**4. Static analysis cannot see meaning.** All seven audit gates are green on a tree that double-hashes every
post-registration agreement id. Every one of the six defects is invisible to slither, semgrep, gitleaks,
dependency audit, licence scan, pin check, and coverage. The gate is necessary for the classes it names and
irrelevant to the classes that actually broke the demo.

**5. Label simulation, and make the default safe.** The worst defect was not a logic error but a default: an
unset environment variable meant "show invented money". The durable fix was inverting the default and adding an
error path for missing configuration — not a banner alone. A warning can be missed; a wrong default is rendered.

## What is specific to this build

| Observation | Why it does not transfer |
| --- | --- |
| Arc's `eth_fillTransaction` simulates without `from`, so a locally-signed write reverts `NotPayee()` | An Arc RPC quirk. Other chains do not drop the sender during fill |
| A flat 250k cap failed a 262,146-gas registration | Gas cost is contract- and chain-specific; only the *rule* (estimate per call, floor by measurement) transfers |
| 53 epochs is the purchase ceiling, so terms are capped at 742 mainnet days | Walrus-specific. The rule — do not promise a duration the storage layer cannot honour — does |
| `policyHash`/`policyVersion` are signed but not in calldata, so a defaulted zero hash yields `BadSignature` | Specific to this EIP-712 schema. The rule — reconstruct the signed struct from the verifier's source, never from memory — is general |
| A bytes32 id crossing a JS boundary was hashed twice | General hazard for typed ids, but the exact call sites are this console's |
| Seal's derived-key cache is per client instance | Seal-specific. The rule — one key scope per principal — is general |

## What failed

1. **D4 was live at two shipped heads.** The double-hashed id was reported fixed and the fix was not in the
   trees at `a1ba7f4` or `a8d821d`: `idBytes = keccak256(toBytes(id))` still hashed a 32-byte id. It was
   repaired in the merged head `702f57b` (`agreementIdBytes`), and the probe then passed. The failure is the
   sequence: two heads were shipped and reported complete while a known defect was still present.
2. **Seven green gates certified the tree anyway.** This is the strongest evidence that the gate stack measures
   the wrong thing for semantic regressions. It does not mean the gates are useless; it means their green is
   routinely over-read.
3. **The build scored 50.6 %, and the first flow a judge touches is blocked.** The harness measured that
   honestly: the published console shipped no party token, the hosted draft endpoint 500s on an empty Sui
   wallet, the mobile chain-state table overflows by 186 px, and axe reports one critical accessibility
   violation. The protocol core passed its hard checks; the product did not. A pitch that starts from "the
   protocol works" would be true and misleading.
4. **The decision ledger has no outcome or review field.** A decision whose evidence expires is not flagged,
   and guard citations are not checked by anything. The format is promising but unvalidated at six entries.
5. **The replay suite is fitted to known defects.** 6/6 measures testability of the six guards, not discovery
   power. It would not have found the 103 ms key-cache leak, which came from adversarial measurement.

## If another build copies this

1. Keep the five-field ledger, but add **outcome** and **review-by** columns. A decision without an outcome is
   a plan.
2. Write one behavioural probe for every defect as part of the fix, and run the mutation control in CI. A probe
   that has never failed is not evidence.
3. Treat audit green as a statement about code patterns. Pair it with at least one end-to-end scenario that
   exercises the deployed contract, however thin.
4. Make the safe path the default in every mode resolver, and make "unconfigured" an error — not a fallback.
5. Measure the three numbers that decide architecture before building on them: per-operation cost, cold-path
   latency, and the ceiling imposed by the storage or settlement layer.
6. Record the trust assumptions in the same place as the guarantees. "A single verifier oracle" is a design
   fact; a rubric criterion that only asks whether verification works will miss it.
