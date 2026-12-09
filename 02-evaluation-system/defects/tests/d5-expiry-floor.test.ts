import { RETENTION } from "@mainspring/shared";
import { expect, it } from "vitest";
import { evaluate, extract, source } from "./support";

/**
 * D5 — evidence expiry submitted below the on-chain floor.
 * The service must reject a retention window shorter than agreement end + the
 * dispute tail, and the floor must come from the contract's constant, not a literal.
 */
it("D5: the evidence floor is agreementEnd + the 30-day dispute tail", () => {
  const arithmetic = extract(
    "backend/src/index.ts",
    /const minExpiry =\s*([^;]+);/,
  );
  const scope = {
    BigInt,
    agreement: { agreementEnd: 1_000_000 },
    config: { limits: { disputeTailSeconds: RETENTION.disputeTailSeconds } },
  };
  const minExpiry = evaluate(arithmetic, scope) as bigint;

  expect(minExpiry).toBe(1_000_000n + BigInt(RETENTION.disputeTailSeconds));
  expect(minExpiry).toBeGreaterThan(1_000_000n + 300n); // the reported 5-minute tail fails the floor

  const body = source("backend/src/index.ts");
  expect(body).toMatch(/if \(evidenceExpiresAt < minExpiry\)/);
  expect(body).toMatch(/retention shorter than agreement end \+ dispute tail/);
});
