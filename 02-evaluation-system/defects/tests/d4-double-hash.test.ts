import { keccak256, toBytes } from "viem";
import { expect, it } from "vitest";
import { evaluate, extract, source } from "./support";

/**
 * D4 — an already-bytes32 agreement id hashed a second time.
 * Every post-registration call must target the id the registry holds, so the console's
 * agreement-id helper must pass a 32-byte hex id through unchanged. The helper is
 * `agreementIdBytes` in the repaired tree and `idBytes` before the repair; the probe
 * follows whichever one the call sites use.
 */
it("D4: a bytes32 agreement id is passed through, not hashed again", () => {
  const registry = source("frontend/src/lib/chain/registry.ts");
  const repaired = registry.includes("export const agreementIdBytes");
  const expression = repaired
    ? extract("frontend/src/lib/chain/registry.ts", /export const agreementIdBytes =\s*([^;]+);/)
    : extract("frontend/src/lib/chain/registry.ts", /export const idBytes =\s*([^;]+);/);
  const helper = evaluate(expression, {
    keccak256,
    toBytes,
    BYTES32: /^0x[0-9a-fA-F]{64}$/,
  }) as (id: string) => string;

  const registered = "0x5972a5c9d3f57f0b2f6f1dd3a0a3ff1c5a2f6a3f9a1b2c3d4e5f60718293a4b5";
  expect(helper(registered)).toBe(registered);
  expect(helper("AGR-F515")).toBe(keccak256(toBytes("AGR-F515")));

  // No route may hand a raw agreement id to the free-form id helper.
  expect(registry).not.toMatch(/idBytes\(agreement\.id\)/);
});
