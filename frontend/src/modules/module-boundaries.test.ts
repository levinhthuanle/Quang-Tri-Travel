import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Client components ("use client") must only use the client-safe entry point "@/modules/<name>/shared".
 * The server entry point "@/modules/<name>" may pull Prisma and server APIs into the browser bundle.
 * ESLint cannot see the "use client" directive, so this test enforces it.
 */
const SRC = join(process.cwd(), "src");

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listSourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const VALUE_IMPORT_FROM_SERVER_ENTRY = /^\s*import\s+(?!type\b)[^;]*?from\s+"@\/modules\/[a-z-]+"/gm;

describe("module boundaries", () => {
  it("client components never import a module's server entry point", () => {
    const offenders = listSourceFiles(SRC)
      .filter((file) => /^\s*["']use client["']/.test(readFileSync(file, "utf8")))
      .flatMap((file) => {
        const matches = readFileSync(file, "utf8").match(VALUE_IMPORT_FROM_SERVER_ENTRY) ?? [];
        return matches.map((line) => `${relative(SRC, file)}: ${line.trim()}`);
      });

    expect(offenders).toEqual([]);
  });

  it("every module exposes index.ts", () => {
    const modulesDir = join(SRC, "modules");
    const missing = readdirSync(modulesDir)
      .filter((name) => statSync(join(modulesDir, name)).isDirectory())
      .filter((name) => !readdirSync(join(modulesDir, name)).includes("index.ts"));

    expect(missing).toEqual([]);
  });
});
