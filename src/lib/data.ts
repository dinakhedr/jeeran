import "server-only";
import { sql } from "./db";
import {
  allocate,
  charges,
  fromCents,
  lastOwedMonth,
  month,
  statusAt,
  monthFromDate,
  toCents,
  yearOf,
  type CreditMonth,
  type Month,
  type MonthState,
  type Override,
  type Rate,
  type RateUnit,
  type Status,
  type StatusChange,
} from "./ledger";

export type Building = {
  id: string;
  nameAr: string;
  nameEn: string;
  currency: string;
  instapayLink: string | null;
  isDefault: boolean;
  duesStart: Month;
  flatCount: number;
};

export type Person = { name: string; phone: string | null; otherPhones: string | null; start: string | null; end: string | null };

export type FlatSummary = {
  id: string;
  number: number;
  floorLevel: number;
  floorAr: string;
  floorEn: string;
  status: Status | null;
  unpaid: number;
  credit: number;
  paidThrough: Month | null;
  charged: boolean; // owes dues in the tracked period
  owner: Person | null;
  tenants: Person[];
};

export type YearHistory = {
  year: number;
  due: number; // what the fee asked for that year (for a paying flat)
  paid: number;
  months: { month: Month; due: number; paid: number; charged: boolean }[];
};

/** Current month in Cairo. */
export function currentMonth(now = new Date()): Month {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit" }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === "year")!.value);
  const m = Number(parts.find((p) => p.type === "month")!.value);
  return month(y, m);
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));

export async function listBuildings(): Promise<Building[]> {
  const rows = await sql`
    select b.id, b.name_ar, b.name_en, b.currency, b.instapay_link, b.is_default, b.dues_start,
           (select count(*) from jeeran.flats f where f.building_id = b.id)::int as flat_count
    from jeeran.buildings b where not b.archived
    order by b.is_default desc, b.name_en`;
  return rows.map((r) => ({
    id: r.id,
    nameAr: r.name_ar,
    nameEn: r.name_en,
    currency: r.currency,
    instapayLink: r.instapay_link,
    isDefault: r.is_default,
    duesStart: monthFromDate(iso(r.dues_start)),
    flatCount: r.flat_count,
  }));
}

export async function getBuilding(id?: string): Promise<Building | null> {
  const all = await listBuildings();
  return (id && all.find((b) => b.id === id)) || all[0] || null;
}

type Loaded = Awaited<ReturnType<typeof loadLedger>>;

async function loadLedger(buildingId: string) {
  const [flats, statuses, overrides, feeTypes, rates, payments, credits, owners, tenants] = await Promise.all([
    sql`select f.id, f.number, fl.level, fl.name_ar, fl.name_en
        from jeeran.flats f join jeeran.floors fl on fl.id = f.floor_id
        where f.building_id = ${buildingId} order by fl.level, f.number`,
    sql`select s.flat_id, s.status, s.valid_from from jeeran.flat_statuses s join jeeran.flats f on f.id = s.flat_id where f.building_id = ${buildingId}`,
    sql`select o.flat_id, o.fee_type_id, o.rule from jeeran.flat_fee_overrides o join jeeran.flats f on f.id = o.flat_id where f.building_id = ${buildingId}`,
    sql`select id, paying_statuses, due_day, grace_days, allow_prepay_next_year from jeeran.fee_types where building_id = ${buildingId} and active and kind = 'regular'`,
    sql`select r.fee_type_id, r.amount, r.unit, r.effective_from from jeeran.fee_rates r join jeeran.fee_types t on t.id = r.fee_type_id where t.building_id = ${buildingId}`,
    sql`select flat_id, fee_type_id, paid_on, amount, covers_from, covers_to, credit_paid_on from jeeran.payments
        where building_id = ${buildingId} and status = 'confirmed' and flat_id is not null`,
    sql`select c.flat_id, c.amount from jeeran.flat_credits c join jeeran.flats f on f.id = c.flat_id where f.building_id = ${buildingId}`,
    sql`select o.flat_id, c.name, c.phone, c.other_phones, o.start_date, o.end_date
        from jeeran.ownerships o join jeeran.contacts c on c.id = o.contact_id join jeeran.flats f on f.id = o.flat_id
        where f.building_id = ${buildingId} and o.end_date is null`,
    sql`select t.flat_id, c.name, c.phone, c.other_phones, t.start_date, t.end_date
        from jeeran.tenancies t join jeeran.contacts c on c.id = t.contact_id join jeeran.flats f on f.id = t.flat_id
        where f.building_id = ${buildingId} order by t.end_date nulls first, t.start_date desc`,
  ]);
  return { flats, statuses, overrides, feeTypes, rates, payments, credits, owners, tenants };
}

const parseArray = (v: unknown): Status[] =>
  Array.isArray(v) ? (v as Status[]) : String(v).replace(/[{}]/g, "").split(",").filter(Boolean) as Status[];

function person(r: Record<string, unknown>): Person {
  return {
    name: String(r.name),
    phone: (r.phone as string) ?? null,
    otherPhones: (r.other_phones as string) ?? null,
    start: r.start_date ? iso(r.start_date) : null,
    end: r.end_date ? iso(r.end_date) : null,
  };
}

