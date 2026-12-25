import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ChevronDown, PencilIcon, PhoneIcon, PlusIcon, WhatsAppIcon } from "@/components/Icons";
import { SavedNotice } from "@/components/Notice";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { ScreenHeader } from "@/components/ScreenHeader";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getFlatDetail, type Person, type YearHistory } from "@/lib/data";
import { amount, monthLabel, reminderHref, telHref, whatsappHref } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { AllocateCredit } from "./AllocateCredit";
import type { Messages } from "@/lib/i18n/messages";
import { monthFromDate, monthNumber, yearOf } from "@/lib/ledger";

function PersonCard({ p, role, t }: { p: Person; role: "owner" | "tenant" | "past"; t: Messages }) {
  const phone = p.phone;
  const styles = {
    owner: "bg-owner-soft border-indigo",
    tenant: "bg-tenant-soft border-tenant-ink",
    past: "bg-past-soft border-past-line",
  }[role];
  const since = p.start ? monthLabel(monthFromDate(p.start), t, true) : null;
  const until = p.end ? monthLabel(monthFromDate(p.end), t, true) : null;
  return (
    <div className={`flex items-center gap-2.5 rounded-[14px] border-s-4 p-3 ${styles}`}>
      <div className="flex min-w-0 grow flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          {role === "owner" && <span className="rounded-full bg-white px-2.5 py-[3px] text-12 font-bold text-indigo">{t.owner}</span>}
          {role === "tenant" && (
            <>
              <span className="rounded-full bg-white px-2.5 py-[3px] text-12 font-bold text-tenant-ink">{t.tenant}</span>
              <span className="rounded-full bg-green-badge px-2.5 py-[3px] text-12 font-bold text-green-ink">{t.active}</span>
            </>
          )}
          {role === "past" && <span className="rounded-full bg-[#E4E4EC] px-2.5 py-[3px] text-12 font-bold text-muted">{t.inactive}</span>}
        </span>
        <span className={`truncate text-16 font-bold ${role === "past" ? "text-muted" : ""}`}>{p.name}</span>
        <span className="truncate text-13 text-muted">
          {phone ? <span dir="ltr">{phone}</span> : t.noPhone}
          {role === "tenant" && since && ` · ${t.since(since)}`}
          {role === "past" && since && ` · ${since} - ${until ?? ""}`}
        </span>
      </div>
      {phone && role !== "past" && (
        <>
          <a href={telHref(phone)} aria-label={t.call} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white">
            <PhoneIcon />
          </a>
          <a href={whatsappHref(phone)} target="_blank" rel="noreferrer" aria-label={t.whatsapp} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white">
            <WhatsAppIcon />
          </a>
        </>
      )}
    </div>
  );
}

function badge(y: YearHistory, ledgerYear: boolean, t: Messages, upcoming = false) {
  if (y.due <= 0.004 && y.paid <= 0.004) return { text: upcoming ? t.upcoming : t.notCharged, cls: "bg-[#E4E4EC] text-muted" };
  if (y.paid + 0.004 >= y.due) return { text: t.paidInFull, cls: "bg-green-badge text-green-ink" };
  if (upcoming && y.paid <= 0.004) return { text: t.upcoming, cls: "bg-[#E4E4EC] text-muted" };
  if (y.paid <= 0.004) return { text: ledgerYear ? t.unpaid : t.noPayments, cls: ledgerYear ? "bg-red-soft text-red-ink" : "bg-[#E4E4EC] text-muted" };
  return { text: t.partPaid, cls: "bg-amber-soft text-amber-dark" };
}

