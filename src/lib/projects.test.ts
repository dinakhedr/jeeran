import { describe, expect, it } from "vitest";
import { month } from "./ledger";
import { dueBy, nextInstalment, schedule, shares } from "./projects";

describe("project shares", () => {
  it("splits evenly and keeps every cent", () => {
    const s = shares(2_400_000, Array.from({ length: 20 }, (_, i) => i + 1));
    expect(s.get(1)).toBe(120_000);
    expect([...s.values()].reduce((a, b) => a + b, 0)).toBe(2_400_000);
    const odd = shares(1000, [7, 3, 5]);
    expect([...odd.values()].reduce((a, b) => a + b, 0)).toBe(1000);
    expect(odd.get(3)).toBe(334);
    expect(odd.get(7)).toBe(333);
  });
  it("makes instalments that add up", () => {
    const plan = schedule(120_000, 4, month(2027, 1));
    expect(plan.map((p) => p.cents)).toEqual([30_000, 30_000, 30_000, 30_000]);
    expect(plan[3].month).toBe(month(2027, 4));
    const odd = schedule(100_000, 3, month(2027, 11));
    expect(odd.reduce((s, p) => s + p.cents, 0)).toBe(100_000);
    expect(odd[2].month).toBe(month(2028, 1));
  });
  it("finds what is due and what is next", () => {
    const plan = schedule(120_000, 4, month(2027, 1));
    expect(dueBy(plan, month(2026, 12))).toBe(0);
    expect(dueBy(plan, month(2027, 2))).toBe(60_000);
    expect(nextInstalment(plan, 0)).toMatchObject({ index: 1, leftCents: 30_000 });
    expect(nextInstalment(plan, 45_000)).toMatchObject({ index: 2, leftCents: 15_000 });
    expect(nextInstalment(plan, 120_000)).toBeNull();
  });
});
