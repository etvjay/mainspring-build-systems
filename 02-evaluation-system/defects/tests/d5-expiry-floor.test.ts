import { RETENTION } from "@mainspring/shared";
import { expect, it } from "vitest";
import { load, source } from "./support";

/**
 * D5 — evidence expiry below the on-chain floor, and the unit error that hid it.
 * The floor must be agreementEnd + the dispute tail, and a millisecond value must be
 * refused before it reaches a uint64 the contract reads as seconds.
 */
it("D5: the floor is agreementEnd + the dispute tail, and milliseconds are refused", async () => {
  const retention = (await load("backend/src/evidence/retention.ts")) as {
    retentionFloorSeconds: (agreementEnd: number, tail?: number) => number;
    assertUnixSeconds: (value: number, field: string) => number;
  };

  expect(retention.retentionFloorSeconds(1_000_000)).toBe(1_000_000 + RETENTION.disputeTailSeconds);
  expect(retention.assertUnixSeconds(1_801_390_298, "evidenceExpiresAt")).toBe(1_801_390_298);
  expect(() => retention.assertUnixSeconds(1_801_390_298_642, "evidenceExpiresAt")).toThrow(/unix seconds/);

  expect(source("backend/src/index.ts")).toMatch(/retentionFloorSeconds\(agreement\.agreementEnd\)/);
  expect(source("backend/src/index.ts")).toMatch(/if \(evidenceExpiresAt < minExpiry\)/);
});