export default async function FlatPage({ params, searchParams }: PageProps<"/flats/[number]">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { number } = await params;
  const { saved } = await searchParams;
  const now = currentMonth();
  const flat = /^\d+$/.test(number) ? await getFlatDetail(building, Number(number), now) : null;
  if (!flat) notFound();

  const statusText = flat.status === "rented" ? t.rented : flat.status === "empty" ? t.empty : flat.status === "owner" ? t.ownerOccupied : "";
  const active = flat.tenants.filter((x) => !x.end);
  const past = flat.tenants.filter((x) => x.end);
  const ledgerStart = yearOf(building.duesStart);
  const remind = flat.unpaid > 0.004 ? reminderHref(t, flat, locale, building.instapayLink) : null;

  return (
    <>
      <ScreenHeader
        title={t.flatN(flat.number)}
        subtitle={locale === "ar" ? flat.floorAr : flat.floorEn}
        backHref="/flats"
        backLabel={t.back}
      >
        {statusText && <span className="rounded-full bg-white px-3 py-1.5 text-13 font-bold text-indigo">{statusText}</span>}
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] rounded-[22px] bg-indigo px-4 pt-[18px] pb-4 text-white">
        <div className="flex flex-col gap-1.5 pe-3">
          <span className="truncate text-12 text-lilac-2">{t.unpaid}</span>
          <Money value={flat.unpaid} currency={t.currency} className="text-20 font-bold text-amber" currencyClassName="text-12 font-semibold text-amber" />
        </div>
        <div className="flex flex-col gap-1.5 border-s border-white/20 px-3">
          <span className="truncate text-12 text-lilac-2">{t.paidThrough}</span>
          <span className="truncate pt-[3px] text-17 font-bold">{flat.paidThrough !== null ? monthLabel(flat.paidThrough, t, true) : "—"}</span>
        </div>
        <div className="flex flex-col gap-1.5 border-s border-white/20 ps-3">
          <span className="truncate text-12 text-lilac-2">{t.credit}</span>
          <Money value={flat.credit} currency={t.currency} className="text-20 font-bold" currencyClassName="text-12 font-semibold text-lilac-2" />
        </div>
      </div>

      {flat.allocation && (
        <AllocateCredit
          // A new plan (after saving, or a new payment) starts closed again.
          key={JSON.stringify(flat.allocation)}
          locale={locale}
          flat={flat.number}
          creditCents={flat.allocation.creditCents}
          options={flat.allocation.options}
          allocated={flat.allocation.allocated}
        />
      )}
      {saved === "payment" && <SavedNotice text={t.paymentSaved} />}
      <div className="flex gap-2">
        <Link
          href={`/payments/new?flat=${flat.number}`}
          className="flex h-[52px] grow items-center justify-center gap-2 rounded-2xl bg-indigo text-16 font-bold text-white no-underline"
        >
          <PlusIcon size={16} />
          {t.recordPayment}
        </Link>
        {remind && (
          <a
            href={remind}
            target="_blank"
            rel="noreferrer"
            className="flex h-[52px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-green-soft px-4 text-16 font-bold text-green-ink no-underline"
          >
            <WhatsAppIcon size={18} />
            {t.remind}
          </a>
        )}
      </div>

      <section className="flex flex-col gap-2.5 rounded-[18px] bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 truncate text-16 font-bold text-indigo">{t.people}</h2>
          <Link
            href={`/flats/${flat.number}/edit`}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-lilac px-3 text-14 font-bold text-indigo no-underline"
          >
            <PencilIcon size={15} />
            {t.edit}
          </Link>
        </div>
        {flat.owner ? <PersonCard p={flat.owner} role="owner" t={t} /> : <span className="text-14 text-muted">{t.noOwner}</span>}
        {(active.length > 0 || past.length > 0) && <span className="pt-1 text-14 font-bold text-tenant-ink">{t.tenants}</span>}
        {active.map((p, i) => (
          <PersonCard key={`a${i}`} p={p} role="tenant" t={t} />
        ))}
        {past.map((p, i) => (
          <PersonCard key={`p${i}`} p={p} role="past" t={t} />
        ))}
      </section>

      <section className="flex flex-col rounded-[18px] bg-white p-4">
        <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.paymentHistory}</h2>
        {flat.years.map((y) => {
          const ledgerYear = y.year >= ledgerStart;
          const b = badge(y, ledgerYear, t, y.year > yearOf(now));
          const label = flat.labels.get(y.year);
          return (
            <details key={y.year} open={y.year === yearOf(now)} className="group border-t border-line">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="text-15 font-bold">{y.year}</span>
                <span className="grow truncate text-14 text-muted">
                  {t.ofTotal(amount(y.paid), `${amount(y.due)} ${t.currency}`)}
                </span>
                <span className={`rounded-full px-2.5 py-[3px] text-12 font-bold ${b.cls}`}>{b.text}</span>
                <ChevronDown color="#7A7C9A" className="transition-transform group-open:rotate-180" />
              </summary>
              <div className="grid grid-cols-4 gap-1.5 pt-0.5 pb-3">
                {y.months.map((m) => {
                  const settled = m.paid + 0.004 >= m.due && m.due > 0;
                  const covered = m.paid > 0.004;
                  const future = m.month > now;
                  let bg = "bg-past-soft";
                  let fg = "text-faint";
                  let txt = "—";
                  if (ledgerYear && m.charged && !future) {
                    if (settled) [bg, fg, txt] = ["bg-green-soft", "text-green-ink", `${amount(m.paid)} ${t.currency}`];
                    else if (covered) [bg, fg, txt] = ["bg-amber-soft", "text-amber-dark", `${amount(m.paid)} ${t.currency}`];
                    else [bg, fg, txt] = ["bg-red-soft", "text-red-ink", `${amount(m.due)} ${t.currency}`];
                  } else if (covered) {
                    [bg, fg, txt] = ["bg-green-soft", "text-green-ink", `${amount(m.paid)} ${t.currency}`];
                  }
                  return (
                    <div key={m.month} className={`flex min-w-0 flex-col items-center gap-0.5 rounded-[10px] px-1 py-1.5 ${bg}`}>
                      <span className="truncate text-12 text-muted">{t.monthsShort[monthNumber(m.month) - 1]}</span>
                      <span className={`truncate text-13 font-bold ${fg}`}>{txt}</span>
                    </div>
                  );
                })}
              </div>
              {!ledgerYear && label && (
                <p className="m-0 -mt-1 truncate pb-3 text-12 text-faint" title={label}>
                  {t.sheetLabel}: {label}
                </p>
              )}
            </details>
          );
        })}
        <span className="pt-2 text-12 text-muted">{t.historyNote}</span>
      </section>
    </>
  );
}
