/**
 * Integer-cent currency arithmetic utilities to eliminate IEEE-754
 * floating-point precision drift across budget allocations and per-guest math.
 */

export type SupportedCurrency = "USD" | "INR" | "EUR" | "GBP";

const CURRENCY_LOCALES: Record<SupportedCurrency, string> = {
  USD: "en-US",
  INR: "en-IN",
  EUR: "de-DE",
  GBP: "en-GB",
};

const FORMATTER_CACHE = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(
  currency: SupportedCurrency,
  hasFractionalCents: boolean
): Intl.NumberFormat {
  const key = `${currency}:${hasFractionalCents ? "2" : "0"}`;
  let formatter = FORMATTER_CACHE.get(key);
  if (!formatter) {
    const locale = CURRENCY_LOCALES[currency] ?? "en-US";
    formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: hasFractionalCents ? 2 : 0,
      maximumFractionDigits: 2,
    });
    FORMATTER_CACHE.set(key, formatter);
  }
  return formatter;
}

/** Converts a decimal currency amount into exact integer cents. */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new RangeError("Currency amount must be a finite number.");
  }
  return Math.round(amount * 100);
}

/** Converts integer cents back to a standard 2-decimal currency number. */
export function fromCents(cents: number): number {
  if (!Number.isFinite(cents)) {
    throw new RangeError("Cents value must be a finite number.");
  }
  return Math.round(cents) / 100;
}

/**
 * Formats integer cents as a localized currency string using cached Intl.NumberFormat instances.
 */
export function formatCurrency(
  cents: number,
  currency: SupportedCurrency = "USD"
): string {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  return getCurrencyFormatter(currency, safeCents % 100 !== 0).format(
    safeCents / 100
  );
}

/**
 * Computes cost per guest in integer cents using floor/round semantics
 * while preserving exact remainder visibility.
 */
export function calculateCostPerGuestCents(
  totalBudgetCents: number,
  guestCount: number
): number {
  if (!Number.isInteger(guestCount) || guestCount <= 0) {
    throw new RangeError("Guest count must be a positive integer.");
  }
  if (!Number.isFinite(totalBudgetCents) || totalBudgetCents < 0) {
    throw new RangeError("Total budget cents must be non-negative.");
  }
  return Math.round(totalBudgetCents / guestCount);
}

/**
 * Allocates a total budget in integer cents across weighted categories
 * using the largest-remainder method so the sum never exceeds totalCents
 * and equals totalCents * (sum of percentages / 100) cleanly.
 */
export function allocateCentsByPercentages(
  totalCents: number,
  weights: number[]
): number[] {
  if (weights.length === 0) return [];
  if (!Number.isFinite(totalCents) || totalCents < 0) {
    throw new RangeError("Total cents must be non-negative.");
  }

  const sanitized = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = sanitized.reduce((acc, w) => acc + w, 0);
  if (weightSum <= 0) {
    return weights.map(() => 0);
  }

  // Cap effective target ratio at 100% if weights sum over 100, or use exact sum <= 100
  const targetTotalCents =
    weightSum > 100
      ? Math.round(totalCents)
      : Math.round((totalCents * weightSum) / 100);

  const exactShares = sanitized.map((w) => (targetTotalCents * w) / weightSum);
  const floored = exactShares.map((s) => Math.floor(s));
  let remainder = targetTotalCents - floored.reduce((acc, v) => acc + v, 0);

  const indexedRemainders = exactShares
    .map((exact, idx) => ({ idx, rem: exact - floored[idx] }))
    .sort((a, b) => b.rem - a.rem);

  let pointer = 0;
  while (remainder > 0 && indexedRemainders.length > 0) {
    const targetIdx = indexedRemainders[pointer % indexedRemainders.length].idx;
    floored[targetIdx] += 1;
    remainder -= 1;
    pointer += 1;
  }

  return floored;
}
