/**
 * Supported display currencies.
 *
 * Morrow is a global product. This is the single source of truth for which
 * currencies the UI offers — nothing else should hardcode a currency list.
 */

export const SUPPORTED_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "NGN",
  "CAD",
  "AUD",
  "INR",
  "JPY",
  "ZAR",
  "KES",
  "GHS",
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const DEFAULT_CURRENCY: CurrencyCode = "USD";

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  USD: "US Dollar",
  EUR: "Euro",
  GBP: "British Pound",
  NGN: "Nigerian Naira",
  CAD: "Canadian Dollar",
  AUD: "Australian Dollar",
  INR: "Indian Rupee",
  JPY: "Japanese Yen",
  ZAR: "South African Rand",
  KES: "Kenyan Shilling",
  GHS: "Ghanaian Cedi",
};

export function isSupportedCurrency(value: string): value is CurrencyCode {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}
