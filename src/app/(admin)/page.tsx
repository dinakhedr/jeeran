import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronBack, ChevronDown, ChevronForward, LogoMark, WhatsAppIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { BalanceCard } from "@/components/BalanceCard";
import { Money } from "@/components/Money";
import { getAdmin } from "@/lib/auth";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getOverview, getPendingClaims, getTotals } from "@/lib/data";
import { money, monthLabel, reminderHref } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { month, monthFromDate, monthNumber, yearOf, type Month } from "@/lib/ledger";

const param = (m: Month) => `${yearOf(m)}-${String(monthNumber(m)).padStart(2, "0")}`;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const [{ locale, t }, admin, building] = await Promise.all([getI18n(), getAdmin(), currentBuilding()]);
  if (!building) redirect("/more");
  const now = currentMonth();
  const { m } = await searchParams;
  let view = typeof m === "string" && /^\d{4}-\d{2}$/.test(m) ? monthFromDate(`${m}-01`) : now;
  // Up to the end of next year, the same reach as Payments and flat history.
  const last = month(yearOf(now) + 1, 12);
  if (view > last) view = last;
  const [o, claims, totals] = await Promise.all([getOverview(building, view, now), getPendingClaims(building), getTotals(building, yearOf(now))]);
  const name = locale === "ar" ? building.nameAr : building.nameEn;
  const floor = (f: { floorAr: string; floorEn: string }) => (locale === "ar" ? f.floorAr : f.floorEn);

  const stat = (label: string, value: number, color: string, grow = 1) => (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl bg-white px-2.5 py-3" style={{ flex: grow }}>
      <span className="truncate text-12 text-muted">{label}</span>
      <Money value={value} currency={t.currency} className={`text-19 font-bold ${color}`} currencyClassName={`text-12 font-semibold ${color}`} />
    </div>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <LogoMark size={36} />
          <Link href="/more" className="flex h-10 min-w-0 items-center gap-1.5 rounded-xl bg-white px-3 text-15 font-bold text-indigo no-underline">
            <span className="truncate">{name}</span>
            <ChevronDown />
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <LangSwitch locale={locale} t={t} />
          <Link href="/more" aria-label={admin?.name} className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-2 text-16 font-bold text-white no-underline">
            {(admin?.name ?? "D").slice(0, 1).toUpperCase()}
          </Link>
        </div>
      </div>

      <BalanceCard totals={totals} label={t.buildingBalance} t={t} locale={locale} />

      <div className="flex items-center justify-between gap-2 rounded-[14px] bg-white p-1">
        <Link href={`/?m=${param(view - 1)}`} aria-label={t.previousMonth} className="flex h-10 w-11 items-center justify-center rounded-[10px] bg-lilac">
          <ChevronBack color="#2B2D6E" />
        </Link>
        <span className="text-16 font-bold text-indigo">{monthLabel(view, t)}</span>
        {view < last ? (
          <Link href={`/?m=${param(view + 1)}`} aria-label={t.nextMonth} className="flex h-10 w-11 items-center justify-center rounded-[10px] bg-lilac">
            <ChevronForward color="#2B2D6E" />
          </Link>
        ) : (
          <span aria-hidden className="flex h-10 w-11 items-center justify-center rounded-[10px] bg-lilac opacity-40">
            <ChevronForward color="#2B2D6E" />
          </span>
        )}
      </div>

      <div className="flex gap-2.5">
        {stat(t.collected, o.collected, "text-green-ink")}
        {stat(t.spent, o.spent, "text-indigo")}
        {stat(t.unpaidDues, o.unpaidTotal, "text-late-ink", 1.4)}
      </div>

      {claims.length > 0 && (
        <Link href="/payments" className="flex items-center gap-3 rounded-[18px] bg-amber-soft px-4 py-3 no-underline">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber text-16 font-bold text-indigo">
            {claims.length}
          </span>
          <span className="flex min-w-0 grow flex-col">
            <span className="truncate text-15 font-bold text-indigo">{t.instapayToConfirm}</span>
            <span className="truncate text-13 text-muted">
              {claims
                .slice(0, 2)
                .map((c) => `${t.flatN(c.flat)} · ${money(c.amount, t, locale)}`)
                .join(" · ")}
            </span>
          </span>
          <span className="shrink-0 rounded-xl bg-indigo px-3 py-2 text-13 font-bold text-white">{t.review}</span>
        </Link>
      )}

      <section className="flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1">
        <div className="flex items-center justify-between pb-1.5">
          <h2 className="m-0 text-16 font-bold text-indigo">{t.flatsBehind}</h2>
          {o.behind.length > 0 && (
            <span className="shrink-0 whitespace-nowrap text-13 font-semibold text-late-ink">
              {t.nFlats(o.behind.length)} · {money(o.unpaidTotal, t, locale)}
            </span>
          )}
        </div>
        {o.behind.length === 0 && <p className="m-0 border-t border-line py-3 text-14 text-muted">{t.allPaidUp}</p>}
        {o.behind.map((f) => (
          <div key={f.id} className="flex items-center gap-2.5 border-t border-line py-2">
            <Link href={`/flats/${f.number}`} className="flex grow items-center gap-1 py-1.5 text-15 font-semibold text-ink no-underline">
              {t.flatN(f.number)} · {floor(f)}
              <ChevronForward size={14} color="#7A7C9A" />
            </Link>
            <span className="shrink-0 whitespace-nowrap text-14 font-bold text-late-ink">{money(f.unpaid, t, locale)}</span>
            {(() => {
              const href = reminderHref(t, f, locale, building.instapayLink);
              return href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${t.remind} · ${t.flatN(f.number)}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-green-soft"
                >
                  <WhatsAppIcon size={16} />
                </a>
              ) : (
                <span aria-hidden className="h-9 w-9 shrink-0" />
              );
            })()}
          </div>
        ))}
      </section>
    </>
  );
}
