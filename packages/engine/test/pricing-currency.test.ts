// Project: P06 Townhall. Purpose: a price is never shown in the wrong currency.
// India pays Rs (INR); every other country pays US$ (USD). Tables must never mix them.
// Added 17 Dec 2026 for registry row T23 (Rs and US$ kept separate).
import { describe, expect, test } from "bun:test";
import { PRICES, formatPrice, priceFor } from "../src/pricing";
import { INR_PER_USD, OWNER_PRICES_USD } from "../src/price-list";

describe("currency separation (T23)", () => {
  test("India is always Rs (INR) for every event kind", () => {
    for (const kind of ["meeting", "election"] as const) {
      expect(priceFor(kind, "IN").currency).toBe("INR");
      expect(priceFor(kind, "in").currency).toBe("INR");
    }
  });

  test("every other country is always US$ (USD) for every event kind", () => {
    for (const kind of ["meeting", "election"] as const) {
      for (const c of ["US", "GB", "AE", "SG", "ZZ"]) {
        expect(priceFor(kind, c).currency).toBe("USD");
      }
    }
  });

  test("the IN table holds only INR and the WORLD table holds only USD", () => {
    for (const kind of ["meeting", "election"] as const) {
      expect(PRICES.IN[kind].currency).toBe("INR");
      expect(PRICES.WORLD[kind].currency).toBe("USD");
    }
  });

  test("a shown price carries its own currency label and never the other one", () => {
    for (const kind of ["meeting", "election"] as const) {
      const inr = formatPrice(priceFor(kind, "IN"));
      const usd = formatPrice(priceFor(kind, "US"));
      expect(inr.startsWith("Rs ")).toBe(true);
      expect(inr.includes("US$") || inr.includes("USD")).toBe(false);
      expect(usd.startsWith("USD ")).toBe(true);
      expect(usd.includes("Rs")).toBe(false);
    }
  });
});

describe("the owner's price list (29 Dec 2026)", () => {
  test("three products; upgrade and further-event prices; India is US$ x 90", () => {
    expect(OWNER_PRICES_USD).toEqual({ voterList: 49, meeting: 59, election: 69, upgrade: { meeting: 10, election: 20 }, further: { meeting: 10, election: 20 } });
    expect(INR_PER_USD).toBe(90);
    for (const kind of ["meeting", "election"] as const) {
      expect(PRICES.WORLD[kind].amountMinor).toBe(OWNER_PRICES_USD[kind] * 100);
      expect(PRICES.IN[kind].amountMinor).toBe(OWNER_PRICES_USD[kind] * INR_PER_USD * 100);
      expect(OWNER_PRICES_USD[kind] - OWNER_PRICES_USD.voterList).toBe(OWNER_PRICES_USD.upgrade[kind]);
    }
  });
});
