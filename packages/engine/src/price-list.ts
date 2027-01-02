// The owner's whole price list (29 Dec 2026) in whole US$; India is the same x 90. One entry per thing that can be sold.
// Kept apart from pricing.ts, which is bundled into the record verifier: nothing here is charged yet.
export const OWNER_PRICES_USD = {
  voterList: 49, meeting: 59, election: 69,
  upgrade: { meeting: 10, election: 20 },
  further: { meeting: 10, election: 20 },
} as const;
export const INR_PER_USD = 90;
