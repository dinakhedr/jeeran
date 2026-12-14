/**
 * Facts about the Zayed building that are not in the sheet, or that Dina
 * decided while the spec was written (Dec 2026). No personal data here:
 * names and phone numbers only ever come from the workbook at import time.
 */
export const zayed = {
  building: {
    nameAr: "عمارة زايد",
    nameEn: "Zayed building",
    // Set at import time so the payment link is not published with the code.
    instapayLink: process.env.ZAYED_INSTAPAY_LINK ?? null,
    // Fund balance before the first sheet's income and expenses.
    openingBalance: 380,
    openingDate: "2022-01-01",
    // The app tracks dues and arrears from here; earlier years are history.
    duesStart: "2026-01-01",
    flatsPerFloor: 4,
    floors: 5, // ground + 4
  },
  fee: {
    nameAr: "صيانة شهرية",
    nameEn: "Monthly maintenance",
    rates: [
      { amount: 100, unit: "quarter", from: "2022-01-01" },
      { amount: 50, unit: "month", from: "2024-01-01" },
      { amount: 100, unit: "quarter", from: "2025-01-01" },
      { amount: 50, unit: "month", from: "2027-01-01" },
    ],
  },
  // Flat credits that are not a payment in the ledger: the money was already
  // counted as income in an earlier year.
  credits: [
    { flat: 9, amount: 1400, on: "2022-12-01", reason: "Paid in advance by the owner in 2022, kept as the flat's credit" },
  ],
  // Payments the sheet marks with "+" beside the year's total.
  extraPaymentNote: "Paid in advance, kept as credit",
  // The closing balance Dina confirmed for the end of 2026. The sheet's own
  // carry-over from 2023 to 2024 drops 110 (fund 10 + flat 14's old credit 100),
  // so the import records the difference as a dated adjustment.
  confirmedBalance: { amount: 900, adjustmentOn: "2024-01-01", reason: "Difference between the 2023 closing and 2024 opening balances in the sheet" },
};

// Recurring expenses tracked month by month from `startsOn`. Older months stay
// as plain expenses (the rate was different then).
export const recurring = [
  { match: "تنظيف السلم", description: "أجر تنظيف السلم", category: "cleaning", unitAmount: 100, unit: "week" as const, defaultUnits: 4, payDay: null, startsOn: "2026-01-01" },
];

export const categories = [
  { key: "cleaning", ar: "نظافة", en: "Cleaning", match: ["تنظيف"] },
  { key: "electrical", ar: "كهرباء وإضاءة", en: "Electrical and lighting", match: ["لمب", "كشاف", "كهرب"] },
  { key: "plumbing", ar: "سباكة وصرف", en: "Plumbing and drains", match: ["صرف", "سباك"] },
  { key: "locks", ar: "أقفال ومفاتيح وبوابة", en: "Locks, keys and gate", match: ["كالون", "قفل", "أقفال", "مفاتيح", "نسخ", "البوابة"] },
  { key: "cameras", ar: "كاميرات وأمن", en: "Cameras and security", match: ["كاميرات"] },
  { key: "pest", ar: "مكافحة حشرات", en: "Pest control", match: ["حشرات"] },
  { key: "garden", ar: "حديقة", en: "Garden", match: ["زرع"] },
  { key: "other", ar: "أخرى", en: "Other", match: [] as string[] },
];

export function categoryFor(description: string): string {
  for (const c of categories) if (c.match.some((w) => description.includes(w))) return c.key;
  return "other";
}

export const FLOOR_NAMES = [
  { ar: "الأرضي", en: "Ground" },
  { ar: "الدور الأول", en: "1st floor" },
  { ar: "الدور الثاني", en: "2nd floor" },
  { ar: "الدور الثالث", en: "3rd floor" },
  { ar: "الدور الرابع", en: "4th floor" },
  { ar: "الدور الخامس", en: "5th floor" },
];
