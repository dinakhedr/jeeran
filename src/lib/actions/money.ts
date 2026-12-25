"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { currentBuilding } from "@/lib/building";
import { currentMonth, FEE_COLORS, getCreditPlan, todayCairo } from "@/lib/data";
import { sql } from "@/lib/db";
import { monthFromDate, monthToDate, month, spreadCredit, toCents, yearOf } from "@/lib/ledger";
import { oneOf, parseAmount, parseDate, parseId, parseInt, parseMonth, parseText, payDate } from "@/lib/validate";

export type FormState = { error?: string } | undefined;

/** Every server function starts here: signed-in admin, and the building they are working in. */
async function context() {
  await requireAdmin();
  const b = await currentBuilding();
  if (!b) redirect("/more");
  return b;
}

const done = () => revalidatePath("/", "layout");

// ---------------------------------------------------------------- payments

export async function recordPayment(_: FormState, form: FormData): Promise<FormState> {
  const b = await context();
  const number = parseInt(form.get("flat"), 1, 9999);
  const feeId = parseId(form.get("fee"));
  const amount = parseAmount(form.get("amount"));
  const method = oneOf(form.get("method"), ["instapay", "cash"] as const);
  const paidOn = parseDate(form.get("paidOn"));
  const coversFrom = form.get("coversFrom") ? parseMonth(form.get("coversFrom")) : null;
  const coversTo = form.get("coversTo") ? parseMonth(form.get("coversTo")) : null;
  const payer = form.get("payer") ? parseId(form.get("payer")) : null;
  const note = form.get("note") ? parseText(form.get("note"), 500) : null;

  if (!number || !feeId) return { error: "flat" };
  if (!amount) return { error: "amount" };
  if (!method) return { error: "method" };
  if (!paidOn || paidOn > todayCairo()) return { error: "date" };
  if ((form.get("coversFrom") && !coversFrom) || (form.get("coversTo") && !coversTo) || (coversFrom && coversTo && coversFrom > coversTo)) {
    return { error: "months" };
  }
  if (form.get("note") && !note) return { error: "note" };

  const [flat] = await sql`select id from jeeran.flats where building_id = ${b.id} and number = ${number}`;
  const [fee] = await sql`select id, allow_prepay_next_year from jeeran.fee_types where building_id = ${b.id} and id = ${feeId} and active`;
  if (!flat || !fee) return { error: "flat" };
  // A payment covers this year at most, or next year too if the fee allows prepaying.
  const lastYear = yearOf(currentMonth()) + (fee.allow_prepay_next_year ? 1 : 0);
  if (coversTo && coversTo > monthToDate(month(lastYear, 12))) return { error: "months" };
  if (payer) {
    const [ok] = await sql`
      select 1 from jeeran.ownerships where flat_id = ${flat.id} and contact_id = ${payer}
      union all select 1 from jeeran.tenancies where flat_id = ${flat.id} and contact_id = ${payer}`;
    if (!ok) return { error: "payer" };
  }
  await sql`
    insert into jeeran.payments (building_id, flat_id, fee_type_id, paid_on, amount, method, status, covers_from, covers_to, payer_contact_id, note, source)
    values (${b.id}, ${flat.id}, ${fee.id}, ${paidOn}, ${amount}, ${method}, 'confirmed', ${coversFrom}, ${coversTo}, ${payer}, ${note}, 'app')`;
  done();
  redirect(`/flats/${number}?saved=payment`);
}

/** Only payments recorded in the app can be deleted; the sheet's history stays. */
export async function deletePayment(form: FormData) {
  const b = await context();
  const id = parseId(form.get("id"));
  if (id) await sql`delete from jeeran.payments where id = ${id} and building_id = ${b.id} and source in ('app', 'resident') and credit_paid_on is null`;
  done();
  const back = String(form.get("back") ?? "");
  redirect(/^\/(?![\/\\])/.test(back) ? back : "/payments");
}

