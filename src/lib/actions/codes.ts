"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { currentBuilding } from "@/lib/building";
import { generateCode, hashCode, normalizePhone } from "@/lib/codes";
import { sql } from "@/lib/db";
import { oneOf, parseId, parseInt } from "@/lib/validate";

async function context() {
  await requireAdmin();
  const b = await currentBuilding();
  if (!b) redirect("/more");
  return b;
}

/** The person must be this flat's current owner, or one of its current tenants. */
async function checkPerson(buildingId: string, form: FormData) {
  const number = parseInt(form.get("flat"), 1, 9999);
  const contactId = parseId(form.get("contact"));
  const role = oneOf(form.get("role"), ["owner", "tenant"] as const);
  if (!number || !contactId || !role) return null;
  const [row] =
    role === "owner"
      ? await sql`
          select f.id as flat_id, c.phone from jeeran.flats f
          join jeeran.ownerships o on o.flat_id = f.id and o.end_date is null and o.contact_id = ${contactId}
          join jeeran.contacts c on c.id = o.contact_id
          where f.building_id = ${buildingId} and f.number = ${number}`
      : await sql`
          select f.id as flat_id, c.phone from jeeran.flats f
          join jeeran.tenancies t on t.flat_id = f.id and (t.end_date is null or t.end_date >= current_date) and t.contact_id = ${contactId}
          join jeeran.contacts c on c.id = t.contact_id
          where f.building_id = ${buildingId} and f.number = ${number}`;
  if (!row) return null;
  return { flatId: row.flat_id as string, phone: (row.phone as string | null) ?? null, contactId, role };
}

export type CodeState = { code?: string; phone?: string; error?: "noPhone" | "invalid" } | undefined;

/**
 * Make a new code for one person. The old code (and anyone signed in with it)
 * stops working. The code is returned once, for sharing, and only its hash is kept.
 */
export async function createAccessCode(_: CodeState, form: FormData): Promise<CodeState> {
  const b = await context();
  const p = await checkPerson(b.id, form);
  if (!p) return { error: "invalid" };
  const phone = normalizePhone(p.phone);
  if (phone.length < 7) return { error: "noPhone" };
  const code = generateCode();
  const hash = await hashCode(code);
  await sql.begin(async (tx) => {
    await tx`update jeeran.access_codes set revoked_at = now()
             where flat_id = ${p.flatId} and contact_id = ${p.contactId} and role = ${p.role} and revoked_at is null`;
    await tx`insert into jeeran.access_codes (building_id, flat_id, contact_id, role, code_hash)
             values (${b.id}, ${p.flatId}, ${p.contactId}, ${p.role}, ${hash})`;
  });
  revalidatePath("/codes");
  return { code, phone };
}

/** Stop a person's code: they are signed out and can't sign in again until a new code is made. */
export async function stopAccessCode(form: FormData) {
  const b = await context();
  const p = await checkPerson(b.id, form);
  if (p) {
    await sql`update jeeran.access_codes set revoked_at = now()
              where flat_id = ${p.flatId} and contact_id = ${p.contactId} and role = ${p.role} and revoked_at is null`;
  }
  revalidatePath("/codes");
  redirect("/codes?saved=stopped");
}
