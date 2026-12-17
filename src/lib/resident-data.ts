import "server-only";
import { currentMonth, getBuilding, getExpenseYear, getFlatDetail, getOverview, getRecordContext, listFeeTypes, type Building } from "./data";
import { sql } from "./db";
import { fromCents, monthFromDate, openMonths, yearOf, type Month } from "./ledger";
import type { Resident } from "./resident";

// What an owner or tenant may see. Everything is scoped to their own flat, and
// a tenant only sees the months of their own tenancy. No other resident's
// name, phone or payments ever leaves this file.

export type ClaimOption = { key: "1" | "3" | "all"; months: Month[]; amount: number };

/** Months a resident may see: owners from the start of tracked dues, tenants from their move-in month. */
function firstVisibleMonth(b: Building, r: Resident): Month {
  if (r.role === "tenant" && r.since) return Math.max(b.duesStart, monthFromDate(r.since));
  return b.duesStart;
}

async function mainFee(b: Building) {
  return (await listFeeTypes(b.id)).find((f) => f.kind === "regular") ?? null;
}

/** The pay-now choices: next month, next quarter, rest of the year. Worked out on the server only. */
export async function claimOptions(b: Building, r: Resident): Promise<{ feeId: string | null; options: ClaimOption[] }> {
  const fee = await mainFee(b);
  if (!fee) return { feeId: null, options: [] };
  const now = currentMonth();
  const ctx = await getRecordContext(b, r.flatNumber, fee.id, now);
  if (!ctx) return { feeId: fee.id, options: [] };
  const start = firstVisibleMonth(b, r);
  const open = openMonths(ctx.months).filter((m) => m >= start);
  const left = (m: Month) => {
    const x = ctx.months.find((y) => y.month === m)!;
    return x.dueCents - x.paidCents;
  };
  const make = (key: ClaimOption["key"], months: Month[]): ClaimOption => ({
    key,
    months,
    amount: fromCents(months.reduce((s, m) => s + left(m), 0)),
  });
  // Only the ways to pay the treasurer allows for this fee. "All" stays within this year.
  const [row] = await sql`select pay_options from jeeran.fee_types where id = ${fee.id}`;
  const allowed = String(row?.pay_options ?? "{month,quarter,year}").replace(/[{}]/g, "").split(",");
  const thisYear = open.filter((m) => yearOf(m) <= yearOf(now));
  const options: ClaimOption[] = [];
  if (allowed.includes("month") && open.length >= 1) options.push(make("1", open.slice(0, 1)));
  if (allowed.includes("quarter") && open.length > 3) options.push(make("3", open.slice(0, 3)));
  if (allowed.includes("year") && thisYear.length > 1) options.push(make("all", thisYear));
  return { feeId: fee.id, options };
}

/**
 * Project money (owners only) is left out of the building accounts residents see:
 * tenants never see projects, and owners see them on their own Projects tab.
 */
async function projectMoney(buildingId: string, year: number) {
  const [row] = await sql`
    with pf as (select id from jeeran.fee_types where building_id = ${buildingId} and kind = 'one_off')
    select
      coalesce((select sum(amount) from jeeran.payments where status = 'confirmed' and fee_type_id in (select id from pf)), 0)
      - coalesce((select sum(amount) from jeeran.expenses where fee_type_id in (select id from pf)), 0) as net,
      coalesce((select sum(amount) from jeeran.payments where status = 'confirmed' and fee_type_id in (select id from pf)
        and paid_on >= ${`${year}-01-01`}::date and paid_on < ${`${year + 1}-01-01`}::date), 0) as year_in,
      coalesce((select sum(amount) from jeeran.expenses where fee_type_id in (select id from pf)
        and spent_on >= ${`${year}-01-01`}::date and spent_on < ${`${year + 1}-01-01`}::date), 0) as year_out,
      (select coalesce(array_agg(id), '{}') from pf) as ids`;
  return { net: Number(row.net), yearIn: Number(row.year_in), yearOut: Number(row.year_out), ids: new Set<string>(row.ids as string[]) };
}

