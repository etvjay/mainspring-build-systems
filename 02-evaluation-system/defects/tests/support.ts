import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** The checkout under test. The matrix runner repoints this at each mutant. */
export const TREE = process.env.MAINSPRING_DIR ?? join(import.meta.dirname, "../../../../mainspring");

export function source(relative: string): string {
  return readFileSync(join(TREE, relative), "utf8");
}

/** Import a module from the tree under test, so the probe exercises shipped code. */
export async function load(relative: string): Promise<Record<string, unknown>> {
  return (await import(/* @vite-ignore */ pathToFileURL(join(TREE, relative)).href)) as Record<string, unknown>;
}

/** Evaluate an expression lifted from the tree, with only its declared free variables bound. */
export function evaluate(expression: string, scope: Record<string, unknown>): unknown {
  const stripped = expression
    .replace(/:\s*(string|number|bigint|boolean)\b/g, "")
    .replace(/\bas\s+`0x\$\{string\}`/g, "")
    .replace(/\bas\s+Hex\b/g, "")
    .replace(/:\s*Hex\b/g, "")
    .replace(/\bas\s+const\b/g, "");
  const names = Object.keys(scope);
  // eslint-disable-next-line no-new-func
  const factory = new Function(...names, `return (${stripped});`);
  return factory(...names.map((name) => scope[name]));
}

export function extract(file: string, pattern: RegExp): string {
  const match = source(file).match(pattern);
  if (!match) throw new Error(`probe could not find ${pattern} in ${file}`);
  return match[1];
}