/** Everything `allocate` needs for one flat and one fee, with charges up to `to`. */
function feeInputs(d: Loaded, flatId: string, fee: Loaded["feeTypes"][number], duesStart: Month, to: Month) {
  const statuses: StatusChange[] = d.statuses
    .filter((s) => s.flat_id === flatId)
    .map((s) => ({ status: s.status as Status, from: monthFromDate(iso(s.valid_from)) }));
  const rates: Rate[] = d.rates
    .filter((r) => r.fee_type_id === fee.id)
    .map((r) => ({ amount: Number(r.amount), unit: r.unit, effectiveFrom: monthFromDate(iso(r.effective_from)) }));
  const override = (d.overrides.find((o) => o.flat_id === flatId && o.fee_type_id === fee.id)?.rule ?? null) as Override;
  const list = charges({ rates, statuses, payingStatuses: parseArray(fee.paying_statuses), override, from: duesStart, to });
  const pays = d.payments.filter((p) => p.flat_id === flatId && p.fee_type_id === fee.id && monthFromDate(iso(p.paid_on)) >= duesStart);
  const ordinary = pays.filter((p) => !p.credit_paid_on);
  const covers = ordinary.filter((p) => p.covers_to).map((p) => monthFromDate(iso(p.covers_to)));
  return {
    list,
    paid: ordinary.reduce((s, p) => s + toCents(p.amount), 0),
    // Credit the treasurer allocated: each row belongs to one month.
    pinned: pays.filter((p) => p.credit_paid_on).map((p) => ({ month: monthFromDate(iso(p.paid_on)), cents: toCents(p.amount) })),
    coveredThrough: covers.length ? Math.max(...covers) : null,
  };
}

/** The end of next year: as far as credit can be allocated. */
const horizon = (m: Month) => month(yearOf(m) + 1, 12);

/**
 * Dues for one flat across every regular fee type, from dues start. Unpaid and
 * credit are as of `upTo`; `states` runs to the end of next year, where only
 * months paid ahead have money on them.
 */
function flatLedger(d: Loaded, flatId: string, duesStart: Month, upTo: Month) {
  const statuses: StatusChange[] = d.statuses
    .filter((s) => s.flat_id === flatId)
    .map((s) => ({ status: s.status as Status, from: monthFromDate(iso(s.valid_from)) }));
  const states: (MonthState & { owed: boolean })[] = [];
  let unpaid = 0;
  let credit = 0;
  let paidThrough: Month | null = null;
  const today = todayCairo();
  for (const fee of d.feeTypes) {
    const { list, paid, pinned, coveredThrough } = feeInputs(d, flatId, fee, duesStart, horizon(upTo));
    const a = allocate(list, paid, { pinned, upTo, coveredThrough });
    // A month only counts as unpaid once its due day plus grace has passed.
    const owedThrough = Math.min(upTo, lastOwedMonth(today, Number(fee.due_day ?? 1), Number(fee.grace_days ?? 0)));
    states.push(...a.months.map((x) => ({ ...x, owed: x.month <= owedThrough })));
    unpaid += a.months.filter((x) => x.month <= owedThrough).reduce((s, x) => s + x.dueCents - x.paidCents, 0);
    credit += a.creditCents;
    paidThrough = paidThrough === null ? a.paidThrough : a.paidThrough === null ? paidThrough : Math.min(paidThrough, a.paidThrough);
  }
  credit += d.credits.filter((c) => c.flat_id === flatId).reduce((s, c) => s + toCents(c.amount), 0);
  // Before dues start, "paid through" comes from the months the old payments covered.
  if (paidThrough === null) {
    const covered = d.payments
      .filter((p) => p.flat_id === flatId && p.covers_to && monthFromDate(iso(p.covers_to)) < duesStart)
      .map((p) => monthFromDate(iso(p.covers_to)));
    if (covered.length) paidThrough = Math.max(...covered);
  }
  return { states, unpaid: fromCents(unpaid), credit: fromCents(credit), paidThrough, statuses };
}

export async function getFlatSummaries(b: Building, upTo: Month): Promise<FlatSummary[]> {
  const d = await loadLedger(b.id);
  return d.flats.map((f) => {
    const l = flatLedger(d, f.id, b.duesStart, upTo);
    const owner = d.owners.find((o) => o.flat_id === f.id);
    return {
      id: f.id,
      number: f.number,
      floorLevel: f.level,
      floorAr: f.name_ar,
      floorEn: f.name_en,
      status: statusAt(l.statuses, upTo),
      unpaid: l.unpaid,
      credit: l.credit,
      paidThrough: l.paidThrough,
      charged: l.states.some((s) => s.month <= upTo),
      owner: owner ? person(owner) : null,
      tenants: d.tenants.filter((t) => t.flat_id === f.id).map(person),
    };
  });
}

