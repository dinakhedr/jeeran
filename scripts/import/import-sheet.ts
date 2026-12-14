/**
 * Imports the Zayed building's expense workbook (all yearly sheets) into the
 * database.
 *
 *   DATABASE_URL=... npx tsx scripts/import/import-sheet.ts <workbook.xlsx> [--replace]
 *
 * The workbook holds names and phone numbers, so it is never committed: pass
 * its path. --replace deletes the existing Zayed building first. Everything
 * runs in one transaction, and the totals are checked before committing.
 */
import "dotenv/config";
import postgres from "postgres";
import { parseWorkbook, type SheetYear } from "./parse-sheet.ts";
import { categories, categoryFor, FLOOR_NAMES, recurring, zayed } from "./zayed.config.ts";

const [path, ...flags] = process.argv.slice(2);
if (!path) {
  console.error("Usage: import-sheet.ts <workbook.xlsx> [--replace]");
  process.exit(1);
}
const replace = flags.includes("--replace");
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number) => `${y}-${pad(m)}-01`;

function monthlyRate(y: number, m: number): number {
  const d = ymd(y, m);
  const r = [...zayed.fee.rates].filter((x) => x.from <= d).sort((a, b) => b.from.localeCompare(a.from))[0];
  if (!r) return 0;
  return r.unit === "month" ? r.amount : r.unit === "quarter" ? r.amount / 3 : r.amount / 12;
}

function phones(s?: string): { phone: string | null; others: string | null } {
  const parts = (s ?? "").split(/[/،,]/).map((x) => x.replace(/\s+/g, "")).filter(Boolean);
  return { phone: parts[0] ?? null, others: parts.slice(1).join(" / ") || null };
}

