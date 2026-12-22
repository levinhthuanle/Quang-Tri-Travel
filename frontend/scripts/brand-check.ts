/**
 * Fails when the legacy brand ("Tastetrail" / "FoodTour") is still visible in UI code, messages or metadata
 * (spec 001 SC-004). Specs, docs and migrations are history and are not scanned.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = ["src", "messages", "public"];
// Legacy brand markers. The Prisma model "FoodTour" and its helpers are domain names (renamed to Itinerary in feature 004),
// not branding, so they are intentionally not matched.
const PATTERN = /tastetrail|foodtour_session|foodtour\.demo|FoodTour (Admin|User|Moderator)/i;
const TEXT_FILE = /\.(tsx?|json|css|md|svg|txt|webmanifest)$/;
// Intentional, documented exceptions (path relative to repo root).
const ALLOW = new Set(["scripts/brand-check.ts"]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const hits: string[] = [];
for (const root of ROOTS) {
  for (const file of walk(join(process.cwd(), root))) {
    const rel = relative(process.cwd(), file);
    if (ALLOW.has(rel)) continue;
    if (PATTERN.test(rel)) hits.push(`${rel} (file name)`);
    if (!TEXT_FILE.test(file)) continue;
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        if (PATTERN.test(line)) hits.push(`${rel}:${index + 1}: ${line.trim().slice(0, 120)}`);
      });
  }
}

for (const hit of hits) console.error(`FAIL ${hit}`);
console.log(hits.length === 0 ? "Brand check passed." : `${hits.length} legacy brand reference(s) found.`);
process.exit(hits.length > 0 ? 1 : 0);
