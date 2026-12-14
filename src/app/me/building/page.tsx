import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { ScreenHeader } from "@/components/ScreenHeader";
import { money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { requireResident } from "@/lib/resident";
import { getResidentBuilding } from "@/lib/resident-data";

export default async function ResidentBuildingPage() {
  const r = await requireResident();
  const { locale, t } = await getI18n();
  const data = await getResidentBuilding(r);
  if (!data) redirect("/sign-in");
  const name = locale === "ar" ? data.building.nameAr : data.building.nameEn;
  const stat = (label: string, value: number) => (
    <div className="flex min-w-0 grow basis-0 flex-col gap-1 rounded-2xl bg-white px-3 py-3">
      <span className="truncate text-12 text-muted">{label}</span>
      <Money value={value} currency={t.currency} className="text-18 font-bold text-indigo" currencyClassName="text-12 font-semibold text-indigo" />
    </div>
  );

  return (
    <>
      <ScreenHeader title={t.building} subtitle={t.buildingAccountsOf(name)}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <div className="flex flex-col gap-1 rounded-[22px] bg-indigo px-[18px] py-3.5 text-white">
        <span className="text-15 text-lilac">{t.buildingBalance}</span>
        <span className="text-32 font-bold text-amber">{money(data.balance, t, locale)}</span>
      </div>
      <div className="flex gap-2">
        {stat(t.collectedIn(data.year), data.collected)}
        {stat(t.spentIn(data.year), data.spent)}
      </div>
      <section className="flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1">
        <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.expenses}</h2>
        {data.recurring.map((x) => (
          <div key={x.id} className="flex items-center gap-2.5 border-t border-line py-2.5">
            <span className="flex min-w-0 grow flex-col">
              <span className="truncate text-15 font-semibold">{x.description}</span>
              <span className="truncate text-12 text-muted">
                {x.unit === "week" ? t.perWeek(money(x.unitAmount, t, locale)) : t.perMonth(money(x.unitAmount, t, locale))}
              </span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-14 font-bold">{money(x.total, t, locale)}</span>
          </div>
        ))}
        {data.oneOff.map((x) => (
          <div key={x.id} className="flex items-center gap-2.5 border-t border-line py-2.5">
            <span className="flex min-w-0 grow flex-col">
              <span className="truncate text-15 font-semibold">{x.description}</span>
              <span className="truncate text-12 text-muted">{monthLabel(x.month, t)}</span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-14 font-bold">{money(x.amount, t, locale)}</span>
          </div>
        ))}
        {data.recurring.length + data.oneOff.length === 0 && <p className="m-0 border-t border-line py-3 text-14 text-muted">{t.nothingYet}</p>}
      </section>
    </>
  );
}
