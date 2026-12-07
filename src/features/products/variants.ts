/**
 * Variant option handling. Options are merchant-defined (Size/Color, Storage/Color,
 * Material/Finish…) so nothing here is category-specific.
 */
export const MAX_OPTIONS = 3;
export const MAX_VALUES_PER_OPTION = 20;
export const MAX_VARIANTS = 100;

export type ProductOption = { name: string; values: string[] };

export function normalizeOptions(options: ProductOption[]): ProductOption[] {
  const seen = new Set<string>();
  const out: ProductOption[] = [];
  for (const o of options) {
    const name = o.name.trim().slice(0, 40);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const vals: string[] = [];
    const vs = new Set<string>();
    for (const v of o.values) {
      const t = v.trim().slice(0, 40);
      if (t && !vs.has(t.toLowerCase())) {
        vs.add(t.toLowerCase());
        vals.push(t);
      }
    }
    if (vals.length) out.push({ name, values: vals.slice(0, MAX_VALUES_PER_OPTION) });
  }
  return out.slice(0, MAX_OPTIONS);
}

export function combinationCount(options: ProductOption[]): number {
  return options.reduce((n, o) => n * Math.max(1, o.values.length), 1);
}

/** Cartesian product of option values, ordered by option position. */
export function generateCombinations(options: ProductOption[]): string[][] {
  if (!options.length) return [[]];
  if (combinationCount(options) > MAX_VARIANTS) {
    throw new Error(`Too many variants (${combinationCount(options)}). The limit is ${MAX_VARIANTS}.`);
  }
  return options.reduce<string[][]>((acc, o) => acc.flatMap((combo) => o.values.map((v) => [...combo, v])), [[]]);
}

export function optionKey(values: string[]): string {
  return values.length ? values.map((v) => v.trim().toLowerCase()).join("|") : "__default__";
}

export function variantTitle(values: string[]): string {
  return values.length ? values.join(" / ") : "Default";
}
