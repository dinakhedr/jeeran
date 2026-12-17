/**
 * Dues ledger: pure functions, no database. Months are integers
 * (year * 12 + monthIndex), amounts are whole piastres (cents) to avoid
 * floating point drift. Rules from the feature spec:
 *  - dues accrue monthly, due on the fee's due day plus its grace period
 *    (1st of the month, no grace, unless the treasurer changes it);
 *  - a quarterly or yearly rate is split into equal monthly shares;
 *  - a flat owes a month if its status on the 1st is a paying status
 *    (or it has an "always" override, and never with "exempt");
 *  - payments settle the oldest unpaid month first; the rest is credit.
 */

export type Month = number;
export type Status = "owner" | "rented" | "empty";
export type RateUnit = "month" | "quarter" | "year";

export type Rate = { amount: number; unit: RateUnit; effectiveFrom: Month };
export type StatusChange = { status: Status; from: Month };
export type Override = "exempt" | "always" | null;

export const month = (year: number, m1to12: number): Month => year * 12 + (m1to12 - 1);
export const yearOf = (m: Month) => Math.floor(m / 12);
export const monthNumber = (m: Month) => (m % 12) + 1; // 1-12
export const toCents = (n: number | string) => Math.round(Number(n) * 100);
export const fromCents = (c: number) => c / 100;

export function monthFromDate(d: string | Date): Month {
  const s = typeof d === "string" ? d : d.toISOString().slice(0, 10);
  return month(Number(s.slice(0, 4)), Number(s.slice(5, 7)));
}

/**
 * The last month whose dues are owed on `today` (YYYY-MM-DD): a month is owed
 * once its due day plus the grace period has passed. Day 1 with no grace
 * means the current month is owed from its first day.
 */
export function lastOwedMonth(today: string, dueDay = 1, graceDays = 0): Month {
  const t = Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)));
  let m = monthFromDate(today);
  while (Date.UTC(yearOf(m), monthNumber(m) - 1, dueDay + graceDays) > t) m--;
  return m;
}

export function monthToDate(m: Month): string {
  return `${yearOf(m)}-${String(monthNumber(m)).padStart(2, "0")}-01`;
}

const UNIT_MONTHS: Record<RateUnit, number> = { month: 1, quarter: 3, year: 12 };

export function rateAt(rates: Rate[], m: Month): Rate | null {
  let best: Rate | null = null;
  for (const r of rates) {
    if (r.effectiveFrom <= m && (!best || r.effectiveFrom > best.effectiveFrom)) best = r;
  }
  return best;
}

/**
 * The monthly share of a rate, in cents. A quarter of 100 gives
 * 33.33, 33.33, 33.34 so the three months add up to the quarter exactly.
 */
export function monthlyShareCents(rate: Rate, m: Month): number {
  const span = UNIT_MONTHS[rate.unit];
  const total = toCents(rate.amount);
  const base = Math.floor(total / span);
  const posInSpan = span === 12 ? (m % 12) : (m % 12) % span; // quarters start Jan/Apr/Jul/Oct
  return posInSpan === span - 1 ? total - base * (span - 1) : base;
}

export function statusAt(changes: StatusChange[], m: Month): Status | null {
  let best: StatusChange | null = null;
  for (const c of changes) {
    if (c.from <= m && (!best || c.from > best.from)) best = c;
  }
  return best?.status ?? null;
}

export type Charge = { month: Month; cents: number };

export function charges(opts: {
  rates: Rate[];
  statuses: StatusChange[];
  payingStatuses: Status[];
  override: Override;
  from: Month;
  to: Month; // inclusive
}): Charge[] {
  const out: Charge[] = [];
  for (let m = opts.from; m <= opts.to; m++) {
    if (opts.override === "exempt") continue;
    const status = statusAt(opts.statuses, m);
    const pays = opts.override === "always" || (status !== null && opts.payingStatuses.includes(status));
    if (!pays) continue;
    const rate = rateAt(opts.rates, m);
    if (!rate) continue;
    out.push({ month: m, cents: monthlyShareCents(rate, m) });
  }
  return out;
}

export type MonthState = { month: Month; dueCents: number; paidCents: number };

export type Allocation = {
  months: MonthState[];
  unpaidCents: number;
  creditCents: number; // money paid beyond everything due so far
  paidThrough: Month | null; // last month with everything up to it settled
};

/** Settle charges oldest first with the total paid. */
export function allocate(chargeList: Charge[], paidCents: number): Allocation {
  let pool = paidCents;
  const months: MonthState[] = [];
  for (const c of [...chargeList].sort((a, b) => a.month - b.month)) {
    const take = Math.min(pool, c.cents);
    pool -= take;
    months.push({ month: c.month, dueCents: c.cents, paidCents: take });
  }
  const unpaidCents = months.reduce((s, x) => s + x.dueCents - x.paidCents, 0);
  let paidThrough: Month | null = null;
  for (const x of months) {
    if (x.paidCents < x.dueCents) break;
    paidThrough = x.month;
  }
  return { months, unpaidCents, creditCents: pool, paidThrough };
}

export type PayMonthLike = { month: Month; dueCents: number; paidCents: number; charged: boolean };

/** Months that still owe something, oldest first. */
export function openMonths(months: PayMonthLike[]): Month[] {
  return months.filter((m) => m.charged && m.paidCents < m.dueCents).map((m) => m.month).sort((a, b) => a - b);
}

/**
 * Payments settle the oldest unpaid month first, so choosing a month also
 * chooses every unpaid month before it. Tapping the last chosen month
 * steps back one month.
 */
export function toggleThrough(months: PayMonthLike[], through: Month | null, tapped: Month): Month | null {
  const open = openMonths(months);
  if (!open.includes(tapped)) return through;
  if (tapped === through) {
    const i = open.indexOf(tapped);
    return i > 0 ? open[i - 1] : null;
  }
  return tapped;
}

export function selectedCents(months: PayMonthLike[], through: Month | null): number {
  if (through === null) return 0;
  return months.filter((m) => m.charged && m.month <= through).reduce((s, m) => s + Math.max(0, m.dueCents - m.paidCents), 0);
}
