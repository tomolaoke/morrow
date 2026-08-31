/**
 * Currency formatting.
 *
 * Every place in the UI that renders money goes through here, so a currency
 * is never hand-formatted with a hardcoded symbol.
 *
 * IMPORTANT: this does not convert between currencies. A commitment's amount
 * is displayed in whatever currency the AI extracted from the source
 * document — Morrow does not invent an exchange rate. The user's currency
 * *preference* controls the default for the app's own chrome (empty states,
 * placeholders) and is where a real conversion layer would plug in later,
 * were a live exchange-rate source ever added.
 */

import { DEFAULT_CURRENCY, type CurrencyCode, isSupportedCurrency } from "./types";

export type Money = { value: number; currency: string };

/**
 * Formats a specific amount in its own currency.
 *
 * Falls back to a plain number with the raw currency string when it is not a
 * valid ISO 4217 code (Intl throws on unknown codes), rather than crashing or
 * silently dropping the currency the source document actually stated.
 */
export function formatMoney(money: Money | undefined | null): string | null {
  if (!money) return null;
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: money.currency,
      maximumFractionDigits: 2,
    }).format(money.value);
  } catch {
    return `${money.currency} ${money.value.toLocaleString("en")}`;
  }
}

/** The currency symbol alone, e.g. "$", "€", "₦". Falls back to the code. */
export function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0);
    return parts.find((p) => p.type === "currency")?.value ?? currency;
  } catch {
    return currency;
  }
}

export function resolveCurrencyPreference(value: string | undefined | null): CurrencyCode {
  return value && isSupportedCurrency(value) ? value : DEFAULT_CURRENCY;
}
