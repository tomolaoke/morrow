import { describe, expect, it } from "vitest";
import {
  currencySymbol,
  formatMoney,
  resolveCurrencyPreference,
} from "@/lib/currency/format";
import { DEFAULT_CURRENCY, isSupportedCurrency, SUPPORTED_CURRENCIES } from "@/lib/currency/types";

describe("formatMoney", () => {
  it("formats a valid ISO currency", () => {
    expect(formatMoney({ value: 1200, currency: "USD" })).toContain("1,200");
  });

  it("returns null for no amount", () => {
    expect(formatMoney(undefined)).toBeNull();
    expect(formatMoney(null)).toBeNull();
  });

  it("falls back rather than throwing on a non-ISO currency", () => {
    expect(formatMoney({ value: 500, currency: "credits" })).toBe("credits 500");
  });

  it("never hardcodes a specific currency — USD, EUR and NGN all format correctly", () => {
    expect(formatMoney({ value: 10, currency: "USD" })).toMatch(/\$|USD/);
    expect(formatMoney({ value: 10, currency: "EUR" })).toMatch(/€|EUR/);
    expect(formatMoney({ value: 10, currency: "NGN" })).toMatch(/₦|NGN/);
  });
});

describe("currencySymbol", () => {
  it("returns the narrow symbol for known currencies", () => {
    expect(currencySymbol("USD")).toBe("$");
  });

  it("falls back to the code for something Intl cannot resolve", () => {
    expect(currencySymbol("not-a-code")).toBe("not-a-code");
  });
});

describe("resolveCurrencyPreference", () => {
  it("defaults to USD, not any specific country's currency", () => {
    expect(DEFAULT_CURRENCY).toBe("USD");
    expect(resolveCurrencyPreference(undefined)).toBe("USD");
    expect(resolveCurrencyPreference(null)).toBe("USD");
  });

  it("accepts any supported currency", () => {
    expect(resolveCurrencyPreference("NGN")).toBe("NGN");
    expect(resolveCurrencyPreference("JPY")).toBe("JPY");
  });

  it("falls back to the default for an unsupported value", () => {
    expect(resolveCurrencyPreference("XXX")).toBe("USD");
  });
});

describe("SUPPORTED_CURRENCIES", () => {
  it("is a real list users can choose from, not a single hardcoded currency", () => {
    expect(SUPPORTED_CURRENCIES.length).toBeGreaterThan(5);
    expect(isSupportedCurrency("USD")).toBe(true);
    expect(isSupportedCurrency("NGN")).toBe(true);
    expect(isSupportedCurrency("nope")).toBe(false);
  });
});