/**
 * Allocate a flat's credit to exactly these later months ("2027-01", ...).
 * Each month gets its own payment row dated in that month, and the credit
 * shrinks by the same amount, so the building's total never changes. Months
 * left out go back to credit, on the day the money was received.
 */
export async function allocateCredit(flatNumber: number, chosen: string[]): Promise<{ error?: string }> {
  const b = await context();
  const number = parseInt(String(flatNumber), 1, 9999);
  const dates = Array.isArray(chosen) && chosen.length <= 24 ? chosen.map((m) => parseMonth(m)) : [null];
  if (!number || dates.some((d) => d === null)) return { error: "invalid" };
  const now = currentMonth();

  const ok = await sql.begin(async (tx) => {
    // One change at a time per flat.
    const [flat] = await tx`select id from jeeran.flats where building_id = ${b.id} and number = ${number} for update`;
    const plan = flat && (await getCreditPlan(b, flat.id, now));
    if (!plan) return false;
    const spread = spreadCredit(plan.options, plan.creditCents, dates.map((d) => monthFromDate(d!)));
    if (!spread) return false;

    // First put everything allocated to later months back as credit.
    const back = await tx`
      select id, amount, credit_paid_on from jeeran.payments
      where flat_id = ${flat.id} and fee_type_id = ${plan.feeId} and status = 'confirmed'
        and credit_paid_on is not null and paid_on > ${monthToDate(now)}::date
      order by paid_on for update`;
    for (const r of back) {
      const merged = await tx`
        update jeeran.payments set amount = amount + ${r.amount}
        where id = (
          select c.id from jeeran.payments c join jeeran.payments r on r.id = ${r.id}
          where c.flat_id = r.flat_id and c.fee_type_id = r.fee_type_id and c.status = r.status
            and c.credit_paid_on is null and c.covers_from is null and c.covers_to is null and c.paid_on = r.credit_paid_on
            and c.method = r.method and c.source = r.source and c.payer_contact_id is not distinct from r.payer_contact_id
            and c.claimed_by is not distinct from r.claimed_by
            and c.note is not distinct from r.note and c.reference is not distinct from r.reference
          limit 1)`;
      if (merged.count) await tx`delete from jeeran.payments where id = ${r.id}`;
      else await tx`update jeeran.payments set paid_on = credit_paid_on, covers_from = null, covers_to = null, credit_paid_on = null where id = ${r.id}`;
    }

    // Then take each month's share from the payments holding the credit:
    // those recorded without months first, newest first.
    const rows = await tx`
      select id, amount from jeeran.payments
      where flat_id = ${flat.id} and fee_type_id = ${plan.feeId} and status = 'confirmed'
        and credit_paid_on is null and paid_on >= ${monthToDate(b.duesStart)}::date
      order by covers_to is null desc, paid_on desc, created_at desc for update`;
    const sources = rows.map((r) => ({ id: r.id as string, had: toCents(r.amount), left: toCents(r.amount) }));
    const money = (cents: number) => (cents / 100).toFixed(2);
    for (const s of spread) {
      let need = s.cents;
      for (const src of sources) {
        const take = Math.min(need, src.left);
        if (take <= 0) continue;
        await tx`
          insert into jeeran.payments (building_id, flat_id, fee_type_id, paid_on, amount, method, status, covers_from, covers_to,
                                       payer_contact_id, reference, note, source, created_at, claimed_by, credit_paid_on)
          select building_id, flat_id, fee_type_id, ${monthToDate(s.month)}, ${money(take)}, method, status, ${monthToDate(s.month)}, ${monthToDate(s.month)},
                 payer_contact_id, reference, note, source, created_at, claimed_by, paid_on
          from jeeran.payments where id = ${src.id}`;
        src.left -= take;
        need -= take;
      }
      if (need > 0) throw new Error("credit does not match its payments");
    }
    for (const src of sources) {
      if (src.left === src.had) continue;
      if (src.left === 0) await tx`delete from jeeran.payments where id = ${src.id}`;
      else await tx`update jeeran.payments set amount = ${money(src.left)} where id = ${src.id}`;
    }
    return true;
  });
  if (!ok) return { error: "invalid" };
  done();
  return {};
}

