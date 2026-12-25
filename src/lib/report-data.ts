import "server-only";
import type { Building } from "./data";
import { sql } from "./db";
import { month, monthFromDate, type Month } from "./ledger";

const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
const r2 = (n: number) => Math.round(n * 100) / 100;

export type YearReport = {
  year: number;
  opening: number;
  closing: number;
  collected: number;
  spent: number;
  adjustments: number;
  ahead: number; // received by year end as credit, counted in the next year
  funds: { id: string | null; nameAr: string; nameEn: string; project: boolean; collected: number; spent: number }[];
  months: { month: Month; collected: number; spent: number }[];
  categories: { nameAr: string; nameEn: string; amount: number }[];
};

/** One year of the building's money: start and end balance, per fund, per month and per category. */
export async function getYearReport(b: Building, year: number): Promise<YearReport> {
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  const [[before], funds, pays, exps, adj, cats, [later]] = await Promise.all([
    sql`select
          (select opening_balance from jeeran.buildings where id = ${b.id})
          + coalesce((select sum(amount) from jeeran.payments where building_id = ${b.id} and status = 'confirmed' and paid_on < ${from}::date), 0)
          - coalesce((select sum(amount) from jeeran.expenses where building_id = ${b.id} and spent_on < ${from}::date), 0)
          + coalesce((select sum(amount) from jeeran.balance_adjustments where building_id = ${b.id} and made_on < ${from}::date), 0) as opening`,
    sql`select id, name_ar, name_en, kind from jeeran.fee_types where building_id = ${b.id}
        order by kind, (select min(r.effective_from) from jeeran.fee_rates r where r.fee_type_id = jeeran.fee_types.id) nulls last, name_en`,
    sql`select paid_on, amount, fee_type_id from jeeran.payments
        where building_id = ${b.id} and status = 'confirmed' and paid_on >= ${from}::date and paid_on < ${to}::date`,
    sql`select spent_on, amount, fee_type_id, category_id from jeeran.expenses
        where building_id = ${b.id} and spent_on >= ${from}::date and spent_on < ${to}::date`,
    sql`select coalesce(sum(amount), 0) as total from jeeran.balance_adjustments
        where building_id = ${b.id} and made_on >= ${from}::date and made_on < ${to}::date`,
    sql`select id, name_ar, name_en from jeeran.expense_categories where building_id = ${b.id}`,
    sql`select coalesce(sum(amount), 0) as total from jeeran.payments
        where building_id = ${b.id} and status = 'confirmed' and credit_paid_on < ${to}::date and paid_on >= ${to}::date`,
  ]);

  // Money with no fund belongs to the first regular fund, as on the Fees screen.
  const main = funds.find((f) => f.kind === "regular")?.id ?? null;
  const fundOf = (id: unknown) => (id ? String(id) : main);
  const fundRows = funds.map((f) => ({
    id: f.id as string | null,
    nameAr: f.name_ar as string,
    nameEn: f.name_en as string,
    project: f.kind === "one_off",
    collected: r2(pays.filter((p) => fundOf(p.fee_type_id) === f.id).reduce((s, p) => s + Number(p.amount), 0)),
    spent: r2(exps.filter((e) => fundOf(e.fee_type_id) === f.id).reduce((s, e) => s + Number(e.amount), 0)),
  }));

  const months = Array.from({ length: 12 }, (_, i) => {
    const m = month(year, i + 1);
    return {
      month: m,
      collected: r2(pays.filter((p) => monthFromDate(iso(p.paid_on)) === m).reduce((s, p) => s + Number(p.amount), 0)),
      spent: r2(exps.filter((e) => monthFromDate(iso(e.spent_on)) === m).reduce((s, e) => s + Number(e.amount), 0)),
    };
  });

  const byCat = new Map<string, number>();
  for (const e of exps) byCat.set(String(e.category_id ?? ""), (byCat.get(String(e.category_id ?? "")) ?? 0) + Number(e.amount));
  const categories = [...byCat.entries()]
    .map(([id, amount]) => {
      const c = cats.find((x) => x.id === id);
      return { nameAr: (c?.name_ar as string) ?? "أخرى", nameEn: (c?.name_en as string) ?? "Other", amount: r2(amount) };
    })
    .sort((a, b) => b.amount - a.amount);

  const collected = r2(pays.reduce((s, p) => s + Number(p.amount), 0));
  const spent = r2(exps.reduce((s, e) => s + Number(e.amount), 0));
  const opening = r2(Number(before.opening));
  const adjustments = r2(Number(adj[0].total));
  return {
    year,
    opening,
    closing: r2(opening + collected - spent + adjustments),
    collected,
    spent,
    adjustments,
    ahead: r2(Number(later.total)),
    funds: fundRows.filter((f) => !f.project || f.collected || f.spent),
    months,
    categories,
  };
}

/** Every money row of the year, for the CSV download. */
export async function getYearRows(b: Building, year: number) {
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  return sql`
    select p.paid_on as day, 'in' as dir, f.number as flat, ft.name_en as fund, null as category, coalesce(p.note, '') as description, p.method, p.amount
    from jeeran.payments p left join jeeran.flats f on f.id = p.flat_id left join jeeran.fee_types ft on ft.id = p.fee_type_id
    where p.building_id = ${b.id} and p.status = 'confirmed' and p.paid_on >= ${from}::date and p.paid_on < ${to}::date
    union all
    select e.spent_on, 'out', null, ft.name_en, c.name_en, e.description, e.method, e.amount
    from jeeran.expenses e left join jeeran.fee_types ft on ft.id = e.fee_type_id left join jeeran.expense_categories c on c.id = e.category_id
    where e.building_id = ${b.id} and e.spent_on >= ${from}::date and e.spent_on < ${to}::date
    order by 1, 2`;
}
