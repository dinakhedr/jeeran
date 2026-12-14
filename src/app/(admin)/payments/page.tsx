import Link from "next/link";
import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { YearTabs } from "@/components/YearTabs";
import { currentBuilding } from "@/lib/building";
import { getPayments, getYearRange } from "@/lib/data";
import { money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const years = await getYearRange(building);
  const { y } = await searchParams;
  const year = years.includes(Number(y)) ? Number(y) : years[0];
  const rows = await getPayments(building, year);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const months = [...new Set(rows.map((r) => r.month))];

  return (
    <>
      <ScreenHeader title={t.payments} subtitle={`${year} · ${money(total, t, locale)}`}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <YearTabs years={years} current={year} base="/payments" />
      {months.length === 0 && <p className="m-0 rounded-[18px] bg-white p-4 text-14 text-muted">{t.nothingYet}</p>}
      {months.map((m) => {
        const list = rows.filter((r) => r.month === m);
        return (
          <section key={m} className="flex flex-col rounded-[18px] bg-white px-4 pt-3 pb-1">
            <div className="flex items-center justify-between pb-1.5">
              <h2 className="m-0 text-15 font-bold text-indigo">{monthLabel(m, t)}</h2>
              <span className="shrink-0 whitespace-nowrap text-13 font-semibold text-green-ink">{money(list.reduce((s, r) => s + r.amount, 0), t, locale)}</span>
            </div>
            {list.map((r) => (
              <div key={r.id} className="flex items-center gap-2.5 border-t border-line py-2.5">
                {r.flat ? (
                  <Link href={`/flats/${r.flat}`} className="grow truncate text-15 font-semibold text-ink no-underline">
                    {t.flatN(r.flat)}
                  </Link>
                ) : (
                  <span className="grow" />
                )}
                <span className="shrink-0 whitespace-nowrap text-14 font-bold text-green-ink">{money(r.amount, t, locale)}</span>
              </div>
            ))}
          </section>
        );
      })}
      <p className="m-0 text-center text-12 text-faint">{t.comingNextBody}</p>
    </>
  );
}