/** An "I've paid" from a resident: confirming counts it; rejecting keeps it out of the accounts. */
export async function reviewClaim(form: FormData) {
  const b = await context();
  const id = parseId(form.get("id"));
  const decision = oneOf(form.get("decision"), ["confirm", "reject"] as const);
  if (id && decision) {
    await sql`
      update jeeran.payments set status = ${decision === "confirm" ? "confirmed" : "rejected"}
      where id = ${id} and building_id = ${b.id} and status = 'pending'`;
  }
  done();
  const back = String(form.get("back") ?? "");
  redirect(/^\/(?![\/\\])/.test(back) ? back : "/payments");
}

// ---------------------------------------------------------------- expenses

async function checkRefs(buildingId: string, categoryId: string | null, fundId: string | null) {
  if (categoryId) {
    const [c] = await sql`select 1 from jeeran.expense_categories where id = ${categoryId} and building_id = ${buildingId}`;
    if (!c) return false;
  }
  if (fundId) {
    const [f] = await sql`select 1 from jeeran.fee_types where id = ${fundId} and building_id = ${buildingId}`;
    if (!f) return false;
  }
  return true;
}

export async function addExpense(_: FormState, form: FormData): Promise<FormState> {
  const b = await context();
  const type = oneOf(form.get("type"), ["oneoff", "recurring"] as const);
  const description = parseText(form.get("description"), 200);
  const amount = parseAmount(form.get("amount"));
  const categoryId = form.get("category") ? parseId(form.get("category")) : null;
  const fundId = form.get("fund") ? parseId(form.get("fund")) : null;
  if (!type) return { error: "type" };
  if (!description) return { error: "description" };
  if (!amount) return { error: "amount" };
  if (!(await checkRefs(b.id, categoryId, fundId))) return { error: "category" };

  if (type === "oneoff") {
    const spentOn = parseDate(form.get("spentOn"));
    const method = form.get("method") ? oneOf(form.get("method"), ["instapay", "cash"] as const) : null;
    if (!spentOn || spentOn > todayCairo()) return { error: "date" };
    await sql`
      insert into jeeran.expenses (building_id, category_id, fee_type_id, spent_on, amount, description, method, source)
      values (${b.id}, ${categoryId}, ${fundId}, ${spentOn}, ${amount}, ${description}, ${method}, 'app')`;
  } else {
    const unit = oneOf(form.get("unit"), ["week", "month"] as const);
    const payDay = form.get("payDay") === "last" ? null : parseInt(form.get("payDay"), 1, 28);
    const startsOn = parseMonth(form.get("startsOn"));
    if (!unit) return { error: "unit" };
    if (form.get("payDay") !== "last" && payDay === null) return { error: "payDay" };
    if (!startsOn) return { error: "startsOn" };
    await sql`
      insert into jeeran.recurring_expenses (building_id, category_id, fee_type_id, description, unit_amount, unit, default_units, pay_day, starts_on)
      values (${b.id}, ${categoryId}, ${fundId}, ${description}, ${amount}, ${unit}, ${unit === "week" ? 4 : 1}, ${payDay}, ${startsOn})`;
  }
  done();
  redirect(`/expenses?saved=expense`);
}

/** Only expenses added in the app can be deleted. */
export async function deleteExpense(form: FormData) {
  const b = await context();
  const id = parseId(form.get("id"));
  if (id) await sql`delete from jeeran.expenses where id = ${id} and building_id = ${b.id} and source = 'app' and recurring_id is null`;
  done();
  redirect("/expenses");
}

