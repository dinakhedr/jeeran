import "server-only";
import type { Building } from "./data";
import { sql } from "./db";
import { fromCents, monthFromDate, toCents, type Month } from "./ledger";
import { dueBy, nextInstalment, schedule, shares, type Instalment } from "./projects";

const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));

export type ProjectStatus = "collecting" | "in_progress" | "done";

export type ProjectSummary = {
  id: string;
  feeTypeId: string;
  nameAr: string;
  nameEn: string;
  description: string | null;
  total: number;
  collected: number;
  spent: number;
  method: "full" | "instalments";
  months: number;
  start: Month;
  status: ProjectStatus;
};

async function projectRows(buildingId: string, id?: string) {
  return sql`
    select p.id, p.fee_type_id, f.name_ar, f.name_en, p.description, p.total, p.method, p.months, p.start_month, p.status,
      coalesce((select sum(amount) from jeeran.payments x where x.fee_type_id = p.fee_type_id and x.status = 'confirmed'), 0) as collected,
      coalesce((select sum(amount) from jeeran.expenses e where e.fee_type_id = p.fee_type_id), 0) as spent
    from jeeran.projects p join jeeran.fee_types f on f.id = p.fee_type_id
    where p.building_id = ${buildingId} ${id ? sql`and p.id = ${id}` : sql``}
    order by p.created_at desc`;
}

function summary(r: Record<string, unknown>): ProjectSummary {
  return {
    id: String(r.id),
    feeTypeId: String(r.fee_type_id),
    nameAr: String(r.name_ar),
    nameEn: String(r.name_en),
    description: (r.description as string) ?? null,
    total: Number(r.total),
    collected: Number(r.collected),
    spent: Number(r.spent),
    method: r.method as "full" | "instalments",
    months: Number(r.months),
    start: monthFromDate(iso(r.start_month)),
    status: r.status as ProjectStatus,
  };
}

export async function listProjects(b: Building): Promise<ProjectSummary[]> {
  return (await projectRows(b.id)).map(summary);
}

export type ProjectFlat = {
  id: string;
  number: number;
  level: number;
  floorAr: string;
  floorEn: string;
  excluded: boolean;
  share: number;
  paid: number;
  owner: string | null;
};

/** A project with its budget lines and every flat's share and payments. */
export async function getProject(b: Building, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await projectRows(b.id, id);
  if (!row) return null;
  const p = summary(row);
  const [lines, flats, excl, paid] = await Promise.all([
    sql`select id, description, amount from jeeran.project_lines where project_id = ${id} order by position, description`,
    sql`select f.id, f.number, fl.level, fl.name_ar, fl.name_en,
          (select c.name from jeeran.ownerships o join jeeran.contacts c on c.id = o.contact_id
            where o.flat_id = f.id and o.end_date is null limit 1) as owner
        from jeeran.flats f join jeeran.floors fl on fl.id = f.floor_id
        where f.building_id = ${b.id} order by fl.level, f.number`,
    sql`select flat_id from jeeran.project_exclusions where project_id = ${id}`,
    sql`select flat_id, sum(amount) as total from jeeran.payments
        where fee_type_id = ${p.feeTypeId} and status = 'confirmed' and flat_id is not null group by flat_id`,
  ]);
  const excluded = new Set(excl.map((e) => e.flat_id as string));
  const included = flats.filter((f) => !excluded.has(f.id)).map((f) => Number(f.number));
  const share = shares(toCents(p.total), included);
  const projectFlats: ProjectFlat[] = flats.map((f) => ({
    id: f.id,
    number: Number(f.number),
    level: Number(f.level),
    floorAr: f.name_ar,
    floorEn: f.name_en,
    excluded: excluded.has(f.id),
    share: fromCents(share.get(Number(f.number)) ?? 0),
    paid: Number(paid.find((x) => x.flat_id === f.id)?.total ?? 0),
    owner: f.owner ?? null,
  }));
  return {
    ...p,
    lines: lines.map((l) => ({ id: l.id as string, description: l.description as string, amount: Number(l.amount) })),
    flats: projectFlats,
    includedCount: included.length,
    planMonths: p.method === "full" ? 1 : p.months,
  };
}

export type OwnerProject = ProjectSummary & {
  share: number;
  paid: number;
  /** "I've paid" messages from this flat still waiting for the admin. */
  pending: number;
  plan: Instalment[];
  dueNow: number;
  next: (Instalment & { leftCents: number }) | null;
  lines: { id: string; description: string; amount: number }[];
};

/** Projects an owner's flat takes part in, with their own share and plan. Nothing about other flats. */
export async function getOwnerProjects(b: Building, flatId: string, now: Month): Promise<OwnerProject[]> {
  const [list, pend] = await Promise.all([
    listProjects(b),
    sql`select fee_type_id, sum(amount) as total from jeeran.payments where flat_id = ${flatId} and status = 'pending' group by fee_type_id`,
  ]);
  const out: OwnerProject[] = [];
  for (const s of list) {
    const p = await getProject(b, s.id);
    if (!p) continue;
    const mine = p.flats.find((f) => f.id === flatId);
    if (!mine || mine.excluded) continue;
    const plan = schedule(toCents(mine.share), p.planMonths, p.start);
    out.push({
      ...s,
      share: mine.share,
      paid: mine.paid,
      pending: Number(pend.find((x) => x.fee_type_id === s.feeTypeId)?.total ?? 0),
      plan,
      dueNow: fromCents(Math.max(0, dueBy(plan, now) - toCents(mine.paid))),
      next: nextInstalment(plan, toCents(mine.paid)),
      lines: p.lines,
    });
  }
  return out;
}
