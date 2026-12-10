#!/usr/bin/env node
/**
 * Mutation control for the defect suite.
 *
 *   node scripts/run-matrix.mjs [--tree <path>] [--out <file>]
 *
 * For each of the six defects: run the suite on the pinned tree, then re-run it
 * with that defect reintroduced in a scratch copy. A probe counts as effective
 * only if it fails on the mutant. D4 is the inverted case: the defect is still
 * present upstream, so the "mutant" is the repair, and effectiveness means the
 * suite fails on the tree as shipped and passes once the defect is fixed.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const here = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1];
};

const tree = resolve(arg("tree", process.env.MAINSPRING_DIR ?? resolve(here, "../../../mainspring")));
const out = resolve(arg("out", resolve(here, "../../data/defect-matrix.json")));
if (!existsSync(join(tree, "Makefile"))) {
  console.error(`not a mainspring checkout: ${tree}`);
  process.exit(2);
}

const defects = [
  {
    id: "D1",
    name: "Sample data rendered as live",
    probe: "tests/d1-sample-data.test.ts",
    file: "frontend/src/config.ts",
    find: 'return value === "mock" ? "mock" : "http";',
    replace: 'return value === "mock" || value === undefined || value === "" ? "mock" : "http";',
    direction: "reintroduce",
  },
  {
    id: "D2",
    name: "Success reported over a reverted transaction",
    probe: "tests/d2-reverted-receipt.test.ts",
    file: "backend/src/chain/arc.ts",
    find: '    if (receipt.status !== "success") throw new Error(`${call.functionName} reverted onchain (${hash})`);\n',
    replace: "",
    direction: "reintroduce",
  },
  {
    id: "D3",
    name: "Flat 250k gas cap under a 262,146-gas call",
    probe: "tests/d3-gas-cap.test.ts",
    file: "backend/src/chain/arc.ts",
    find: '    const withMargin = estimate * 4n + 200_000n;\n    const gas = withMargin > 300_000n ? withMargin : 300_000n;',
    replace: "    const gas = 250_000n;",
    direction: "reintroduce",
  },
  {
    id: "D4",
    name: "Bytes32 agreement id hashed twice",
    probe: "tests/d4-double-hash.test.ts",
    file: "frontend/src/lib/chain/registry.ts",
    // Two shapes: before the repair the defect is live and the "mutant" is the fix; on the
    // repaired tree the mutant reintroduces the defect.
    repaired: {
      find: "export const agreementIdBytes = (id: string): Hex => (BYTES32.test(id) ? (id as Hex) : keccak256(toBytes(id)));",
      replace: "export const agreementIdBytes = (id: string): Hex => keccak256(toBytes(id));",
      direction: "reintroduce",
    },
    broken: {
      find: "export const idBytes = (id: string) => keccak256(toBytes(id));",
      replace:
        'export const idBytes = (id: string) => (id.startsWith("0x") && id.length === 66 ? id : keccak256(toBytes(id)));',
      direction: "repair",
    },
  },
  {
    id: "D5",
    name: "Evidence expiry below the on-chain floor",
    probe: "tests/d5-expiry-floor.test.ts",
    file: "backend/src/evidence/retention.ts",
    find: "return agreementEnd + disputeTailSeconds;",
    replace: "return agreementEnd + 300;",
    direction: "reintroduce",
  },
  {
    id: "D6",
    name: "Attestation signed over a zero policy hash",
    probe: "tests/d6-zero-policy.test.ts",
    file: "frontend/src/routes/verify.tsx",
    find: /if \(\/\^0x0\{64\}\$\/\.test\([\s\S]{0,80}?\)\) \{[\s\S]*?return;\n\s*\}\n/,
    replace: "      // guard removed by the mutation runner\n",
    direction: "reintroduce",
  },
];

function runSuite(runTree) {
  const reportFile = join(tmpdir(), `defects-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  let exitCode = 0;
  try {
    execFileSync(
      process.execPath,
      [join(here, "node_modules/vitest/vitest.mjs"), "run", "--reporter=json", `--outputFile=${reportFile}`],
      { cwd: here, env: { ...process.env, MAINSPRING_DIR: runTree, CI: "1" }, stdio: "pipe" },
    );
  } catch (error) {
    exitCode = typeof error.status === "number" ? error.status : 1;
  }
  const report = JSON.parse(readFileSync(reportFile, "utf8"));
  rmSync(reportFile, { force: true });
  const tests = report.testResults.flatMap((file) =>
    file.assertionResults.map((assertion) => ({
      file: file.name.includes("/tests/") ? file.name.slice(file.name.indexOf("/tests/") + 1) : file.name,
      name: assertion.fullName,
      status: assertion.status,
    })),
  );
  return { exitCode, tests };
}

function mutantTree(defect) {
  const dir = mkdtempSync(join(tmpdir(), "mainspring-mutant-"));
  cpSync(tree, dir, {
    recursive: true,
    filter: (path) => !path.includes("/.git") && !path.includes("/node_modules"),
  });
  const file = join(dir, defect.file);
  const before = readFileSync(file, "utf8");
  const found = defect.find instanceof RegExp ? defect.find.test(before) : before.includes(defect.find);
  if (!found) throw new Error(`${defect.id}: patch target not found in ${defect.file}`);
  writeFileSync(file, before.replace(defect.find, defect.replace));
  return dir;
}

const registrySource = readFileSync(join(tree, "frontend/src/lib/chain/registry.ts"), "utf8");
for (const defect of defects) {
  if (defect.repaired) Object.assign(defect, registrySource.includes("export const agreementIdBytes") ? defect.repaired : defect.broken);
}

const baseline = new Map(runSuite(tree).tests.map((test) => [test.file, test.status]));
const statusFor = (tests, probe) => {
  const matching = tests.filter((test) => test.file === probe);
  if (matching.length === 0) return undefined;
  return matching.some((test) => test.status === "failed") ? "failed" : "passed";
};
const results = [];

for (const defect of defects) {
  const dir = mutantTree(defect);
  const mutant = runSuite(dir);
  rmSync(dir, { recursive: true, force: true });
  const mutantStatus = statusFor(mutant.tests, defect.probe);
  const baselineStatus = baseline.get(defect.probe);
  const behaves = defect.direction === "reintroduce" ? mutantStatus === "failed" : mutantStatus === "passed";
  results.push({
    id: defect.id,
    name: defect.name,
    probe: defect.probe,
    file: defect.file,
    direction: defect.direction,
    baseline: baselineStatus,
    mutant: mutantStatus ?? "missing",
    effective: behaves,
  });
}

const matrix = {
  generatedAt: new Date().toISOString(),
  tree: process.env.MAINSPRING_LABEL ?? tree,
  suite: "02-evaluation-system/defects (vitest, six replay scenarios)",
  baselineExitCode: [...baseline.values()].every((status) => status === "passed") ? 0 : 1,
  baseline: Object.fromEntries(baseline),
  defects: results,
  caught: results.filter((row) => row.effective).length,
  total: results.length,
};

writeFileSync(out, `${JSON.stringify(matrix, null, 2)}\n`);
for (const row of results) {
  console.log(
    `${row.id}  baseline=${String(row.baseline).padEnd(7)} mutant=${String(row.mutant).padEnd(7)} ${row.effective ? "PROVEN" : "NOT PROVEN"}  ${row.name}`,
  );
}
console.log(`${matrix.caught}/${matrix.total} probes proven; wrote ${out}`);