/** Mark one month of a recurring expense as paid, with the number of weeks it had. */
export async function markRecurringPaid(recurringId: string, forMonth: string, units: number) {
  const b = await context();
  const id = parseId(recurringId);
  const m = parseMonth(forMonth);
  const n = parseInt(String(units), 1, 6);
  if (!id || !m || !n) return { error: "invalid" };
  const [r] = await sql`
    select id, category_id, fee_type_id, description, unit_amount, unit, pay_day, starts_on
    from jeeran.recurring_expenses where id = ${id} and building_id = ${b.id}`;
  if (!r) return { error: "invalid" };
  const starts = r.starts_on instanceof Date ? r.starts_on.toISOString().slice(0, 10) : String(r.starts_on);
  if (m < starts) return { error: "invalid" };
  const count = r.unit === "week" ? n : 1;
  const today = todayCairo();
  const due = payDate(m, r.pay_day ?? null);
  const spentOn = due > today ? today : due;
  await sql`
    insert into jeeran.expenses (building_id, category_id, fee_type_id, spent_on, amount, description, recurring_id, for_month, units, source)
    values (${b.id}, ${r.category_id}, ${r.fee_type_id}, ${spentOn}, ${Number(r.unit_amount) * count}, ${r.description}, ${r.id}, ${m}, ${count}, 'app')
    on conflict (recurring_id, for_month) where recurring_id is not null do nothing`;
  done();
  return {};
}

export async function undoRecurringPaid(recurringId: string, forMonth: string) {
  const b = await context();
  const id = parseId(recurringId);
  const m = parseMonth(forMonth);
  if (!id || !m) return { error: "invalid" };
  await sql`delete from jeeran.expenses where building_id = ${b.id} and recurring_id = ${id} and for_month = ${m}`;
  done();
  return {};
}

export async function setRecurringPayDay(form: FormData) {
  const b = await context();
  const id = parseId(form.get("id"));
  const payDay = form.get("payDay") === "last" ? null : parseInt(form.get("payDay"), 1, 28);
  if (id && (payDay !== null || form.get("payDay") === "last")) {
    await sql`update jeeran.recurring_expenses set pay_day = ${payDay} where id = ${id} and building_id = ${b.id}`;
  }
  done();
  redirect(`/expenses?y=${encodeURIComponent(String(form.get("y") ?? ""))}`);
}

export async function stopRecurring(form: FormData) {
  const b = await context();
  const id = parseId(form.get("id"));
  if (id) {
    await sql`update jeeran.recurring_expenses set active = false, ends_on = ${todayCairo()} where id = ${id} and building_id = ${b.id}`;
  }
  done();
  redirect("/expenses");
}

// ---------------------------------------------------------------- fees

export async function addRate(form: FormData) {
  const b = await context();
  const feeId = parseId(form.get("fee"));
  const amount = parseAmount(form.get("amount"));
  const unit = oneOf(form.get("unit"), ["month", "quarter", "year"] as const);
  const from = parseMonth(form.get("from"));
  if (!feeId || !amount || !unit || !from) redirect(`/fees?error=rate`);
  const [fee] = await sql`select id from jeeran.fee_types where id = ${feeId} and building_id = ${b.id}`;
  if (!fee) redirect(`/fees?error=rate`);
  await sql`
    insert into jeeran.fee_rates (fee_type_id, amount, unit, effective_from) values (${feeId}, ${amount}, ${unit}, ${from})
    on conflict (fee_type_id, effective_from) do update set amount = excluded.amount, unit = excluded.unit`;
  done();
  redirect(`/fees?saved=rate`);
}

/** Only an upcoming rate can be removed; past rates are history. */
export async function deleteRate(form: FormData) {
  const b = await context();
  const id = parseId(form.get("id"));
  if (id) {
    await sql`
      delete from jeeran.fee_rates r using jeeran.fee_types t
      where r.id = ${id} and t.id = r.fee_type_id and t.building_id = ${b.id} and r.effective_from > ${monthToDate(currentMonth())}`;
  }
  done();
  redirect("/fees");
}