export async function getResidentHome(r: Resident) {
  const b = await getBuilding(r.buildingId);
  if (!b || b.id !== r.buildingId) return null;
  const now = currentMonth();
  const start = firstVisibleMonth(b, r);
  const [flat, claim, overview, pending, spent, pm] = await Promise.all([
    getFlatDetail(b, r.flatNumber, now),
    claimOptions(b, r),
    getOverview(b, now, now),
    pendingClaims(r),
    sql`select coalesce(sum(amount), 0) as total from jeeran.expenses
        where building_id = ${b.id} and spent_on >= ${`${yearOf(now)}-01-01`}::date and spent_on < ${`${yearOf(now) + 1}-01-01`}::date`,
    projectMoney(b.id, yearOf(now)),
  ]);
  if (!flat) return null;
  // Unpaid up to this month, only for months this person can see.
  let unpaid = 0;
  for (const y of flat.years)
    for (const m of y.months) if (m.charged && m.month >= start && m.month <= now) unpaid += Math.max(0, m.due - m.paid);
  return {
    building: b,
    flat: { number: flat.number, floorAr: flat.floorAr, floorEn: flat.floorEn },
    unpaid: Math.round(unpaid * 100) / 100,
    claim,
    pending,
    balance: Math.round((overview.balance - pm.net) * 100) / 100,
    spentThisYear: Math.round((Number(spent[0].total) - pm.yearOut) * 100) / 100,
    year: yearOf(now),
    // Owners see who rents their flat. Tenants see no one else.
    tenants: r.role === "owner" ? flat.tenants.filter((x) => !x.end).map((x) => x.name) : [],
  };
}

/** Payment history, trimmed to what this person may see. Sheet labels (old names) are never included. */
export async function getResidentPayments(r: Resident) {
  const b = await getBuilding(r.buildingId);
  if (!b || b.id !== r.buildingId) return null;
  const now = currentMonth();
  const start = firstVisibleMonth(b, r);
  const [flat, pending] = await Promise.all([getFlatDetail(b, r.flatNumber, now), pendingClaims(r)]);
  if (!flat) return null;
  const years = flat.years
    .filter((y) => (r.role === "owner" ? true : y.year >= yearOf(start)))
    .map((y) => {
      if (r.role === "owner") return y;
      const months = y.months.filter((m) => m.month >= start);
      return {
        year: y.year,
        months,
        due: months.reduce((s, m) => s + (m.charged ? m.due : 0), 0),
        paid: months.reduce((s, m) => s + m.paid, 0),
      };
    });
  return { building: b, years, pending, start, duesStart: b.duesStart, now };
}

/** Building accounts that every resident may see: totals and expenses, no flat-level data. */
export async function getResidentBuilding(r: Resident) {
  const b = await getBuilding(r.buildingId);
  if (!b || b.id !== r.buildingId) return null;
  const now = currentMonth();
  const year = yearOf(now);
  const [overview, collected, exp, pm] = await Promise.all([
    getOverview(b, now, now),
    sql`select coalesce(sum(amount), 0) as total from jeeran.payments
        where building_id = ${b.id} and status = 'confirmed'
          and paid_on >= ${`${year}-01-01`}::date and paid_on < ${`${year + 1}-01-01`}::date`,
    getExpenseYear(b, year),
    projectMoney(b.id, year),
  ]);
  const expenses = exp.expenses.filter((e) => !e.fund || !pm.ids.has(e.fund));
  const spent = expenses.reduce((s, e) => s + e.amount, 0);
  return {
    building: b,
    year,
    balance: Math.round((overview.balance - pm.net) * 100) / 100,
    collected: Math.round((Number(collected[0].total) - pm.yearIn) * 100) / 100,
    spent,
    recurring: exp.recurring.map((x) => ({ id: x.id, description: x.description, unitAmount: x.unitAmount, unit: x.unit, total: x.total })),
    oneOff: expenses
      .filter((e) => !e.recurringId)
      .map((e) => ({ id: e.id, description: e.description, month: e.month, amount: e.amount })),
  };
}

/** This person's own "I've paid" messages that Dina hasn't confirmed yet. */
export async function pendingClaims(r: Resident) {
  const rows = await sql`
    select id, amount, created_at, covers_from, covers_to from jeeran.payments
    where flat_id = ${r.flatId} and status = 'pending' and payer_contact_id = ${r.contactId}
    order by created_at desc`;
  return rows.map((p) => ({
    id: p.id as string,
    amount: Number(p.amount),
    at: (p.created_at as Date).toISOString(),
    coversFrom: p.covers_from ? monthFromDate(p.covers_from) : null,
    coversTo: p.covers_to ? monthFromDate(p.covers_to) : null,
  }));
}
