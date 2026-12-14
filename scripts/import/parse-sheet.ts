/**
 * Reads the building's yearly expense workbook (one sheet per year) into plain
 * records. The sheets changed layout over the years, so columns are found by
 * their Arabic headers, and every year is checked against the totals the sheet
 * itself shows. Nothing here touches the database.
 */
import ExcelJS from "exceljs";

export type SheetFlat = {
  number: number;
  label: string; // name(s) as written that year
  ownerName?: string;
  ownerPhones?: string;
  tenantName?: string;
  tenantPhones?: string;
  occupied?: boolean; // only known for sheets with a status column
};

export type SheetPayment = {
  flat: number;
  month: number; // 1-12, month the money is recorded under
  amount: number;
  kind: "dues" | "special" | "extra";
  coversMonths: number; // months of dues the sheet column stands for
};

export type SheetExpense = {
  month: number;
  amount: number;
  description: string;
};

export type SheetYear = {
  year: number;
  flats: SheetFlat[];
  payments: SheetPayment[];
  expenses: SheetExpense[];
  statedIncome: number;
  statedExpenses: number;
};

const MONTHS_AR = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object" && v !== null) {
    const o = v as { result?: unknown; richText?: { text: string }[]; text?: string };
    if ("result" in o) return text(o.result);
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (typeof o.text === "string") return o.text;
    if (v instanceof Date) return v.toISOString();
  }
  return String(v).trim();
}

function num(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "object" && v !== null && "result" in v) return num((v as { result: unknown }).result);
  const s = String(v).trim().replace(/^\+/, "");
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return null;
}

function cellValue(ws: ExcelJS.Worksheet, r: number, c: number): unknown {
  const cell = ws.getRow(r).getCell(c);
  // Merged ranges (a quarter spread over 3 month columns) hold the value once.
  if (cell.isMerged && cell.master.address !== cell.address) return null;
  return cell.value;
}

function cleanDescription(s: string): string {
  return s.replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
}

