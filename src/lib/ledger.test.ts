import { describe, expect, it } from "vitest";
import { allocate, charges, lastOwedMonth, month, monthlyShareCents, openMonths, selectedCents, spreadCredit, suggestCredit, toggleThrough, type Rate } from "./ledger";

const rates: Rate[] = [
  { amount: 100, unit: "quarter", effectiveFrom: month(2025, 1) },
  { amount: 50, unit: "month", effectiveFrom: month(2027, 1) },
];

describe("monthly shares", () => {
  it("splits a quarter into 33.33 + 33.33 + 33.34", () => {
    const q = rates[0];
    expect([1, 2, 3].map((m) => monthlyShareCents(q, month(2026, m)))).toEqual([3333, 3333, 3334]);
  });
  it("keeps a monthly rate whole", () => {
    expect(monthlyShareCents(rates[1], month(2027, 5))).toBe(5000);
  });
});

describe("charges", () => {
  const base = { rates, payingStatuses: ["owner", "rented"] as const, from: month(2026, 1), to: month(2026, 12) };
  it("charges an occupied flat every month, 400 a year", () => {
    const c = charges({ ...base, payingStatuses: [...base.payingStatuses], statuses: [{ status: "rented", from: month(2026, 1) }], override: null });
    expect(c).toHaveLength(12);
    expect(c.reduce((s, x) => s + x.cents, 0)).toBe(40000);
  });
  it("does not charge an empty flat unless overridden", () => {
    const statuses = [{ status: "empty" as const, from: month(2026, 1) }];
    expect(charges({ ...base, payingStatuses: [...base.payingStatuses], statuses, override: null })).toHaveLength(0);
    expect(charges({ ...base, payingStatuses: [...base.payingStatuses], statuses, override: "always" })).toHaveLength(12);
  });
  it("uses the status on the 1st of each month", () => {
    const statuses = [
      { status: "empty" as const, from: month(2026, 1) },
      { status: "rented" as const, from: month(2026, 10) },
    ];
    const c = charges({ ...base, payingStatuses: [...base.payingStatuses], statuses, override: null });
    expect(c.map((x) => x.month)).toEqual([month(2026, 10), month(2026, 11), month(2026, 12)]);
  });
});

describe("allocate", () => {
  const year = charges({
    rates,
    payingStatuses: ["owner", "rented"],
    statuses: [{ status: "owner", from: month(2026, 1) }],
    override: null,
    from: month(2026, 1),
    to: month(2026, 12),
  });
  it("flat 1 in 2026: paid 100 of 400 owes 300, paid through March", () => {
    const a = allocate(year, 10000);
    expect(a.unpaidCents).toBe(30000);
    expect(a.paidThrough).toBe(month(2026, 3));
    expect(a.creditCents).toBe(0);
  });
  it("flat 2 in 2026: paid 600 of 400 keeps 200 credit", () => {
    const a = allocate(year, 60000);
    expect(a.unpaidCents).toBe(0);
    expect(a.creditCents).toBe(20000);
    expect(a.paidThrough).toBe(month(2026, 12));
  });
  it("nothing paid: nothing settled", () => {
    const a = allocate(year, 0);
    expect(a.paidThrough).toBeNull();
    expect(a.unpaidCents).toBe(40000);
  });
});

