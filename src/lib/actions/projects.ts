"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { currentBuilding } from "@/lib/building";
import { todayCairo } from "@/lib/data";
import { sql } from "@/lib/db";
import { oneOf, parseAmount, parseDate, parseId, parseInt, parseMonth, parseText } from "@/lib/validate";

export type ProjectFormState = { error?: string } | undefined;

async function context() {
  await requireAdmin();
  const b = await currentBuilding();
  if (!b) redirect("/more");
  return b;
}

const done = () => revalidatePath("/", "layout");

/** New project: its own fund, budget lines, payment plan, and any flats left out. */
export async function createProject(_: ProjectFormState, form: FormData): Promise<ProjectFormState> {
  const b = await context();
  const nameAr = parseText(form.get("nameAr"), 60);
  const nameEn = parseText(form.get("nameEn"), 60);
  const description = form.get("description") ? parseText(form.get("description"), 500) : null;
  const method = oneOf(form.get("method"), ["full", "instalments"] as const);
  const months = method === "instalments" ? parseInt(form.get("months"), 2, 24) : 1;
  const start = parseMonth(form.get("start"));
  if (!nameAr || !nameEn) return { error: "name" };
  if (!method || !months) return { error: "plan" };
  if (!start) return { error: "startsOn" };

  const descs = form.getAll("lineDesc");
  const amounts = form.getAll("lineAmount");
  const lines: { description: string; amount: number }[] = [];
  for (let i = 0; i < Math.min(descs.length, amounts.length, 30); i++) {
    if (!String(descs[i]).trim() && !String(amounts[i]).trim()) continue;
    const d = parseText(descs[i], 120);
    const a = parseAmount(amounts[i]);
    if (!d || !a) return { error: "lines" };
    lines.push({ description: d, amount: a });
  }
  if (lines.length === 0) return { error: "lines" };
  const total = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;

  const flats = await sql`select id from jeeran.flats where building_id = ${b.id}`;
  const excluded = flats.filter((f) => form.get(`exclude_${f.id}`) === "on").map((f) => f.id as string);
  if (excluded.length >= flats.length) return { error: "flats" };

  const id = await sql.begin(async (tx) => {
    const [fee] = await tx`
      insert into jeeran.fee_types (building_id, name_ar, name_en, kind, billed_to, paying_statuses)
      values (${b.id}, ${nameAr}, ${nameEn}, 'one_off', 'owner', '{owner,rented,empty}') returning id`;
    const [p] = await tx`
      insert into jeeran.projects (building_id, fee_type_id, description, total, method, months, start_month)
      values (${b.id}, ${fee.id}, ${description}, ${total}, ${method}, ${months}, ${start}) returning id`;
    for (const [i, l] of lines.entries()) {
      await tx`insert into jeeran.project_lines (project_id, description, amount, position) values (${p.id}, ${l.description}, ${l.amount}, ${i})`;
    }
    for (const f of excluded) await tx`insert into jeeran.project_exclusions (project_id, flat_id) values (${p.id}, ${f})`;
    return p.id as string;
  });
  done();
  redirect(`/projects/${id}?saved=1`);
}

async function ownProject(buildingId: string, form: FormData) {
  const id = parseId(form.get("project"));
  if (!id) return null;
  const [p] = await sql`select id, fee_type_id from jeeran.projects where id = ${id} and building_id = ${buildingId}`;
  return p ? { id: p.id as string, feeTypeId: p.fee_type_id as string } : null;
}

export async function setProjectStatus(form: FormData) {
  const b = await context();
  const p = await ownProject(b.id, form);
  const status = oneOf(form.get("status"), ["collecting", "in_progress", "done"] as const);
  if (p && status) await sql`update jeeran.projects set status = ${status} where id = ${p.id}`;
  done();
  redirect(p ? `/projects/${p.id}?saved=1` : "/projects");
}

/** A flat's owner paid towards a project (cash or InstaPay received outside the app). */
export async function recordProjectPayment(form: FormData) {
  const b = await context();
  const p = await ownProject(b.id, form);
  if (!p) redirect("/projects");
  const number = parseInt(form.get("flat"), 1, 9999);
  const amount = parseAmount(form.get("amount"));
  const method = oneOf(form.get("method"), ["instapay", "cash"] as const);
  const paidOn = parseDate(form.get("paidOn"));
  const back = `/projects/${p.id}`;
  if (!number || !amount || !method || !paidOn || paidOn > todayCairo()) redirect(`${back}?error=payment`);
  const [flat] = await sql`
    select f.id, (select o.contact_id from jeeran.ownerships o where o.flat_id = f.id and o.end_date is null limit 1) as owner
    from jeeran.flats f where f.building_id = ${b.id} and f.number = ${number}
      and not exists (select 1 from jeeran.project_exclusions x where x.project_id = ${p.id} and x.flat_id = f.id)`;
  if (!flat) redirect(`${back}?error=payment`);
  await sql`
    insert into jeeran.payments (building_id, flat_id, fee_type_id, paid_on, amount, method, status, payer_contact_id, source)
    values (${b.id}, ${flat.id}, ${p.feeTypeId}, ${paidOn}, ${amount}, ${method}, 'confirmed', ${flat.owner ?? null}, 'app')`;
  done();
  redirect(`${back}?saved=payment`);
}

/** Only a project with no money in or out can be deleted. */
export async function deleteProject(form: FormData) {
  const b = await context();
  const p = await ownProject(b.id, form);
  if (!p) redirect("/projects");
  const [used] = await sql`
    select (select count(*) from jeeran.payments where fee_type_id = ${p.feeTypeId})
         + (select count(*) from jeeran.expenses where fee_type_id = ${p.feeTypeId}) as n`;
  if (Number(used.n) > 0) redirect(`/projects/${p.id}?error=inUse`);
  await sql`delete from jeeran.fee_types where id = ${p.feeTypeId} and building_id = ${b.id}`;
  done();
  redirect("/projects");
}
