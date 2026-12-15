import type { Messages } from "./i18n/messages";
import { monthNumber, yearOf, type Month } from "./ledger";

// Western digits in both languages (decided on the mockups), thousands with a comma.
const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1300 -> "1,300"; 33.33 -> "33.33". Shows decimals only when there are any. */
export function amount(n: number): string {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return whole ? nf0.format(Math.round(n)) : nf2.format(n);
}

export function money(n: number, t: Messages, locale: "ar" | "en"): string {
  return locale === "en" ? `${t.currency} ${amount(n)}` : `${amount(n)} ${t.currency}`;
}

export function monthLabel(m: Month, t: Messages, short = false): string {
  const names = short ? t.monthsShort : t.months;
  return `${names[monthNumber(m) - 1]} ${yearOf(m)}`;
}

/** Phone link that works for Egyptian and international numbers. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function whatsappHref(phone: string): string {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `20${d.slice(1)}`; // Egyptian local number
  return `https://wa.me/${d}`;
}

type Contact = { name: string; phone: string | null; end?: string | null };

/**
 * WhatsApp reminder for a late flat: to the tenant if the flat is rented, otherwise the owner.
 * Returns null when nobody has a phone saved.
 */
export function reminderHref(
  t: Messages,
  flat: { number: number; status: string | null; unpaid: number; owner: Contact | null; tenants: Contact[] },
  locale: "ar" | "en",
  instapayLink: string | null,
): string | null {
  const tenant = flat.tenants.find((x) => !x.end && x.phone);
  const to = flat.status === "rented" && tenant ? tenant : flat.owner?.phone ? flat.owner : tenant;
  if (!to?.phone) return null;
  const text = t.remindText(to.name.split(/\s+/)[0], flat.number, money(flat.unpaid, t, locale), instapayLink ?? "");
  return `${whatsappHref(to.phone)}?text=${encodeURIComponent(text)}`;
}