/** All-time money: balance now, everything collected and spent, and the first year with records. */
export async function getTotals(b: Building, year?: number) {
  // With a year, collected and spent cover that year only; the balance is always all-time.
  const from = year ? `${year}-01-01` : "1900-01-01";
  const to = year ? `${year + 1}-01-01` : "9999-01-01";
  const [r] = await sql`select
      (select opening_balance from jeeran.buildings where id = ${b.id})
        + coalesce((select sum(amount) from jeeran.balance_adjustments where building_id = ${b.id}), 0)
        + coalesce((select sum(amount) from jeeran.payments where building_id = ${b.id} and status = 'confirmed'), 0)
        - coalesce((select sum(amount) from jeeran.expenses where building_id = ${b.id}), 0) as balance,
      coalesce((select sum(amount) from jeeran.payments where building_id = ${b.id} and status = 'confirmed'
                and paid_on >= ${from}::date and paid_on < ${to}::date), 0) as collected,
      coalesce((select sum(amount) from jeeran.expenses where building_id = ${b.id}
                and spent_on >= ${from}::date and spent_on < ${to}::date), 0) as spent,
      (select opening_balance from jeeran.buildings where id = ${b.id})
        + coalesce((select sum(amount) from jeeran.balance_adjustments where building_id = ${b.id} and made_on < ${from}::date), 0)
        + coalesce((select sum(amount) from jeeran.payments where building_id = ${b.id} and status = 'confirmed' and paid_on < ${from}::date), 0)
        - coalesce((select sum(amount) from jeeran.expenses where building_id = ${b.id} and spent_on < ${from}::date), 0) as opening,
      coalesce((select sum(amount) from jeeran.payments where building_id = ${b.id} and status = 'confirmed'
                and credit_paid_on < ${to}::date and paid_on >= ${to}::date), 0) as ahead,
      extract(year from least(
        (select min(paid_on) from jeeran.payments where building_id = ${b.id}),
        (select min(spent_on) from jeeran.expenses where building_id = ${b.id})))::int as first_year`;
  return {
    balance: Number(r.balance),
    collected: Number(r.collected),
    spent: Number(r.spent),
    period: year ?? (r.first_year === null ? null : Number(r.first_year)),
    yearOnly: !!year,
    /** Balance on 1 January of that year; only shown when a year is given. */
    opening: year ? Number(r.opening) : null,
    /** Credit received by the end of that year but allocated to the next one. */
    ahead: year ? Number(r.ahead) : 0,
  };
}

export async function getOverview(b: Building, viewMonth: Month, upTo: Month) {
  const from = `${yearOf(viewMonth)}-${String((viewMonth % 12) + 1).padStart(2, "0")}-01`;
  const [[totals], [monthTotals], flats] = await Promise.all([
    sql`select
          (select opening_balance from jeeran.buildings where id = ${b.id})
          + coalesce((select sum(amount) from jeeran.payments where building_id = ${b.id} and status = 'confirmed'), 0)
          - coalesce((select sum(amount) from jeeran.expenses where building_id = ${b.id}), 0)
          + coalesce((select sum(amount) from jeeran.balance_adjustments where building_id = ${b.id}), 0) as balance`,
    sql`select
          coalesce((select sum(amount) from jeeran.payments where building_id = ${b.id} and status = 'confirmed'
                    and paid_on >= ${from}::date and paid_on < (${from}::date + interval '1 month')), 0) as collected,
          coalesce((select sum(amount) from jeeran.expenses where building_id = ${b.id}
                    and spent_on >= ${from}::date and spent_on < (${from}::date + interval '1 month')), 0) as spent`,
    getFlatSummaries(b, upTo),
  ]);
  const behind = flats.filter((f) => f.unpaid > 0.004).sort((a, b) => b.unpaid - a.unpaid || a.number - b.number);
  return {
    balance: Number(totals.balance),
    collected: Number(monthTotals.collected),
    spent: Number(monthTotals.spent),
    unpaidTotal: behind.reduce((s, f) => s + f.unpaid, 0),
    creditTotal: flats.reduce((s, f) => s + f.credit, 0),
    behind,
  };
}

export async function getFlatDetail(b: Building, number: number, upTo: Month) {
  const d = await loadLedger(b.id);
  const f = d.flats.find((x) => x.number === number);
  if (!f) return null;
  const l = flatLedger(d, f.id, b.duesStart, upTo);
  const owner = d.owners.find((o) => o.flat_id === f.id);
  const labels = await sql`select year, label from jeeran.flat_year_labels where flat_id = ${f.id}`;

  // Year by year: ledger years show the dues months; older years show the
  // months the sheet's payments covered.
  const years: YearHistory[] = [];
  const firstYear = Math.min(
    yearOf(b.duesStart),
    ...d.payments.filter((p) => p.flat_id === f.id).map((p) => Number(iso(p.paid_on).slice(0, 4))),
  );
  const fee = d.feeTypes[0];
  const rates: Rate[] = fee
    ? d.rates.filter((r) => r.fee_type_id === fee.id).map((r) => ({ amount: Number(r.amount), unit: r.unit, effectiveFrom: monthFromDate(iso(r.effective_from)) }))
    : [];
  // Next year is shown too, so payments made ahead land on their months.
  const nextYear = yearOf(upTo) + 1;
  for (let y = nextYear; y >= firstYear; y--) {
    const months: YearHistory["months"] = [];
    let due = 0;
    let paid = 0;
    if (y >= yearOf(b.duesStart)) {
      // Later months of this year only show once they are paid.
      const states = y > yearOf(upTo) ? l.states : l.states.filter((s) => s.month <= upTo || s.paidCents > 0);
      for (let m = month(y, 1); m <= month(y, 12); m++) {
        const s = states.filter((x) => x.month === m);
        const md = s.reduce((a, x) => a + x.dueCents, 0) / 100;
        const mp = s.reduce((a, x) => a + x.paidCents, 0) / 100;
        months.push({ month: m, due: md, paid: mp, charged: s.length > 0 });
        due += md;
        paid += mp;
      }
    } else {
      // Dues only: special payments (fee_type_id null) are not maintenance.
      const yearPays = d.payments.filter(
        (p) => p.flat_id === f.id && p.fee_type_id !== null && iso(p.paid_on).startsWith(String(y)),
      );
      paid = yearPays.reduce((s, p) => s + Number(p.amount), 0);
      for (let m = month(y, 1); m <= month(y, 12); m++) {
        const all = charges({ rates, statuses: [{ status: "owner", from: m }], payingStatuses: ["owner"], override: null, from: m, to: m });
        const share = all.length ? all[0].cents / 100 : 0;
        due += share;
        const covering = yearPays.filter(
          (p) => p.covers_from && monthFromDate(iso(p.covers_from)) <= m && monthFromDate(iso(p.covers_to)) >= m,
        );
        const mp = covering.reduce((s, p) => {
          const span = monthFromDate(iso(p.covers_to)) - monthFromDate(iso(p.covers_from)) + 1;
          return s + Number(p.amount) / span;
        }, 0);
        months.push({ month: m, due: share, paid: Math.round(mp * 100) / 100, charged: true });
      }
    }
    years.push({ year: y, due: Math.round(due * 100) / 100, paid: Math.round(paid * 100) / 100, months });
  }

  return {
    id: f.id,
    number: f.number,
    floorAr: f.name_ar as string,
    floorEn: f.name_en as string,
    status: statusAt(l.statuses, upTo),
    unpaid: l.unpaid,
    credit: l.credit,
    paidThrough: l.paidThrough,
    allocation: creditPlan(d, f.id, b.duesStart, upTo),
    owner: owner ? person(owner) : null,
    tenants: d.tenants.filter((t) => t.flat_id === f.id).map(person),
    years,
    labels: new Map(labels.map((r) => [Number(r.year), String(r.label)])),
  };
}

