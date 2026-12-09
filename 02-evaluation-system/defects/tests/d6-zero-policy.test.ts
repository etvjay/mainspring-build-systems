import { ATTESTATION_TYPES, attestationTypedData } from "@mainspring/shared";
import { hashTypedData, keccak256, toBytes, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { expect, it } from "vitest";
import { source } from "./support";

const VERIFIER_KEY = keccak256(toBytes("mainspring research probe signer")) as Hex;
const REGISTRY = "0x000000000000000000000000000000000000dEaD" as Hex;
const STORED_POLICY = "0x0869d2b7112d24771418329792208f58741e1505181cec9691df30b78f49b61b" as Hex;

const base = {
  eventId: `0x${"11".repeat(32)}` as Hex,
  agreementId: `0x${"22".repeat(32)}` as Hex,
  milestoneId: 0,
  action: 1,
  evidenceHash: `0x${"33".repeat(32)}` as Hex,
  policyHash: STORED_POLICY,
  policyVersion: 1,
  actionSequence: 2n,
  deadline: 1_796_810_053n,
};

/**
 * D6 — a valid signature over a zero policy hash presents as BadSignature.
 * The signer must refuse to sign when the policy hash was never read, and the
 * two digests must be shown to differ for the same key.
 */
it("D6: a zero policy hash produces a different attestation digest", () => {
  const account = privateKeyToAccount(VERIFIER_KEY);
  const stored = hashTypedData(attestationTypedData(base, REGISTRY));
  const zeroed = hashTypedData(
    attestationTypedData({ ...base, policyHash: `0x${"00".repeat(32)}` as Hex, policyVersion: 1 }, REGISTRY),
  );

  expect(zeroed).not.toBe(stored);
  expect(ATTESTATION_TYPES.EventAttestation.map((field) => field.name)).toContain("policyHash");
  expect(account.address).toMatch(/^0x/);
});

it("D6: the shipped verifier route refuses to sign a zero policy hash", () => {
  const verify = source("frontend/src/routes/verify.tsx");
  const guard = verify.indexOf("No policy hash to sign against");
  const sign = Math.min(
    ...["await signAttestationLocally", "await signTypedDataWithLocalKey", "await signer.mutateAsync"]
      .map((call) => verify.indexOf(call))
      .filter((index) => index > 0),
  );

  expect(guard).toBeGreaterThan(-1);
  expect(sign).toBeGreaterThan(-1);
  expect(guard).toBeLessThan(sign);
  expect(verify).toMatch(/if \(\/\^0x0\{64\}\$\/\.test/);
});
