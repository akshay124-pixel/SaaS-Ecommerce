/**
 * Money is always represented as integer minor units (paise for INR).
 * Never use floating point for stored or computed monetary values.
 */
export type Minor = number;

export function assertMinor(v: number, label = "amount"): Minor {
  if (!Number.isSafeInteger(v)) throw new Error(`${label} must be an integer number of minor units`);
  return v;
}

/** Parses a user-entered decimal string such as "1,299.50" into minor units (2 decimals). */
export function parseMajor(input: string | number): Minor {
  const s = String(input).trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error("Invalid amount");
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

export function toMajorString(minor: Minor): string {
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

const formatters = new Map<string, Intl.NumberFormat>();
export function formatMoney(minor: Minor, currency = "INR", locale = "en-IN"): string {
  const key = `${currency}|${locale}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    formatters.set(key, f);
  }
  return f.format(minor / 100);
}

/** Percentage stored in basis points (1% = 100 bp). Rounds half up to nearest minor unit. */
export function percentOf(amount: Minor, basisPoints: number): Minor {
  return Math.floor((amount * basisPoints + 5000) / 10000);
}

export function sum(values: Minor[]): Minor {
  return values.reduce((a, b) => a + b, 0);
}

export function clampMinor(v: Minor, min: Minor, max: Minor): Minor {
  return Math.min(Math.max(v, min), max);
}

export function discountPercent(mrp: Minor, price: Minor): number {
  if (!mrp || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}