export type CreditPlan = {
  feeId: string;
  /** Credit to spread, counting what is already allocated to later months. */
  creditCents: number;
  /** Later months that can take credit, and how much each one needs. */
  options: CreditMonth[];
  allocated: CreditMonth[];
};

/**
 * The credit a flat can allocate to later months. Months up to `upTo` are left
 * out: credit settles those by itself. Null when there is nothing to allocate.
 */
function creditPlan(d: Loaded, flatId: string, duesStart: Month, upTo: Month): CreditPlan | null {
  for (const fee of d.feeTypes) {
    const { list, paid, pinned, coveredThrough } = feeInputs(d, flatId, fee, duesStart, horizon(upTo));
    const allocated = pinned.filter((p) => p.month > upTo);
    const back = allocated.reduce((s, p) => s + p.cents, 0);
    const a = allocate(list, paid + back, { pinned: pinned.filter((p) => p.month <= upTo), upTo, coveredThrough });
    const options = a.months
      .filter((m) => m.month > upTo && m.paidCents < m.dueCents)
      .map((m) => ({ month: m.month, cents: m.dueCents - m.paidCents }));
    if (a.creditCents > 0 && (options.length || allocated.length)) return { feeId: fee.id, creditCents: a.creditCents, options, allocated };
  }
  return null;
}

export async function getCreditPlan(b: Building, flatId: string, upTo: Month) {
  return creditPlan(await loadLedger(b.id), flatId, b.duesStart, upTo);
}

export type FlatMonth = { paid: number; owed: number; charged: boolean };
export type FlatYear = { id: string; number: number; floorLevel: number; status: Status | null; months: FlatMonth[] };

/**
 * Every flat against the 12 months of a year: what is paid for each month and
 * what is still owed on it. Uncharged before dues were tracked.
 */
export async function getYearGrid(b: Building, year: number, upTo: Month): Promise<FlatYear[]> {
  const d = await loadLedger(b.id);
  return d.flats.map((f) => {
    const l = flatLedger(d, f.id, b.duesStart, upTo);
    return {
      id: f.id,
      number: f.number,
      floorLevel: f.level,
      status: statusAt(l.statuses, upTo),
      months: Array.from({ length: 12 }, (_, i) => {
        const s = l.states.filter((x) => x.month === month(year, i + 1));
        return {
          paid: fromCents(s.reduce((a, x) => a + x.paidCents, 0)),
          owed: fromCents(s.filter((x) => x.owed).reduce((a, x) => a + x.dueCents - x.paidCents, 0)),
          charged: s.length > 0,
        };
      }),
    };
  });
}

export async function getExpenses(b: Building, year: number) {
  const rows = await sql`
    select e.id, e.spent_on, e.amount, e.description, c.name_ar, c.name_en
    from jeeran.expenses e left join jeeran.expense_categories c on c.id = e.category_id
    where e.building_id = ${b.id} and e.spent_on >= ${`${year}-01-01`}::date and e.spent_on < ${`${year + 1}-01-01`}::date
    order by e.spent_on desc, e.amount desc`;
  return rows.map((r) => ({
    id: r.id as string,
    month: monthFromDate(iso(r.spent_on)),
    amount: Number(r.amount),
    description: r.description as string,
    categoryAr: (r.name_ar as string) ?? "",
    categoryEn: (r.name_en as string) ?? "",
  }));
}

