"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { currentBuilding } from "@/lib/building";
import { sql } from "@/lib/db";
import { oneOf, parseDate, parseId, parseInt, parseMonth, parsePhone, parseText } from "@/lib/validate";

/** Signed-in admin, and the flat (by number) in the building they are working in. */
async function flatContext(form: FormData) {
  await requireAdmin();
  const b = await currentBuilding();
  if (!b) redirect("/more");
  const number = parseInt(form.get("flat"), 1, 9999);
  if (!number) redirect("/flats");
  const [flat] = await sql`select id, number from jeeran.flats where building_id = ${b.id} and number = ${number}`;
  if (!flat) redirect("/flats");
  return { b, flat: { id: String(flat.id), number: Number(flat.number) } };
}

const editUrl = (n: number) => `/flats/${n}/edit`;
const fail = (n: number, error: string): never => redirect(`${editUrl(n)}?error=${error}#form`);
const ok = (n: number): never => {
  revalidatePath("/", "layout");
  redirect(`${editUrl(n)}?saved=1`);
};

/** One person's details from a form: name required, phone optional. */
function personFields(form: FormData, n: number) {
  const name = parseText(form.get("name"), 80);
  const phone = parsePhone(form.get("phone"));
  if (!name) fail(n, "personName");
  if (phone === null) fail(n, "phone");
  return { name: name as string, phone: phone || null };
}

/**
 * The Edit flat screen's one Save: names and phones of the owner and tenants,
 * tenants' move-in dates, and any status rows opened for editing. Everything
 * is checked first, then written in one transaction.
 */
export async function saveFlat(form: FormData) {
  const { flat } = await flatContext(form);
  const n = flat.number;
  const people: { contactId: string; name: string; phone: string | null }[] = [];
  const starts: { tenancyId: string; contactId: string; start: string }[] = [];

  const person = (prefix: string, contactId: string | null) => {
    const name = parseText(form.get(`${prefix}_name`), 80);
    const phone = parsePhone(form.get(`${prefix}_phone`));
    if (!contactId || !name) fail(n, "personName");
    if (phone === null) fail(n, "phone");
    people.push({ contactId: contactId!, name: name!, phone: phone || null });
  };

  const ownerContact = form.get("owner_contact") ? parseId(form.get("owner_contact")) : undefined;
  if (ownerContact !== undefined) person("owner", ownerContact);

  for (const raw of form.getAll("tenancy")) {
    const id = parseId(raw);
    if (!id) fail(n, "personName");
    const contactId = parseId(form.get(`t_${id}_contact`));
    person(`t_${id}`, contactId);
    const startRaw = form.get(`t_${id}_start`);
    const start = startRaw ? parseDate(startRaw) : null;
    if (startRaw && !start) fail(n, "date");
    if (start) starts.push({ tenancyId: id!, contactId: contactId!, start });
  }

  const rows: { id: string; status: string; from: string }[] = [];
  for (const raw of form.getAll("statusRow")) {
    const id = parseId(raw);
    const status = oneOf(form.get(`s_${id}_status`), ["owner", "rented", "empty"] as const);
    const from = parseMonth(form.get(`s_${id}_from`));
    if (!id || !status || !from) fail(n, "status");
    rows.push({ id: id!, status: status!, from: from! });
  }

  // Every contact must belong to this flat, and status months must stay unique.
  for (const p of people) {
    const [linked] = await sql`
      select 1 from jeeran.ownerships where flat_id = ${flat.id} and contact_id = ${p.contactId}
      union all select 1 from jeeran.tenancies where flat_id = ${flat.id} and contact_id = ${p.contactId}`;
    if (!linked) fail(n, "personName");
  }
  if (rows.length) {
    const existing = await sql`select id, valid_from from jeeran.flat_statuses where flat_id = ${flat.id}`;
    const months = existing.map((r) => rows.find((x) => x.id === String(r.id))?.from ?? new Date(r.valid_from).toISOString().slice(0, 10));
    if (new Set(months).size !== months.length) fail(n, "statusMonth");
  }

  await sql.begin(async (tx) => {
    for (const p of people) await tx`update jeeran.contacts set name = ${p.name}, phone = ${p.phone} where id = ${p.contactId}`;
    for (const x of starts) {
      await tx`update jeeran.tenancies set start_date = ${x.start} where id = ${x.tenancyId} and flat_id = ${flat.id} and contact_id = ${x.contactId}`;
    }
    // Two passes so swapping two rows' months doesn't trip the unique rule mid-way.
    for (const r of rows) {
      await tx`update jeeran.flat_statuses set valid_from = valid_from + interval '100 years' where id = ${r.id} and flat_id = ${flat.id}`;
    }
    for (const r of rows) {
      await tx`update jeeran.flat_statuses set status = ${r.status}, valid_from = ${r.from} where id = ${r.id} and flat_id = ${flat.id}`;
    }
  });
  ok(n);
}

