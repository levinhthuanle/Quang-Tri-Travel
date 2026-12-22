/**
 * i18n catalog checks (spec 001 SC-001/SC-002, tasks T031). TypeScript already guarantees that every key used in
 * code exists in the Vietnamese catalog; this script covers what types cannot see:
 *   - every vi namespace file has an en counterpart, and en has no keys that vi lacks (stale keys)
 *   - no empty Vietnamese strings
 *   - ICU placeholders ({name}, {count, plural, ...}) match between vi and en
 *   - missing English keys: reported; `--strict` turns them into errors (run before release)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Catalog = Record<string, unknown>;
const ROOT = join(process.cwd(), "messages");
const strict = process.argv.includes("--strict");

function flatten(value: unknown, prefix = "", out = new Map<string, string>()) {
  if (typeof value === "string") out.set(prefix, value);
  else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as Catalog)) flatten(child, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

/** Top-level ICU argument names, e.g. "{count, plural, one {# x}}" -> ["count"]. */
function placeholders(message: string) {
  const names = new Set<string>();
  let depth = 0;
  for (let index = 0; index < message.length; index += 1) {
    const char = message[index];
    if (char === "{") {
      if (depth === 0) {
        const match = /^\{\s*([A-Za-z_][\w]*)/.exec(message.slice(index));
        if (match) names.add(match[1]);
      }
      depth += 1;
    } else if (char === "}") depth = Math.max(0, depth - 1);
  }
  return [...names].sort().join(",");
}

const load = (locale: string, file: string) => JSON.parse(readFileSync(join(ROOT, locale, file), "utf8")) as Catalog;

const errors: string[] = [];
const warnings: string[] = [];
const viFiles = readdirSync(join(ROOT, "vi")).filter((file) => file.endsWith(".json"));
const enFiles = new Set(readdirSync(join(ROOT, "en")).filter((file) => file.endsWith(".json")));
let viCount = 0;
let enCount = 0;

for (const file of viFiles) {
  const ns = file.replace(/\.json$/, "");
  const vi = flatten(load("vi", file));
  viCount += vi.size;
  if (!enFiles.has(file)) {
    errors.push(`messages/en/${file} is missing`);
    continue;
  }
  const en = flatten(load("en", file));
  enCount += en.size;

  for (const [key, value] of vi) {
    if (!value.trim()) errors.push(`vi ${ns}.${key} is empty`);
    const translated = en.get(key);
    if (translated === undefined || !translated.trim()) {
      (strict ? errors : warnings).push(`en ${ns}.${key} is not translated`);
    } else if (placeholders(value) !== placeholders(translated)) {
      errors.push(`${ns}.${key}: placeholders differ (vi: {${placeholders(value)}} / en: {${placeholders(translated)}})`);
    }
  }
  for (const key of en.keys()) if (!vi.has(key)) errors.push(`en ${ns}.${key} has no Vietnamese source (stale key)`);
}
for (const file of enFiles) if (!viFiles.includes(file)) errors.push(`messages/en/${file} has no Vietnamese catalog`);

for (const warning of warnings) console.warn(`WARN ${warning}`);
for (const error of errors) console.error(`FAIL ${error}`);
console.log(`${viFiles.length} namespaces · ${viCount} vi messages · ${enCount} en messages · ${warnings.length} warning(s) · ${errors.length} error(s)`);
process.exit(errors.length > 0 ? 1 : 0);
