import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

/**
 * The suite runs against a checkout of the Mainspring repository, not a copy of its
 * logic. `MAINSPRING_DIR` names the tree; the matrix runner points it at a mutant
 * for each defect.
 */
const tree = process.env.MAINSPRING_DIR ?? resolve(import.meta.dirname, "../..", "mainspring");

export default defineConfig({
  resolve: {
    alias: {
      "@mainspring/shared": resolve(tree, "packages/shared/src/index.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 20_000,
  },
});