/** Fix the name or phone of someone linked to this flat. */
export async function updatePerson(form: FormData) {
  const { flat } = await flatContext(form);
  const contactId = parseId(form.get("contact"));
  if (!contactId) fail(flat.number, "personName");
  const { name, phone } = personFields(form, flat.number);
  const [linked] = await sql`
    select 1 from jeeran.ownerships where flat_id = ${flat.id} and contact_id = ${contactId}
    union all select 1 from jeeran.tenancies where flat_id = ${flat.id} and contact_id = ${contactId}`;
  if (!linked) fail(flat.number, "personName");
  await sql`update jeeran.contacts set name = ${name}, phone = ${phone} where id = ${contactId}`;
  // Tenants: their move-in date decides which months they can see.
  const tenancyId = parseId(form.get("tenancy"));
  if (tenancyId && form.get("start")) {
    const start = parseDate(form.get("start"));
    if (!start) fail(flat.number, "date");
    await sql`update jeeran.tenancies set start_date = ${start}
              where id = ${tenancyId} and flat_id = ${flat.id} and contact_id = ${contactId}`;
  }
  ok(flat.number);
}

/** A new owner from a date: the current owner's ownership ends the day before. */
export async function changeOwner(form: FormData) {
  const { b, flat } = await flatContext(form);
  const { name, phone } = personFields(form, flat.number);
  const from = parseDate(form.get("from"));
  if (!from) fail(flat.number, "date");
  const [current] = await sql`select id, start_date from jeeran.ownerships where flat_id = ${flat.id} and end_date is null`;
  if (current?.start_date && from! <= new Date(current.start_date).toISOString().slice(0, 10)) fail(flat.number, "ownerDate");
  await sql.begin(async (tx) => {
    await tx`update jeeran.ownerships set end_date = ${from}::date - 1 where flat_id = ${flat.id} and end_date is null`;
    const [c] = await tx`insert into jeeran.contacts (building_id, name, phone) values (${b.id}, ${name}, ${phone}) returning id`;
    await tx`insert into jeeran.ownerships (flat_id, contact_id, start_date) values (${flat.id}, ${c.id}, ${from})`;
  });
  ok(flat.number);
}

/** A new tenant, and optionally mark the flat rented from their first month. */
export async function addTenant(form: FormData) {
  const { b, flat } = await flatContext(form);
  const { name, phone } = personFields(form, flat.number);
  const from = parseDate(form.get("from"));
  if (!from) fail(flat.number, "date");
  const markRented = form.get("markRented") === "on";
  await sql.begin(async (tx) => {
    const [c] = await tx`insert into jeeran.contacts (building_id, name, phone) values (${b.id}, ${name}, ${phone}) returning id`;
    await tx`insert into jeeran.tenancies (flat_id, contact_id, start_date) values (${flat.id}, ${c.id}, ${from})`;
    if (markRented) {
      await tx`
        insert into jeeran.flat_statuses (flat_id, status, valid_from)
        values (${flat.id}, 'rented', date_trunc('month', ${from}::date)::date)
        on conflict (flat_id, valid_from) do update set status = excluded.status`;
    }
  });
  ok(flat.number);
}

/** A tenant moved out on a date. */
export async function endTenancy(form: FormData) {
  const { flat } = await flatContext(form);
  const id = parseId(form.get("tenancy"));
  const end = parseDate(form.get("end"));
  if (!id || !end) fail(flat.number, "date");
  const [row] = await sql`select start_date from jeeran.tenancies where id = ${id} and flat_id = ${flat.id}`;
  if (!row) fail(flat.number, "date");
  if (row.start_date && end! < new Date(row.start_date).toISOString().slice(0, 10)) fail(flat.number, "endDate");
  await sql`update jeeran.tenancies set end_date = ${end} where id = ${id}`;
  ok(flat.number);
}

/** Fix one row of the status history: its status or its start month. */
export async function updateFlatStatus(form: FormData) {
  const { flat } = await flatContext(form);
  const id = parseId(form.get("id"));
  const status = oneOf(form.get("status"), ["owner", "rented", "empty"] as const);
  const from = parseMonth(form.get("from"));
  if (!id || !status || !from) fail(flat.number, "status");
  const [clash] = await sql`select 1 from jeeran.flat_statuses where flat_id = ${flat.id} and valid_from = ${from} and id <> ${id}`;
  if (clash) fail(flat.number, "statusMonth");
  await sql`update jeeran.flat_statuses set status = ${status}, valid_from = ${from} where id = ${id} and flat_id = ${flat.id}`;
  ok(flat.number);
}

/** Remove one row of the status history. The flat always keeps at least one. */
export async function deleteFlatStatus(statusId: string, form: FormData) {
  const { flat } = await flatContext(form);
  const id = parseId(statusId);
  if (!id) fail(flat.number, "status");
  const [{ n }] = await sql`select count(*)::int as n from jeeran.flat_statuses where flat_id = ${flat.id}`;
  if (n <= 1) fail(flat.number, "lastStatus");
  await sql`delete from jeeran.flat_statuses where id = ${id} and flat_id = ${flat.id}`;
  ok(flat.number);
}

/** Owner-occupied, rented or empty from the 1st of a month. */
export async function setFlatStatus(form: FormData) {
  const { flat } = await flatContext(form);
  const status = oneOf(form.get("status"), ["owner", "rented", "empty"] as const);
  const from = parseMonth(form.get("from"));
  if (!status || !from) fail(flat.number, "status");
  await sql`
    insert into jeeran.flat_statuses (flat_id, status, valid_from) values (${flat.id}, ${status}, ${from})
    on conflict (flat_id, valid_from) do update set status = excluded.status`;
  ok(flat.number);
}