function cleanName(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

async function main() {
  const years: SheetYear[] = await parseWorkbook(path);
  for (const y of years) {
    const income = y.payments.filter((p) => p.kind !== "extra").reduce((s, p) => s + p.amount, 0);
    const spent = y.expenses.reduce((s, e) => s + e.amount, 0);
    if (income !== y.statedIncome || spent !== y.statedExpenses) {
      throw new Error(`${y.year}: read income ${income} / expenses ${spent}, sheet says ${y.statedIncome} / ${y.statedExpenses}`);
    }
  }
  const latest = years[years.length - 1];
  const sql = postgres(url!, { prepare: false, max: 1 });

  await sql.begin(async (tx) => {
    const existing = await tx`select id from jeeran.buildings where name_en = ${zayed.building.nameEn}`;
    if (existing.length) {
      if (!replace) throw new Error("The Zayed building is already imported. Re-run with --replace to start over.");
      await tx`delete from jeeran.buildings where id = ${existing[0].id}`;
    }
    const hasDefault = (await tx`select 1 from jeeran.buildings where is_default`).length > 0;
    const b = zayed.building;
    const [building] = await tx`
      insert into jeeran.buildings (name_ar, name_en, instapay_link, is_default, opening_balance, opening_date, dues_start)
      values (${b.nameAr}, ${b.nameEn}, ${b.instapayLink}, ${!hasDefault}, ${b.openingBalance}, ${b.openingDate}, ${b.duesStart})
      returning id`;
    const bid = building.id as string;

    const floorIds: string[] = [];
    for (let level = 0; level < b.floors; level++) {
      const [f] = await tx`
        insert into jeeran.floors (building_id, kind, level, name_ar, name_en)
        values (${bid}, ${level === 0 ? "ground" : "typical"}, ${level}, ${FLOOR_NAMES[level].ar}, ${FLOOR_NAMES[level].en})
        returning id`;
      floorIds.push(f.id);
    }
    const flatIds = new Map<number, string>();
    for (const sf of latest.flats) {
      const level = Math.floor((sf.number - 1) / b.flatsPerFloor);
      const [f] = await tx`insert into jeeran.flats (building_id, floor_id, number) values (${bid}, ${floorIds[level]}, ${sf.number}) returning id`;
      flatIds.set(sf.number, f.id);
    }

    const [fee] = await tx`
      insert into jeeran.fee_types (building_id, name_ar, name_en) values (${bid}, ${zayed.fee.nameAr}, ${zayed.fee.nameEn}) returning id`;
    for (const r of zayed.fee.rates) {
      await tx`insert into jeeran.fee_rates (fee_type_id, amount, unit, effective_from) values (${fee.id}, ${r.amount}, ${r.unit}, ${r.from})`;
    }

    // People and status, from the latest sheet. A flat with only one name and
    // no owner column filled is lived in by that person as owner.
    for (const sf of latest.flats) {
      const flatId = flatIds.get(sf.number)!;
      const ownerName = sf.ownerName ? cleanName(sf.ownerName) : sf.tenantName ? cleanName(sf.tenantName) : null;
      const ownerPhones = phones(sf.ownerName ? sf.ownerPhones : sf.tenantPhones);
      const tenantName = sf.ownerName && sf.tenantName ? cleanName(sf.tenantName) : null;
      const status = !sf.occupied ? "empty" : tenantName ? "rented" : "owner";
      await tx`insert into jeeran.flat_statuses (flat_id, status, valid_from) values (${flatId}, ${status}, ${b.duesStart})`;
      if (ownerName) {
        const [c] = await tx`
          insert into jeeran.contacts (building_id, name, phone, other_phones)
          values (${bid}, ${ownerName}, ${ownerPhones.phone}, ${ownerPhones.others}) returning id`;
        await tx`insert into jeeran.ownerships (flat_id, contact_id) values (${flatId}, ${c.id})`;
      }
      if (tenantName) {
        const p = phones(sf.tenantPhones);
        const [c] = await tx`
          insert into jeeran.contacts (building_id, name, phone, other_phones)
          values (${bid}, ${tenantName}, ${p.phone}, ${p.others}) returning id`;
        await tx`insert into jeeran.tenancies (flat_id, contact_id) values (${flatId}, ${c.id})`;
      }
      // An empty flat that still pays dues keeps paying: "always" override.
      const paysWhileEmpty = status === "empty" && latest.payments.some((p) => p.flat === sf.number && p.kind === "dues");
      if (paysWhileEmpty) {
        await tx`insert into jeeran.flat_fee_overrides (flat_id, fee_type_id, rule) values (${flatId}, ${fee.id}, 'always')`;
      }
    }

    for (const y of years) {
      for (const sf of y.flats) {
        if (sf.label) {
          await tx`insert into jeeran.flat_year_labels (flat_id, year, label) values (${flatIds.get(sf.number)!}, ${y.year}, ${sf.label})`;
        }
      }
      for (const p of y.payments) {
        const flatId = flatIds.get(p.flat)!;
        if (p.kind === "dues") {
          const rate = monthlyRate(y.year, p.month);
          const span = Math.max(1, Math.min(13 - p.month, Math.round(p.amount / rate)));
          await tx`
            insert into jeeran.payments (building_id, flat_id, fee_type_id, paid_on, amount, method, status, covers_from, covers_to, source)
            values (${bid}, ${flatId}, ${fee.id}, ${ymd(y.year, p.month)}, ${p.amount}, 'unknown', 'confirmed',
                    ${ymd(y.year, p.month)}, ${ymd(y.year, p.month + span - 1)}, 'import')`;
        } else if (p.kind === "special") {
          await tx`
            insert into jeeran.payments (building_id, flat_id, paid_on, amount, method, status, note, source)
            values (${bid}, ${flatId}, ${ymd(y.year, 12)}, ${p.amount}, 'unknown', 'confirmed',
                    'Special payment (sheet: extraordinary income). Month not in the sheet.', 'import')`;
        } else {
          await tx`
            insert into jeeran.payments (building_id, flat_id, fee_type_id, paid_on, amount, method, status, note, source)
            values (${bid}, ${flatId}, ${fee.id}, ${ymd(y.year, 12)}, ${p.amount}, 'unknown', 'confirmed',
                    ${zayed.extraPaymentNote}, 'import')`;
        }
      }
    }

    for (const c of zayed.credits) {
      await tx`insert into jeeran.flat_credits (flat_id, amount, granted_on, reason) values (${flatIds.get(c.flat)!}, ${c.amount}, ${c.on}, ${c.reason})`;
    }

    const catIds = new Map<string, string>();
    for (const c of categories) {
      const [row] = await tx`insert into jeeran.expense_categories (building_id, key, name_ar, name_en) values (${bid}, ${c.key}, ${c.ar}, ${c.en}) returning id`;
      catIds.set(c.key, row.id);
    }
    const recurringIds = new Map<string, string>();
    for (const r of recurring) {
      const [row] = await tx`
        insert into jeeran.recurring_expenses (building_id, category_id, fee_type_id, description, unit_amount, unit, default_units, pay_day, starts_on)
        values (${bid}, ${catIds.get(r.category)!}, ${fee.id}, ${r.description}, ${r.unitAmount}, ${r.unit}, ${r.defaultUnits}, ${r.payDay}, ${r.startsOn})
        returning id`;
      recurringIds.set(r.match, row.id);
    }
    for (const y of years) {
      for (const e of y.expenses) {
        const on = ymd(y.year, e.month);
        const r = recurring.find((x) => e.description.includes(x.match) && on >= x.startsOn);
        const units = r && e.amount % r.unitAmount === 0 ? e.amount / r.unitAmount : null;
        await tx`
          insert into jeeran.expenses (building_id, category_id, fee_type_id, spent_on, amount, description, source, recurring_id, for_month, units)
          values (${bid}, ${catIds.get(categoryFor(e.description))!}, ${fee.id}, ${on}, ${e.amount}, ${e.description}, 'import',
                  ${r ? recurringIds.get(r.match)! : null}, ${r ? on : null}, ${units})`;
      }
    }

    const [{ balance }] = await tx`
      select (select opening_balance from jeeran.buildings where id = ${bid})
           + coalesce((select sum(amount) from jeeran.payments where building_id = ${bid} and status = 'confirmed'), 0)
           - coalesce((select sum(amount) from jeeran.expenses where building_id = ${bid}), 0) as balance`;
    const diff = zayed.confirmedBalance.amount - Number(balance);
    if (diff !== 0) {
      await tx`insert into jeeran.balance_adjustments (building_id, made_on, amount, reason)
               values (${bid}, ${zayed.confirmedBalance.adjustmentOn}, ${diff}, ${zayed.confirmedBalance.reason})`;
    }

    console.log("Imported", years.map((y) => y.year).join(", "));
    for (const y of years) {
      const income = y.payments.reduce((s, p) => s + p.amount, 0);
      const spent = y.expenses.reduce((s, e) => s + e.amount, 0);
      console.log(`  ${y.year}: collected ${income}, spent ${spent}`);
    }
    console.log(`  Ledger balance ${balance}, adjustment ${diff}, closing ${Number(balance) + diff}`);
  });
  await sql.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
