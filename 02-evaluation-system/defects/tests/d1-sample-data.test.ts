import { expect, it } from "vitest";
import { load } from "./support";

/**
 * D1 — sample data rendered as live.
 * The shipped mode resolver must treat "unconfigured" as live-or-error, never as mock.
 */
it("D1: an unconfigured build resolves to the live API, not sample data", async () => {
  const { resolveApiMode } = (await load("frontend/src/config.ts")) as {
    resolveApiMode: (value: string | undefined) => string;
  };

  expect(resolveApiMode(undefined)).toBe("http");
  expect(resolveApiMode("")).toBe("http");
  expect(resolveApiMode("http")).toBe("http");
  expect(resolveApiMode("MOCK")).toBe("http");
  expect(resolveApiMode("mock")).toBe("mock");
});
