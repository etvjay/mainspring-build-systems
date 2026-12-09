# Decision ledger

Append-only. One entry per consequential decision. Written when the decision is made, not after the outcome is known.
Fields: date · decision · evidence it rested on · reversal cost · guard it created.

---

## 2026-12-09 · Product is a protocol, not an application
- **Decision:** Mainspring is the Reactive Event Protocol; milestone agreements are application #1. Contract takes policy as data.
- **Evidence:** spec v0.2 §1 and §5 ("common interface for all future applications, including SLAs, invoices").
- **Reversal cost:** high — contract shape and every UI assumption.
- **Guard:** a forge test settling three different policies from one deployment. No feature counts as done until that test still passes.

## 2026-12-09 · EIP-712 domain is a frozen protocol identifier
- **Decision:** domain stays `ReactiveEventProtocol` v1 although the product is Mainspring. Contract and product names may differ; the domain may not.
- **Evidence:** spec §7 fixes the domain; an already-deployed contract used the wrong name and could never match the client.
- **Reversal cost:** medium — a redeploy plus invalidating the digest fixture.
- **Guard:** a pinned digest fixture on both sides, computed independently of the SDK. A mismatch fails two tests instead of shipping.

## 2026-12-09 · One Seal policy package, per-agreement policy objects
- **Decision:** never a package per agreement. Never a shared SealClient across principals.
- **Evidence:** measured 1.03 SUI per Move package publish vs $0.004 storage per agreement; measured cross-principal decrypt through a cached key (103 ms for a non-member).
- **Reversal cost:** high — privacy claim.
- **Guard:** one-client-per-principal enforced by construction, plus a decrypt-as-A-then-B regression test.

## 2026-12-09 · Retention capped at 53 epochs, no renewal cron
- **Decision:** terms capped at 53 epochs (~742 days), enforced on chain with an expiry-versus-dispute-tail check. No keeper.
- **Evidence:** 53 epochs is the hard ceiling per purchase; spec §10 forbids scheduled execution.
- **Reversal cost:** low for MVP, high for any long-lived agreement.
- **Guard:** contract reverts on out-of-range term. Renewal documented as a protocol extension, never implied to exist.

## 2026-12-09 · Both seeded agreements settle to PAID through the console
- **Decision:** demo is real end to end - UI -> API -> Arc registry, evidence on Walrus, receipts indexed.
- **Evidence:** agreement 0x6bb4…6d62 stages 0 and 1 at state 4 (PAID); invoice 0x9ba4…1f09 stage 0 PAID; /api/receipts count 4 at head 0xdc5d63f0…e6a7; gas 31k openStage, 85-102k submitEvidence.
- **Open gap:** all writes were relayer-signed, so parties were not authorizing their own transactions. Being closed by moving client/contractor writes to their own wallets, keeping only the verifier's attestation server-side.
- **Guard:** a run holding only the client key must fail to attest. If it can attest, the security model is broken.

## 2026-12-09 · Morse is v2, not MVP
- **Decision:** do not integrate Morse (decentralized CMS on Sui+Walrus) before submission. Roadmap: replace the bespoke Seal policy + blob writer with Morse recipient files, and make policy documents revisioned entries so policyVersion is auditable.
- **Evidence:** Morse publishes publications/collections/entries/revisions with OwnerCap/PublisherCap and per-recipient encrypted files - a 1:1 match for milestone evidence. It has no execution or trigger semantics, so it cannot carry the reactive half.
- **Reversal cost:** low now, medium later (attestation commits one evidenceHash, so adoption needs a manifest commitment over {publication, collection, entry, revision}).
- **Guard:** the submission must describe Morse as roadmap in one sentence, never as a shipped capability.