export async function saveWhoPays(form: FormData) {
  const b = await context();
  const feeId = parseId(form.get("fee"));
  if (!feeId) redirect("/fees");
  const [fee] = await sql`select id from jeeran.fee_types where id = ${feeId} and building_id = ${b.id}`;
  if (!fee) redirect("/fees");
  const statuses = (["owner", "rented", "empty"] as const).filter((s) => form.get(`status_${s}`) === "on");
  const flats = await sql`select id from jeeran.flats where building_id = ${b.id}`;
  await sql.begin(async (tx) => {
    await tx`update jeeran.fee_types set paying_statuses = ${statuses}::jeeran.flat_status[] where id = ${feeId}`;
    for (const f of flats) {
      const rule = oneOf(form.get(`flat_${f.id}`), ["default", "exempt", "always"] as const) ?? "default";
      if (rule === "default") await tx`delete from jeeran.flat_fee_overrides where flat_id = ${f.id} and fee_type_id = ${feeId}`;
      else
        await tx`
          insert into jeeran.flat_fee_overrides (flat_id, fee_type_id, rule) values (${f.id}, ${feeId}, ${rule})
          on conflict (flat_id, fee_type_id) do update set rule = excluded.rule`;
    }
  });
  done();
  redirect("/fees?saved=whoPays");
}

/** Name, banner colour and payment rules of a fee type. Rates and who pays have their own screens. */
export async function updateFeeType(_: FormState, form: FormData): Promise<FormState> {
  const b = await context();
  const feeId = parseId(form.get("fee"));
  const nameAr = parseText(form.get("nameAr"), 60);
  const nameEn = parseText(form.get("nameEn"), 60);
  const color = oneOf(form.get("color"), FEE_COLORS);
  const payOptions = (["month", "quarter", "year"] as const).filter((u) => form.get(`pay_${u}`) === "on");
  const dueDay = parseInt(form.get("dueDay"), 1, 28);
  const graceDays = parseInt(form.get("graceDays") || "0", 0, 60);
  const prepay = form.get("prepay") === "on";
  if (!feeId) redirect("/fees");
  if (!nameAr || !nameEn) return { error: "name" };
  if (!color) return { error: "invalid" };
  if (payOptions.length === 0) return { error: "payOptions" };
  if (dueDay === null) return { error: "dueDay" };
  if (graceDays === null) return { error: "graceDays" };
  const rows = await sql`
    update jeeran.fee_types set name_ar = ${nameAr}, name_en = ${nameEn}, color = ${color},
      pay_options = ${payOptions}::jeeran.rate_unit[], due_day = ${dueDay}, grace_days = ${graceDays}, allow_prepay_next_year = ${prepay}
    where id = ${feeId} and building_id = ${b.id} and kind = 'regular' returning id`;
  if (rows.length === 0) redirect("/fees");
  done();
  redirect("/fees?saved=fee");
}

export async function addFeeType(_: FormState, form: FormData): Promise<FormState> {
  const b = await context();
  const nameAr = parseText(form.get("nameAr"), 60);
  const nameEn = parseText(form.get("nameEn"), 60);
  const amount = parseAmount(form.get("amount"));
  const unit = oneOf(form.get("unit"), ["month", "quarter", "year"] as const);
  const from = parseMonth(form.get("from"));
  if (!nameAr || !nameEn) return { error: "name" };
  if (!amount || !unit) return { error: "amount" };
  if (!from) return { error: "startsOn" };
  await sql.begin(async (tx) => {
    const [fee] = await tx`insert into jeeran.fee_types (building_id, name_ar, name_en) values (${b.id}, ${nameAr}, ${nameEn}) returning id`;
    await tx`insert into jeeran.fee_rates (fee_type_id, amount, unit, effective_from) values (${fee.id}, ${amount}, ${unit}, ${from})`;
  });
  done();
  redirect("/fees?saved=fee");
}
