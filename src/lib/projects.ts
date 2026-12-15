import type { Month } from "./ledger";

// Project money maths, in cents. No database here, so it can be unit-tested.

/** Equal shares that add up exactly to the total: the first flats (by number) take the leftover cents. */
export function shares(totalCents: number, flatNumbers: number[]): Map<number, number> {
  const sorted = [...flatNumbers].sort((a, b) => a - b);
  const out = new Map<number, number>();
  if (sorted.length === 0) return out;
  const base = Math.floor(totalCents / sorted.length);
  let rest = totalCents - base * sorted.length;
  for (const n of sorted) {
    out.set(n, base + (rest > 0 ? 1 : 0));
    if (rest > 0) rest--;
  }
  return out;
}

export type Instalment = { index: number; month: Month; cents: number };

/** A flat's share split into monthly instalments from the start month; the last one takes the leftover cents. */
export function schedule(shareCents: number, months: number, start: Month): Instalment[] {
  const n = Math.max(1, months);
  const per = Math.floor(shareCents / n);
  return Array.from({ length: n }, (_, i) => ({
    index: i + 1,
    month: start + i,
    cents: i === n - 1 ? shareCents - per * (n - 1) : per,
  }));
}

/** What should have been paid by the end of `now`. */
export function dueBy(plan: Instalment[], now: Month): number {
  return plan.filter((p) => p.month <= now).reduce((s, p) => s + p.cents, 0);
}

/** The first instalment not fully covered by what was paid, and how much of it is left. */
export function nextInstalment(plan: Instalment[], paidCents: number): (Instalment & { leftCents: number }) | null {
  let covered = paidCents;
  for (const p of plan) {
    if (covered >= p.cents) {
      covered -= p.cents;
      continue;
    }
    return { ...p, leftCents: p.cents - covered };
  }
  return null;
}
