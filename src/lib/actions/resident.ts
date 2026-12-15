"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentMonth, getBuilding, todayCairo } from "@/lib/data";
import { sql } from "@/lib/db";
import { monthToDate } from "@/lib/ledger";
import { getOwnerProjects } from "@/lib/project-data";
import { requireResident, signInResident, signOutResident } from "@/lib/resident";
import { claimOptions } from "@/lib/resident-data";

export type SignInState = { error?: "missing" | "wrong" | "tooMany" } | undefined;

export async function residentSignIn(_: SignInState, form: FormData): Promise<SignInState> {
  const phone = String(form.get("phone") ?? "").slice(0, 30);
  const code = String(form.get("code") ?? "").slice(0, 30);
  const result = await signInResident(phone, code);
  if (result !== "ok") return { error: result };
  redirect("/me");
}

export async function residentSignOut() {
  await signOutResident();
  redirect("/sign-in");
}

/**
 * "I've paid": records an InstaPay payment as waiting for Dina to confirm.
 * The amount and months come from the server, never from the form.
 */
export async function claimPaid(form: FormData) {
  const r = await requireResident();
  const key = String(form.get("choice") ?? "");
  const b = await getBuilding(r.buildingId);
  if (!b || b.id !== r.buildingId) redirect("/me");
  const { feeId, options } = await claimOptions(b, r);
  const opt = options.find((o) => o.key === key);
  if (!feeId || !opt || opt.amount <= 0) redirect("/me?error=claim");
  const [{ n }] = await sql`select count(*)::int as n from jeeran.payments where flat_id = ${r.flatId} and status = 'pending'`;
  if (n >= 3) redirect("/me?error=tooManyClaims");
  await sql`
    insert into jeeran.payments
      (building_id, flat_id, fee_type_id, paid_on, amount, method, status, covers_from, covers_to, payer_contact_id, source, claimed_by)
    values
      (${b.id}, ${r.flatId}, ${feeId}, ${todayCairo()}, ${opt.amount}, 'instapay', 'pending',
       ${monthToDate(opt.months[0])}, ${monthToDate(opt.months[opt.months.length - 1])}, ${r.contactId}, 'resident', ${r.codeId})`;
  revalidatePath("/", "layout");
  redirect("/me?saved=claim");
}

/** Take back an "I've paid" that hasn't been confirmed yet. */
export async function cancelClaim(form: FormData) {
  const r = await requireResident();
  const id = String(form.get("id") ?? "");
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    await sql`delete from jeeran.payments where id = ${id} and flat_id = ${r.flatId} and payer_contact_id = ${r.contactId} and status = 'pending'`;
  }
  revalidatePath("/", "layout");
  redirect("/me");
}

/** Owners only: "I've paid" towards a project, the next instalment or the rest of their share. */
export async function claimProject(form: FormData) {
  const r = await requireResident();
  if (r.role !== "owner") redirect("/me");
  const b = await getBuilding(r.buildingId);
  if (!b || b.id !== r.buildingId) redirect("/me");
  const id = String(form.get("project") ?? "");
  const choice = String(form.get("choice") ?? "");
  const p = (await getOwnerProjects(b, r.flatId, currentMonth())).find((x) => x.id === id);
  const leftCents = p ? Math.round((p.share - p.paid) * 100) : 0;
  const cents = choice === "next" ? (p?.next?.leftCents ?? 0) : choice === "all" ? leftCents : 0;
  if (!p || cents <= 0) redirect("/me/projects?error=claim");
  const [{ n }] = await sql`select count(*)::int as n from jeeran.payments where flat_id = ${r.flatId} and status = 'pending'`;
  if (n >= 3) redirect("/me/projects?error=tooManyClaims");
  await sql`
    insert into jeeran.payments (building_id, flat_id, fee_type_id, paid_on, amount, method, status, payer_contact_id, source, claimed_by)
    values (${b.id}, ${r.flatId}, ${p.feeTypeId}, ${todayCairo()}, ${cents / 100}, 'instapay', 'pending', ${r.contactId}, 'resident', ${r.codeId})`;
  revalidatePath("/", "layout");
  redirect("/me/projects?saved=claim");
}