describe("record payment month picking", () => {
  const ms = [
    { month: month(2026, 1), dueCents: 3333, paidCents: 3333, charged: true },
    { month: month(2026, 2), dueCents: 3333, paidCents: 1000, charged: true },
    { month: month(2026, 3), dueCents: 3334, paidCents: 0, charged: true },
    { month: month(2026, 4), dueCents: 0, paidCents: 0, charged: false },
    { month: month(2026, 5), dueCents: 3333, paidCents: 0, charged: true },
  ];
  it("lists open months oldest first", () => {
    expect(openMonths(ms)).toEqual([month(2026, 2), month(2026, 3), month(2026, 5)]);
  });
  it("choosing a later month takes the earlier unpaid ones too", () => {
    const t = toggleThrough(ms, null, month(2026, 5));
    expect(t).toBe(month(2026, 5));
    expect(selectedCents(ms, t)).toBe(2333 + 3334 + 3333);
  });
  it("tapping the last chosen month steps back", () => {
    expect(toggleThrough(ms, month(2026, 5), month(2026, 5))).toBe(month(2026, 3));
    expect(toggleThrough(ms, month(2026, 2), month(2026, 2))).toBe(null);
  });
  it("ignores paid and uncharged months", () => {
    expect(toggleThrough(ms, month(2026, 3), month(2026, 1))).toBe(month(2026, 3));
    expect(toggleThrough(ms, month(2026, 3), month(2026, 4))).toBe(month(2026, 3));
  });
});

describe("lastOwedMonth", () => {
  it("owes this month from the 1st with no grace", () => {
    expect(lastOwedMonth("2026-12-01")).toBe(month(2026, 12));
  });
  it("waits for the due day and the grace period", () => {
    expect(lastOwedMonth("2026-12-09", 5, 5)).toBe(month(2026, 11));
    expect(lastOwedMonth("2026-12-10", 5, 5)).toBe(month(2026, 12));
  });
  it("a long grace reaches back more than one month", () => {
    expect(lastOwedMonth("2027-02-10", 1, 45)).toBe(month(2026, 12));
  });
});

describe("allocated credit", () => {
  // Three months of 2026 at 33.33/33.33/33.34, then 2027 at 50.
  const list = [
    { month: month(2026, 10), cents: 3333 },
    { month: month(2026, 11), cents: 3333 },
    { month: month(2026, 12), cents: 3334 },
    ...[1, 2, 3, 4, 5].map((m) => ({ month: month(2027, m), cents: 5000 })),
  ];
  const upTo = month(2026, 12);

  it("keeps extra money as credit instead of filling later months", () => {
    const a = allocate(list, 30000, { upTo });
    expect(a.creditCents).toBe(20000);
    expect(a.paidThrough).toBe(upTo);
  });
  it("puts allocated credit on its month and moves paid through on", () => {
    const a = allocate(list, 10000, { upTo, pinned: [1, 2, 3, 4].map((m) => ({ month: month(2027, m), cents: 5000 })) });
    expect(a.creditCents).toBe(0);
    expect(a.paidThrough).toBe(month(2027, 4));
  });
  it("leaves a gap when a month is skipped", () => {
    const a = allocate(list, 10000, { upTo, pinned: [{ month: month(2027, 3), cents: 5000 }] });
    expect(a.paidThrough).toBe(upTo);
    expect(a.months.find((m) => m.month === month(2027, 3))?.paidCents).toBe(5000);
  });
  it("gives back credit from a month that no longer needs it", () => {
    const a = allocate(list, 10000, { upTo, pinned: [{ month: month(2028, 1), cents: 5000 }] });
    expect(a.creditCents).toBe(5000);
  });
  it("fills later months that a payment was recorded for", () => {
    const a = allocate(list, 20000, { upTo, coveredThrough: month(2027, 1) });
    expect(a.creditCents).toBe(5000);
    expect(a.paidThrough).toBe(month(2027, 1));
  });
  it("spreads oldest first, with a part month at the end", () => {
    const options = list.slice(3);
    expect(suggestCredit(options, 12000)).toEqual([1, 2, 3].map((m) => month(2027, m)));
    expect(spreadCredit(options, 12000, [month(2027, 5), month(2027, 1), month(2027, 2)])?.map((x) => x.cents)).toEqual([5000, 5000, 2000]);
  });
  it("refuses a month without dues, or more months than the credit reaches", () => {
    expect(spreadCredit(list.slice(3), 20000, [month(2026, 12)])).toBeNull();
    expect(spreadCredit(list.slice(3), 5000, [month(2027, 1), month(2027, 2)])).toBeNull();
  });
});
