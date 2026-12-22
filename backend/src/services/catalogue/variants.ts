import { createHash } from "node:crypto";

export function catalogueCombinationKey(selections: readonly { attribute: string; value: string }[]) {
  const unique = new Map<string, string>();
  for (const { attribute, value } of selections) {
    const key = attribute.trim().toLowerCase();
    const choice = value.trim().toLowerCase();
    if (!key || !choice || unique.has(key)) throw new Error("Each variation attribute must have exactly one value.");
    unique.set(key, choice);
  }
  return createHash("sha256").update(JSON.stringify([...unique].sort(([a], [b]) => a.localeCompare(b, "en")))).digest("hex");
}
