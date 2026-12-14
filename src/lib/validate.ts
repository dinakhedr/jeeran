/** Form value parsers shared by the server functions. Each returns null when the value is not acceptable. */

const MAX_AMOUNT = 10_000_000;

/** "1,250.5" -> 1250.5. Positive, at most 2 decimals. Accepts Arabic-Indic digits too. */
export function parseAmount(v: FormDataEntryValue | null | undefined): number | null {
  if (typeof v !== "string") return null;
  const s = toWestern(v).replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= MAX_AMOUNT ? n : null;
}

/** A real calendar date, YYYY-MM-DD, between 2000 and 2100. */
export function parseDate(v: FormDataEntryValue | null | undefined): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return y >= 2000 && y <= 2100 ? v : null;
}

/** "2026-03" -> "2026-03-01". */
export function parseMonth(v: FormDataEntryValue | null | undefined): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}$/.test(v)) return null;
  return parseDate(`${v}-01`);
}

export function parseText(v: FormDataEntryValue | null | undefined, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().replace(/\s+/g, " ");
  return s.length > 0 && s.length <= max ? s : null;
}

export function parseInt(v: FormDataEntryValue | null | undefined, min: number, max: number): number | null {
  if (typeof v !== "string" || !/^\d+$/.test(toWestern(v))) return null;
  const n = Number(toWestern(v));
  return n >= min && n <= max ? n : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseId(v: FormDataEntryValue | null | undefined): string | null {
  return typeof v === "string" && UUID.test(v) ? v : null;
}

export function oneOf<T extends string>(v: FormDataEntryValue | null | undefined, options: readonly T[]): T | null {
  return typeof v === "string" && (options as readonly string[]).includes(v) ? (v as T) : null;
}

/** Phone: empty is allowed (returns ""), else 7-15 digits with an optional leading +. */
export function parsePhone(v: FormDataEntryValue | null | undefined): string | null {
  if (typeof v !== "string") return null;
  const s = toWestern(v).replace(/[\s\-()]/g, "");
  if (s === "") return "";
  return /^\+?\d{7,15}$/.test(s) ? s : null;
}

function toWestern(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
}

/** Day a recurring expense is paid in a month: its pay day, or the month's last day. */
export function payDate(monthStart: string, payDay: number | null): string {
  const [y, m] = monthStart.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const d = payDay === null ? last : Math.min(payDay, last);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