export async function getPayments(b: Building, year: number) {
  const rows = await sql`
    select p.id, p.paid_on, p.amount, p.method, p.note, p.fee_type_id, f.number
    from jeeran.payments p left join jeeran.flats f on f.id = p.flat_id
    where p.building_id = ${b.id} and p.status = 'confirmed'
      and p.paid_on >= ${`${year}-01-01`}::date and p.paid_on < ${`${year + 1}-01-01`}::date
    order by p.paid_on desc, f.number`;
  return rows.map((r) => ({
    id: r.id as string,
    month: monthFromDate(iso(r.paid_on)),
    amount: Number(r.amount),
    flat: r.number as number | null,
    special: r.fee_type_id === null,
    note: (r.note as string) ?? null,
  }));
}

export async function getYearRange(b: Building): Promise<number[]> {
  const [r] = await sql`
    select extract(year from least(
             coalesce((select min(paid_on) from jeeran.payments where building_id = ${b.id}), now()),
             coalesce((select min(spent_on) from jeeran.expenses where building_id = ${b.id}), now())))::int as first`;
  const last = yearOf(currentMonth());
  const out: number[] = [];
  for (let y = last; y >= Number(r.first); y--) out.push(y);
  return out;
}

// ---------------------------------------------------------------------------
// Milestone 2: record payments, expenses, fees.

