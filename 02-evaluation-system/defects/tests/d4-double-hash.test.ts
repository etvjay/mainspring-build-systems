import { keccak256, toBytes } from "viem";
import { expect, it } from "vitest";
import { evaluate, extract } from "./support";

/**
 * D4 — an already-bytes32 agreement id hashed a second time.
 * Every post-registration call must target the id the registry holds, so the
 * console's id helper must pass a 32-byte hex id through unchanged.
 */
it("D4: idBytes leaves an already-bytes32 agreement id unchanged", () => {
  const expression = extract(
    "frontend/src/lib/chain/registry.ts",
    /export const idBytes =\s*([^;]+);/,
  );
  const idBytes = evaluate(expression, { keccak256, toBytes }) as (id: string) => string;

  const registered = "0x5972a5c9d3f57f0b2f6f1dd3a0a3ff1c5a2f6a3f9a1b2c3d4e5f60718293a4b5";
  expect(idBytes(registered)).toBe(registered);

  // A non-hex application id (the offline demo) is still hashed into bytes32.
  expect(idBytes("agr-demo")).toBe(keccak256(toBytes("agr-demo")));
});