function splitPhones(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

export function parseYearSheet(ws: ExcelJS.Worksheet, year: number): SheetYear {
  // 1. Find the header row: the one holding "بيان المصروفات".
  let headerRow = 0;
  let expDescCol = 0;
  for (let r = 1; r <= 6 && !headerRow; r++) {
    ws.getRow(r).eachCell((cell, c) => {
      if (text(cell.value) === "بيان المصروفات") {
        headerRow = r;
        expDescCol = c;
      }
    });
  }
  if (!headerRow) throw new Error(`${year}: header row not found`);
  const totalsRow = headerRow - 1;

  const headers = new Map<number, string>();
  ws.getRow(headerRow).eachCell((cell, c) => {
    const v = cell.value;
    headers.set(c, v instanceof Date ? `date:${v.getUTCMonth() + 1}` : text(v));
  });
  const find = (pred: (h: string) => boolean, before = Infinity) => {
    for (const [c, h] of [...headers.entries()].sort((a, b) => a[0] - b[0])) {
      if (c < before && pred(h)) return c;
    }
    return 0;
  };

  const flatCol = find((h) => h === "الرقم" || h.includes("بيان الشقق"), expDescCol);
  const ownerCol = find((h) => h.startsWith("إسم صاحب الشقة"), expDescCol);
  const tenantCol = find((h) => h === "إسم المستأجر", expDescCol);
  const statusCol = find((h) => h === "الحالة", expDescCol);
  const specialCol = find((h) => h === "الإيرادات الغير عادية", expDescCol);
  const incomeTotalCol = find((h) => h.startsWith("إجمالي المتحصلات"), expDescCol);
  const expTotalCol = find((h) => h === "إجمالي المصروفات");
  if (!flatCol || !ownerCol || !incomeTotalCol || !expTotalCol) {
    throw new Error(`${year}: expected columns missing`);
  }
  const phoneCols = [...headers.entries()]
    .filter(([c, h]) => c < expDescCol && h.startsWith("تليفون"))
    .map(([c]) => c)
    .sort((a, b) => a - b);

  // Income columns: 12 month columns, or 4 quarter columns ("يناير/مارس").
  const incomeCols: { col: number; month: number; covers: number }[] = [];
  for (const [c, h] of [...headers.entries()].sort((a, b) => a[0] - b[0])) {
    if (c >= incomeTotalCol || c <= ownerCol) continue;
    const first = MONTHS_AR.findIndex((m) => h.startsWith(m));
    if (first < 0) continue;
    const isQuarter = /[/:]/.test(h);
    incomeCols.push({ col: c, month: first + 1, covers: isQuarter ? 3 : 1 });
  }
  if (incomeCols.length !== 12 && incomeCols.length !== 4) {
    throw new Error(`${year}: found ${incomeCols.length} income columns`);
  }

  // 2. Flats: rows below the header whose flat column holds a flat number.
  const flats: SheetFlat[] = [];
  const payments: SheetPayment[] = [];
  for (let r = headerRow + 1; r <= headerRow + 40; r++) {
    const raw = text(cellValue(ws, r, flatCol));
    const m = raw.match(/(\d+)/);
    if (!m) continue;
    const number = Number(m[1]);
    if (!(number >= 1 && number <= 500)) continue;
    const ownerName = text(cellValue(ws, r, ownerCol)) || undefined;
    const tenantName = tenantCol ? text(cellValue(ws, r, tenantCol)) || undefined : undefined;
    const flat: SheetFlat = {
      number,
      label: [raw.includes("مؤجرة") ? "مؤجرة" : "", ownerName ?? "", tenantName ? `< ${tenantName}` : ""]
        .filter(Boolean)
        .join(" "),
      ownerName,
      tenantName,
    };
    if (phoneCols[0]) flat.ownerPhones = splitPhones(text(cellValue(ws, r, phoneCols[0]))) || undefined;
    if (phoneCols[1]) flat.tenantPhones = splitPhones(text(cellValue(ws, r, phoneCols[1]))) || undefined;
    if (statusCol) flat.occupied = text(cellValue(ws, r, statusCol)) !== "";
    flats.push(flat);

    for (const ic of incomeCols) {
      const v = num(cellValue(ws, r, ic.col));
      if (v && v > 0) payments.push({ flat: number, month: ic.month, amount: v, kind: "dues", coversMonths: ic.covers });
    }
    if (specialCol) {
      const v = num(cellValue(ws, r, specialCol));
      if (v && v > 0) payments.push({ flat: number, month: 12, amount: v, kind: "special", coversMonths: 0 });
    }
    // An unnamed note column right after the income total ("+200").
    const note = text(cellValue(ws, r, incomeTotalCol + 1));
    if (!headers.get(incomeTotalCol + 1) && /^\+\d+$/.test(note)) {
      payments.push({ flat: number, month: 12, amount: Number(note.slice(1)), kind: "extra", coversMonths: 0 });
    }
  }

  // 3. Expenses: rows with a description; every number between the
  // description and the total column is an amount (the last such column,
  // if not a month, is the year's "extraordinary" column, dated December).
  const expenses: SheetExpense[] = [];
  for (let r = headerRow + 1; r <= headerRow + 60; r++) {
    const desc = text(cellValue(ws, r, expDescCol));
    if (!desc) continue;
    let rowSum = 0;
    for (let c = expDescCol + 1; c < expTotalCol; c++) {
      const v = num(cellValue(ws, r, c));
      if (!v || v <= 0) continue;
      const month = Math.min(12, c - expDescCol);
      expenses.push({ month, amount: v, description: cleanDescription(desc) });
      rowSum += v;
    }
    const stated = num(cellValue(ws, r, expTotalCol)) ?? 0;
    if (Math.abs(stated - rowSum) > 0.001) {
      throw new Error(`${year}: expense row ${r} adds to ${rowSum}, sheet says ${stated}`);
    }
  }

  const statedIncome = num(cellValue(ws, totalsRow, incomeTotalCol)) ?? 0;
  const statedExpenses = num(cellValue(ws, totalsRow, expTotalCol)) ?? 0;
  return { year, flats, payments, expenses, statedIncome, statedExpenses };
}

export async function parseWorkbook(path: string): Promise<SheetYear[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const years: SheetYear[] = [];
  for (const ws of wb.worksheets) {
    const year = Number(ws.name.trim());
    if (!Number.isInteger(year) || year < 2000) continue;
    years.push(parseYearSheet(ws, year));
  }
  return years.sort((a, b) => a.year - b.year);
}