/** Today's date in Cairo, YYYY-MM-DD. */
export function todayCairo(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type FeeTypeLite = { id: string; nameAr: string; nameEn: string; kind: string };

export async function listFeeTypes(buildingId: string): Promise<FeeTypeLite[]> {
  const rows = await sql`
    select id, name_ar, name_en, kind from jeeran.fee_types
    where building_id = ${buildingId} and active
    order by kind, (select min(r.effective_from) from jeeran.fee_rates r where r.fee_type_id = jeeran.fee_types.id) nulls last, name_en`;
  return rows.map((r) => ({ id: r.id, nameAr: r.name_ar, nameEn: r.name_en, kind: r.kind }));
}

export type PayMonth = { month: Month; dueCents: number; paidCents: number; charged: boolean };

/**
 * What one flat owes month by month for one fee type, for the Record payment
 * screen: every month of the years from dues start to the end of this year.
 */
export async function getRecordContext(b: Building, flatNumber: number, feeTypeId: string, upTo: Month) {
  const d = await loadLedger(b.id);
  const f = d.flats.find((x) => x.number === flatNumber);
  const fee = d.feeTypes.find((x) => x.id === feeTypeId);
  if (!f || !fee) return null;
  // A payment may reach into next year only if this fee allows it.
  const endOfYear = month(yearOf(upTo) + (fee.allow_prepay_next_year ? 1 : 0), 12);
  // Months after `upTo` are charged as if the flat keeps today's status, so prepaying shows real shares.
  // Credit nobody allocated pays the next months as they fall due, so those show as paid here.
  const { list, paid, pinned } = feeInputs(d, f.id, fee, b.duesStart, horizon(upTo));
  const a = allocate(list, paid, { pinned });
  const months: PayMonth[] = [];
  for (let m = b.duesStart; m <= endOfYear; m++) {
    const s = a.months.find((x) => x.month === m);
    months.push({ month: m, dueCents: s?.dueCents ?? 0, paidCents: s?.paidCents ?? 0, charged: !!s });
  }
  const people = await sql`
    select c.id, c.name, 'owner' as role from jeeran.ownerships o join jeeran.contacts c on c.id = o.contact_id
      where o.flat_id = ${f.id} and o.end_date is null
    union all
    select c.id, c.name, 'tenant' as role from jeeran.tenancies t join jeeran.contacts c on c.id = t.contact_id
      where t.flat_id = ${f.id} and (t.end_date is null or t.end_date >= current_date)`;
  return {
    flatId: f.id as string,
    number: f.number as number,
    floorAr: f.name_ar as string,
    floorEn: f.name_en as string,
    months,
    creditCents: a.creditCents,
    people: people.map((p) => ({ id: p.id as string, name: p.name as string, role: p.role as "owner" | "tenant" })),
  };
}

export async function listFlatNumbers(buildingId: string) {
  const rows = await sql`
    select f.id, f.number, fl.name_ar, fl.name_en from jeeran.flats f join jeeran.floors fl on fl.id = f.floor_id
    where f.building_id = ${buildingId} order by fl.level, f.number`;
  return rows.map((r) => ({ id: r.id as string, number: r.number as number, floorAr: r.name_ar as string, floorEn: r.name_en as string }));
}

export type PaymentRow = {
  id: string;
  paidOn: string;
  month: Month;
  amount: number;
  flat: number | null;
  special: boolean;
  method: string;
  note: string | null;
  coversFrom: Month | null;
  coversTo: Month | null;
  payer: string | null;
  source: string;
  /** Set when this is credit allocated to its month: the day the money was received. */
  creditPaidOn: string | null;
  project: { ar: string; en: string } | null;
};

export async function getPaymentRows(b: Building, year: number): Promise<PaymentRow[]> {
  const rows = await sql`
    select p.id, p.paid_on, p.amount, p.method, p.note, p.fee_type_id, p.covers_from, p.covers_to, p.credit_paid_on, p.source, f.number, c.name as payer,
      case when ft.kind = 'one_off' then ft.name_ar end as project_ar, case when ft.kind = 'one_off' then ft.name_en end as project_en
    from jeeran.payments p left join jeeran.flats f on f.id = p.flat_id left join jeeran.contacts c on c.id = p.payer_contact_id
      left join jeeran.fee_types ft on ft.id = p.fee_type_id
    where p.building_id = ${b.id} and p.status = 'confirmed'
      and p.paid_on >= ${`${year}-01-01`}::date and p.paid_on < ${`${year + 1}-01-01`}::date
    order by p.paid_on desc, p.created_at desc, f.number`;
  return rows.map((r) => ({
    id: r.id,
    paidOn: iso(r.paid_on),
    month: monthFromDate(iso(r.paid_on)),
    amount: Number(r.amount),
    flat: r.number ?? null,
    special: r.fee_type_id === null,
    method: r.method,
    note: r.note ?? null,
    coversFrom: r.covers_from ? monthFromDate(iso(r.covers_from)) : null,
    coversTo: r.covers_to ? monthFromDate(iso(r.covers_to)) : null,
    payer: r.payer ?? null,
    source: r.source,
    creditPaidOn: r.credit_paid_on ? iso(r.credit_paid_on) : null,
    project: r.project_ar ? { ar: r.project_ar, en: r.project_en } : null,
  }));
}

export type RecurringMonth = { month: Month; expenseId: string | null; amount: number | null; units: number | null; paidOn: string | null };
export type RecurringExpense = {
  id: string;
  description: string;
  unitAmount: number;
  unit: "week" | "month";
  defaultUnits: number;
  payDay: number | null;
  startsOn: Month;
  months: RecurringMonth[]; // the 12 months of the year (only from startsOn)
  total: number;
  count: number;
};

export type ExpenseRow = {
  id: string;
  spentOn: string;
  month: Month;
  amount: number;
  description: string;
  categoryAr: string;
  categoryEn: string;
  recurringId: string | null;
  source: string;
  fund: string | null;
};

export async function getExpenseYear(b: Building, year: number) {
  const [rows, recs] = await Promise.all([
    sql`
      select e.id, e.spent_on, e.amount, e.description, e.recurring_id, e.for_month, e.units, e.source, e.fee_type_id, c.name_ar, c.name_en
      from jeeran.expenses e left join jeeran.expense_categories c on c.id = e.category_id
      where e.building_id = ${b.id} and e.spent_on >= ${`${year}-01-01`}::date and e.spent_on < ${`${year + 1}-01-01`}::date
      order by e.spent_on desc, e.created_at desc`,
    sql`
      select id, description, unit_amount, unit, default_units, pay_day, starts_on
      from jeeran.recurring_expenses
      where building_id = ${b.id} and active and starts_on < ${`${year + 1}-01-01`}::date
        and (ends_on is null or ends_on >= ${`${year}-01-01`}::date)
      order by created_at`,
  ]);
  // Recurring months are keyed by the month they pay for, which can be paid in another year.
  const recRows = recs.length
    ? await sql`
        select id, recurring_id, for_month, amount, units, spent_on from jeeran.expenses
        where recurring_id in ${sql(recs.map((r) => r.id as string))}
          and for_month >= ${`${year}-01-01`}::date and for_month < ${`${year + 1}-01-01`}::date`
    : [];
  const recurring: RecurringExpense[] = recs.map((r) => {
    const startsOn = monthFromDate(iso(r.starts_on));
    const months: RecurringMonth[] = [];
    for (let m = Math.max(month(year, 1), startsOn); m <= month(year, 12); m++) {
      const e = recRows.find((x) => x.recurring_id === r.id && monthFromDate(iso(x.for_month)) === m);
      months.push({
        month: m,
        expenseId: e?.id ?? null,
        amount: e ? Number(e.amount) : null,
        units: e?.units ?? null,
        paidOn: e ? iso(e.spent_on) : null,
      });
    }
    const paidMonths = months.filter((m) => m.expenseId);
    return {
      id: r.id,
      description: r.description,
      unitAmount: Number(r.unit_amount),
      unit: r.unit,
      defaultUnits: r.default_units,
      payDay: r.pay_day ?? null,
      startsOn,
      months,
      total: paidMonths.reduce((s, m) => s + (m.amount ?? 0), 0),
      count: paidMonths.length,
    };
  });
  const expenses: ExpenseRow[] = rows.map((r) => ({
    id: r.id,
    spentOn: iso(r.spent_on),
    month: monthFromDate(iso(r.spent_on)),
    amount: Number(r.amount),
    description: r.description,
    categoryAr: r.name_ar ?? "",
    categoryEn: r.name_en ?? "",
    recurringId: r.recurring_id ?? null,
    source: r.source,
    fund: r.fee_type_id ?? null,
  }));
  return { recurring, expenses };
}

export async function listCategories(buildingId: string) {
  const rows = await sql`select id, key, name_ar, name_en from jeeran.expense_categories where building_id = ${buildingId} order by key = 'other', name_en`;
  return rows.map((r) => ({ id: r.id as string, key: r.key as string, nameAr: r.name_ar as string, nameEn: r.name_en as string }));
}

export const FEE_COLORS = ["indigo", "violet", "amber", "green", "orange"] as const;
export type FeeColor = (typeof FEE_COLORS)[number];
const UNITS: RateUnit[] = ["month", "quarter", "year"];

export type FeeRateRow = { id: string; amount: number; unit: "month" | "quarter" | "year"; from: Month };
export type FeeTypeDetail = {
  id: string;
  nameAr: string;
  nameEn: string;
  kind: string;
  payingStatuses: Status[];
  color: FeeColor;
  payOptions: RateUnit[];
  dueDay: number;
  graceDays: number;
  allowPrepayNextYear: boolean;
  rates: FeeRateRow[];
  overrides: { flatId: string; number: number; rule: "exempt" | "always" }[];
  payingFlats: number;
  totalFlats: number;
  balance: number;
};

/** Fee types with rates, who pays, and each fund's balance. */
export async function getFees(b: Building, at: Month): Promise<FeeTypeDetail[]> {
  const [types, rates, overrides, flats, statuses, sums, [base]] = await Promise.all([
    sql`select id, name_ar, name_en, kind, paying_statuses, color, pay_options, due_day, grace_days, allow_prepay_next_year from jeeran.fee_types where building_id = ${b.id} and active
        order by kind, (select min(r.effective_from) from jeeran.fee_rates r where r.fee_type_id = jeeran.fee_types.id) nulls last, name_en`,
    sql`select r.id, r.fee_type_id, r.amount, r.unit, r.effective_from from jeeran.fee_rates r join jeeran.fee_types t on t.id = r.fee_type_id
        where t.building_id = ${b.id} order by r.effective_from desc`,
    sql`select o.flat_id, o.fee_type_id, o.rule, f.number from jeeran.flat_fee_overrides o join jeeran.flats f on f.id = o.flat_id
        where f.building_id = ${b.id} order by f.number`,
    sql`select id from jeeran.flats where building_id = ${b.id}`,
    sql`select s.flat_id, s.status, s.valid_from from jeeran.flat_statuses s join jeeran.flats f on f.id = s.flat_id where f.building_id = ${b.id}`,
    sql`select fee_type_id, sum(amount) as amount, 'in' as dir from jeeran.payments where building_id = ${b.id} and status = 'confirmed' group by fee_type_id
        union all
        select fee_type_id, sum(amount), 'out' from jeeran.expenses where building_id = ${b.id} group by fee_type_id`,
    sql`select opening_balance + coalesce((select sum(amount) from jeeran.balance_adjustments where building_id = ${b.id}), 0) as base
        from jeeran.buildings where id = ${b.id}`,
  ]);
  // Money not tied to a fund (opening balance, adjustments, untagged rows) belongs to the first regular fund.
  const mainFund = types.find((t) => t.kind === "regular")?.id;
  return types.map((t) => {
    const paying = parseArray(t.paying_statuses);
    const ov = overrides.filter((o) => o.fee_type_id === t.id);
    const payingFlats = flats.filter((f) => {
      const o = ov.find((x) => x.flat_id === f.id)?.rule;
      if (o === "exempt") return false;
      if (o === "always") return true;
      const s = statusAt(
        statuses.filter((x) => x.flat_id === f.id).map((x) => ({ status: x.status as Status, from: monthFromDate(iso(x.valid_from)) })),
        at,
      );
      return s !== null && paying.includes(s);
    }).length;
    const mine = (dir: string) =>
      sums
        .filter((s) => s.dir === dir && (s.fee_type_id === t.id || (t.id === mainFund && s.fee_type_id === null)))
        .reduce((a, s) => a + Number(s.amount), 0);
    const balance = (t.id === mainFund ? Number(base.base) : 0) + mine("in") - mine("out");
    return {
      id: t.id,
      nameAr: t.name_ar,
      nameEn: t.name_en,
      kind: t.kind,
      payingStatuses: paying,
      color: (FEE_COLORS as readonly string[]).includes(t.color) ? (t.color as FeeColor) : "indigo",
      payOptions: UNITS.filter((u) => (parseArray(t.pay_options) as string[]).includes(u)),
      dueDay: Number(t.due_day),
      graceDays: Number(t.grace_days),
      allowPrepayNextYear: Boolean(t.allow_prepay_next_year),
      rates: rates
        .filter((r) => r.fee_type_id === t.id)
        .map((r) => ({ id: r.id, amount: Number(r.amount), unit: r.unit, from: monthFromDate(iso(r.effective_from)) })),
      overrides: ov.map((o) => ({ flatId: o.flat_id, number: o.number, rule: o.rule })),
      payingFlats,
      totalFlats: flats.length,
      balance: Math.round(balance * 100) / 100,
    };
  });
}

export async function getFlatsWithStatus(b: Building, at: Month) {
  const [flats, statuses] = await Promise.all([
    sql`select f.id, f.number from jeeran.flats f join jeeran.floors fl on fl.id = f.floor_id where f.building_id = ${b.id} order by fl.level, f.number`,
    sql`select s.flat_id, s.status, s.valid_from from jeeran.flat_statuses s join jeeran.flats f on f.id = s.flat_id where f.building_id = ${b.id}`,
  ]);
  return flats.map((f) => ({
    id: f.id as string,
    number: f.number as number,
    status: statusAt(
      statuses.filter((x) => x.flat_id === f.id).map((x) => ({ status: x.status as Status, from: monthFromDate(iso(x.valid_from)) })),
      at,
    ),
  }));
}

export type EditPerson = { id: string; contactId: string; name: string; phone: string | null; start: string | null; end: string | null };

/** Everything the Edit flat screen needs, with ids for the forms. */
export async function getFlatEdit(b: Building, number: number) {
  const [flat] = await sql`
    select f.id, f.number, fl.name_ar, fl.name_en from jeeran.flats f join jeeran.floors fl on fl.id = f.floor_id
    where f.building_id = ${b.id} and f.number = ${number}`;
  if (!flat) return null;
  const [statuses, owners, tenants] = await Promise.all([
    sql`select id, status, valid_from from jeeran.flat_statuses where flat_id = ${flat.id} order by valid_from desc`,
    sql`select o.id, c.id as contact_id, c.name, c.phone, o.start_date, o.end_date
        from jeeran.ownerships o join jeeran.contacts c on c.id = o.contact_id
        where o.flat_id = ${flat.id} order by o.end_date desc nulls first, o.start_date desc nulls last`,
    sql`select t.id, c.id as contact_id, c.name, c.phone, t.start_date, t.end_date
        from jeeran.tenancies t join jeeran.contacts c on c.id = t.contact_id
        where t.flat_id = ${flat.id} order by t.end_date desc nulls first, t.start_date desc nulls last`,
  ]);
  const p = (r: Record<string, unknown>): EditPerson => ({
    id: String(r.id),
    contactId: String(r.contact_id),
    name: String(r.name),
    phone: (r.phone as string) ?? null,
    start: r.start_date ? iso(r.start_date) : null,
    end: r.end_date ? iso(r.end_date) : null,
  });
  const ownersP = owners.map(p);
  const tenantsP = tenants.map(p);
  return {
    id: String(flat.id),
    number: Number(flat.number),
    floorAr: String(flat.name_ar),
    floorEn: String(flat.name_en),
    statuses: statuses.map((s) => ({ id: String(s.id), status: s.status as Status, from: iso(s.valid_from) })),
    owner: ownersP.find((o) => !o.end) ?? null,
    pastOwners: ownersP.filter((o) => o.end),
    tenants: tenantsP.filter((x) => !x.end),
    pastTenants: tenantsP.filter((x) => x.end),
  };
}

export type PendingClaim = {
  id: string;
  flat: number;
  amount: number;
  at: string;
  payer: string | null;
  coversFrom: Month | null;
  coversTo: Month | null;
  project: { ar: string; en: string } | null;
};

/** Residents' "I've paid" messages waiting for the admin, newest first. */
export async function getPendingClaims(b: Building): Promise<PendingClaim[]> {
  const rows = await sql`
    select p.id, f.number, p.amount, p.created_at, c.name, p.covers_from, p.covers_to,
      case when ft.kind = 'one_off' then ft.name_ar end as project_ar, case when ft.kind = 'one_off' then ft.name_en end as project_en
    from jeeran.payments p join jeeran.flats f on f.id = p.flat_id left join jeeran.contacts c on c.id = p.payer_contact_id
      left join jeeran.fee_types ft on ft.id = p.fee_type_id
    where p.building_id = ${b.id} and p.status = 'pending'
    order by p.created_at desc`;
  return rows.map((r) => ({
    id: r.id,
    flat: Number(r.number),
    amount: Number(r.amount),
    at: (r.created_at as Date).toISOString(),
    payer: r.name ?? null,
    coversFrom: r.covers_from ? monthFromDate(iso(r.covers_from)) : null,
    coversTo: r.covers_to ? monthFromDate(iso(r.covers_to)) : null,
    project: r.project_ar ? { ar: r.project_ar, en: r.project_en } : null,
  }));
}

export type CodePerson = {
  contactId: string;
  role: "owner" | "tenant";
  name: string;
  hasPhone: boolean;
  codeSince: string | null;
  lastUsed: string | null;
  /** False for a tenant whose tenancy has an end date: shown with a label, no code. */
  active: boolean;
};

/** Access codes screen: every flat's current owner and tenants, and whether each has a working code. */
export async function getCodeList(b: Building) {
  const [flats, people] = await Promise.all([
    sql`select f.id, f.number, fl.level, fl.name_ar, fl.name_en from jeeran.flats f join jeeran.floors fl on fl.id = f.floor_id
        where f.building_id = ${b.id} order by fl.level, f.number`,
    sql`
      select x.flat_id, x.contact_id, x.role, x.end_date, c.name, c.phone, a.created_at, a.last_used_at
      from (
        select flat_id, contact_id, 'owner' as role, start_date, end_date from jeeran.ownerships where end_date is null
        union all
        select flat_id, contact_id, 'tenant' as role, start_date, end_date from jeeran.tenancies
      ) x
      join jeeran.contacts c on c.id = x.contact_id
      left join jeeran.access_codes a on a.flat_id = x.flat_id and a.contact_id = x.contact_id and a.role = x.role and a.revoked_at is null
      where c.building_id = ${b.id}
      order by x.role, x.end_date nulls first, x.start_date desc nulls last`,
  ]);
  return flats.map((f) => ({
    number: Number(f.number),
    level: Number(f.level),
    floorAr: f.name_ar as string,
    floorEn: f.name_en as string,
    people: people
      .filter((p) => p.flat_id === f.id)
      .map(
        (p): CodePerson => ({
          contactId: p.contact_id,
          role: p.role,
          name: p.name,
          hasPhone: !!p.phone && String(p.phone).replace(/\D/g, "").length >= 7,
          codeSince: p.created_at ? (p.created_at as Date).toISOString() : null,
          lastUsed: p.last_used_at ? (p.last_used_at as Date).toISOString() : null,
          active: p.end_date === null,
        }),
      ),
  }));
}
