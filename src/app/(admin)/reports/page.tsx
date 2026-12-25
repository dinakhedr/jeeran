import { redirect } from "next/navigation";
import { BalanceCard } from "@/components/BalanceCard";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { ScreenHeader } from "@/components/ScreenHeader";
import { YearTabs } from "@/components/YearTabs";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getTotals, getYearRange } from "@/lib/data";
import { amount, money } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { monthNumber, yearOf } from "@/lib/ledger";
import { getYearReport } from "@/lib/report-data";

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const years = await getYearRange(building);
  const { y } = await searchParams;
  const year = years.includes(Number(y)) ? Number(y) : yearOf(currentMonth());
  const [r, totals] = await Promise.all([getYearReport(building, year), getTotals(building)]);
  const name = (x: { nameAr: string; nameEn: string }) => (locale === "ar" ? x.nameAr : x.nameEn);
  const card = "flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1";
  const row = "flex items-center gap-2.5 border-t border-line py-2.5";
  const maxCat = Math.max(1, ...r.categories.map((c) => c.amount));
  const shown = r.months.filter((m) => m.collected || m.spent);

  return (
    <>
      <ScreenHeader title={t.reports} subtitle={t.reportsSubtitle} backHref="/more" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <BalanceCard totals={totals} label={t.currentBalance} t={t} locale={locale} />
      <YearTabs years={years} current={year} base="/reports" />

      <div className="grid grid-cols-2 gap-2.5">
        {[
          { label: t.openingBalance, value: r.opening, cls: "text-indigo" },
          { label: t.closingBalance, value: r.closing, cls: "text-indigo" },
          { label: t.collected, value: r.collected, cls: "text-green-ink" },
          { label: t.spent, value: r.spent, cls: "text-late-ink" },
        ].map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col gap-1 rounded-2xl bg-white px-3 py-3">
            <span className="truncate text-12 text-muted">{s.label}</span>
            <Money value={s.value} currency={t.currency} className={`text-19 font-bold ${s.cls}`} currencyClassName={`text-12 font-semibold ${s.cls}`} />
          </div>
        ))}
      </div>
      {r.ahead > 0.004 && <p className="m-0 truncate px-1 text-13 text-muted">{t.receivedAhead(money(r.ahead, t, locale), year + 1)}</p>}

      <section className={card}>
        <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.byFund}</h2>
        {r.funds.map((f) => (
          <div key={f.id ?? "none"} className={row}>
            <span className="flex min-w-0 grow flex-col">
              <span className="truncate text-15 font-semibold">{name(f)}</span>
              {f.project && <span className="truncate text-12 text-muted">{t.projectOwnersOnly}</span>}
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <span className="whitespace-nowrap text-14 font-bold text-green-ink">+{amount(f.collected)}</span>
              <span className="whitespace-nowrap text-14 font-bold text-late-ink">−{amount(f.spent)}</span>
            </span>
          </div>
        ))}
      </section>

      <section className={card}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 pb-1.5 text-13 font-bold text-muted">
          <span>{t.month}</span>
          <span className="text-end">{t.collected}</span>
          <span className="text-end">{t.spent}</span>
        </div>
        {shown.length === 0 && <p className="m-0 border-t border-line py-3 text-14 text-muted">{t.nothingYet}</p>}
        {shown.map((m) => (
          <div key={m.month} className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 border-t border-line py-2.5 text-14">
            <span className="truncate font-semibold">{t.months[monthNumber(m.month) - 1]}</span>
            <span className="whitespace-nowrap text-end font-semibold text-green-ink">{amount(m.collected)}</span>
            <span className="whitespace-nowrap text-end font-semibold text-late-ink">{amount(m.spent)}</span>
          </div>
        ))}
      </section>

      {r.categories.length > 0 && (
        <section className={card}>
          <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.byCategory}</h2>
          {r.categories.map((c) => (
            <div key={c.nameEn} className="flex flex-col gap-1.5 border-t border-line py-2.5">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-14 font-semibold">{name(c)}</span>
                <Money value={c.amount} currency={t.currency} className="text-14 font-bold" currencyClassName="text-12 text-muted" />
              </span>
              <span className="h-2 w-full overflow-hidden rounded-full bg-lilac">
                <span className="block h-full rounded-full bg-indigo-2" style={{ width: `${Math.round((c.amount / maxCat) * 100)}%` }} />
              </span>
            </div>
          ))}
        </section>
      )}

      <a
        href={`/reports/csv?y=${year}`}
        className="flex h-[52px] items-center justify-center rounded-2xl border-[1.5px] border-indigo-2 bg-white text-16 font-bold text-indigo no-underline"
      >
        {t.downloadCsv}
      </a>
    </>
  );
}
