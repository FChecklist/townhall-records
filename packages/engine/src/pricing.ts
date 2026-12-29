// Owner prices of 29 Dec 2026, three products. US$: Voter List 49; + Attendance + Meeting 59 (from a voter list: 10 more); + Attendance + Election 69 (20 more).
// Each further meeting on the same voter list is 10, each further election 20. India: Rs = US$ x 90. The country is chosen when the event is created and recorded in the log.
// PRICES is what one event is charged today (the full package). The app has no voter list purchase yet, so OWNER_PRICES_USD.upgrade and .further are not charged anywhere.
// Amounts are integers in the smallest unit (paise / cents).
export interface Price { amountMinor: number; currency: "INR" | "USD" }
export type EventKind = "meeting" | "election";

// The owner's whole price list in whole US$ (India: x 90). One row per thing that can be sold.
export const OWNER_PRICES_USD = {
  voterList: 49, meeting: 59, election: 69,
  upgrade: { meeting: 10, election: 20 },
  further: { meeting: 10, election: 20 },
} as const;
export const INR_PER_USD = 90;

export const PRICES: Record<"IN" | "WORLD", Record<EventKind, Price>> = {
  IN: { meeting: { amountMinor: 531_000, currency: "INR" }, election: { amountMinor: 621_000, currency: "INR" } },
  WORLD: { meeting: { amountMinor: 5_900, currency: "USD" }, election: { amountMinor: 6_900, currency: "USD" } },
};
export const priceFor = (kind: EventKind, country: string): Price => PRICES[country.toUpperCase() === "IN" ? "IN" : "WORLD"][kind];
export const isCountry = (c: unknown): c is string => typeof c === "string" && /^[A-Za-z]{2}$/.test(c);
export const formatPrice = (p: Price): string => `${p.currency === "USD" ? "USD " : "Rs "}${Math.floor(p.amountMinor / 100)}`;
