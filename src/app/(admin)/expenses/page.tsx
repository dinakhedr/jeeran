import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronDown, PlusIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { YearTabs } from "@/components/YearTabs";
import { deleteExpense, setRecurringPayDay, stopRecurring } from "@/lib/actions/money";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getExpenseYear, getYearRange } from "@/lib/data";
import { amount, money } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { month, monthNumber } from "@/lib/ledger";
import { RecurringTracker } from "./RecurringTracker";

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const years = await getYearRange(building);
  const { y, saved } = await searchParams;
  const year = years.includes(Number(y)) ? Number(y) : years[0];
  const { recurring, expenses } = await getExpenseYear(building, year);
  const now = currentMonth();
  const total = expenses.reduce((s, r) => s + r.amount, 0);
  const recurringTotal = expenses.filter((e) => e.recurringId).reduce((s, r) => s + r.amount, 0);
  const oneOff = expenses.filter((e) => !e.recurringId);
  const card = "flex flex-col rounded-[18px] bg-white p-4";
  const day = (iso: string) => `${Number(iso.slice(8, 10))} ${t.monthsShort[Number(iso.slice(5, 7)) - 1]}`;

  return (
    <>
      <ScreenHeader title={t.expenses} subtitle={locale === "ar" ? building.nameAr : building.nameEn}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      <YearTabs years={years} current={year} base="/expenses" />
      {saved === "expense" && <SavedNotice text={t.expenseSaved} />}

      <div className="flex flex-col gap-2 rounded-[22px] bg-indigo px-4 pt-4 pb-3.5 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-13 text-lilac-2">{t.spentIn(year)}</span>
          <Money value={total} currency={t.currency} className="text-24 font-bold" currencyClassName="text-13 font-semibold text-lilac-2" />
        </div>
        <div className="flex items-center gap-4 text-13">
          <span className="whitespace-nowrap text-lilac-2">
            {t.recurring} <b className="text-white">{amount(recurringTotal)}</b>
          </span>
          <span className="whitespace-nowrap text-lilac-2">
            {t.oneOff} <b className="text-white">{amount(total - recurringTotal)}</b>
          </span>
        </div>
      </div>

      <Link
        href="/expenses/new"
        className="flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-indigo text-16 font-bold text-white no-underline"
      >
        <PlusIcon size={16} />
        {t.addExpense}
      </Link>

      <section className={`${card} gap-3`}>
        <h2 className="m-0 text-16 font-bold text-indigo">{t.recurringExpenses}</h2>
        {recurring.length === 0 && <span className="text-14 text-muted">{t.noRecurring}</span>}
        {recurring.map((r) => (
          <div key={r.id} className="flex flex-col gap-2.5 border-t border-line pt-3">
            <div className="flex items-center gap-2.5">
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-16 font-bold">{r.description}</span>
                <span className="truncate text-12 text-muted">
                  {r.unit === "week" ? t.perWeekPaidMonthly(money(r.unitAmount, t, locale)) : t.perMonthRecurring(money(r.unitAmount, t, locale))}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <Money value={r.total} currency={t.currency} className="text-16 font-bold text-indigo" currencyClassName="text-11 font-semibold text-muted" />
                <span className="text-12 text-muted">{t.nPayments(r.count)}</span>
              </span>
            </div>
            <details className="group rounded-xl border-[1.5px] border-line">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="shrink-0 text-13 text-muted">{t.paymentDay}</span>
                <span className="grow truncate text-end text-14 font-semibold text-indigo">
                  {r.payDay === null ? t.lastDayOfMonth : t.dayOfMonth(r.payDay)}
                </span>
                <ChevronDown color="#7A7C9A" className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-2 px-3 pb-3">
                <form action={setRecurringPayDay} className="flex gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="y" value={year} />
                  <select name="payDay" defaultValue={r.payDay ?? "last"} className="h-10 min-w-0 grow rounded-[10px] border-[1.5px] border-lilac-2 bg-white px-2.5 text-14 font-semibold">
                    <option value="last">{t.lastDayOfMonth}</option>
                    {Array.from({ length: 28 }, (_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {t.dayOfMonth(i + 1)}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="h-10 shrink-0 rounded-[10px] bg-indigo px-3.5 text-14 font-bold text-white">
                    {t.save}
                  </button>
                </form>
                <form action={stopRecurring}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="text-13 font-bold text-red-ink">
                    {t.stopRecurring}
                  </button>
                </form>
              </div>
            </details>
            {r.months.length > 0 && (
              <RecurringTracker
                locale={locale}
                id={r.id}
                unit={r.unit}
                unitAmount={r.unitAmount}
                defaultUnits={r.defaultUnits}
                months={r.months.map((m) => ({ month: m.month, expenseId: m.expenseId, amount: m.amount, units: m.units }))}
                now={now}
              />
            )}
          </div>
        ))}
      </section>

      <section className={`${card} pb-1`}>
        <h2 className="m-0 pb-1.5 text-16 font-bold text-indigo">{t.oneOffExpenses}</h2>
        {oneOff.length === 0 && <span className="border-t border-line py-3 text-14 text-muted">{t.nothingYet}</span>}
        {oneOff.map((e) => (
          <details key={e.id} className="group border-t border-line">
            <summary className="flex cursor-pointer list-none items-center gap-2.5 py-2.5 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-15 font-semibold">{e.description}</span>
                <span className="truncate text-12 text-muted">{[day(e.spentOn), locale === "ar" ? e.categoryAr : e.categoryEn].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap text-14 font-bold text-indigo">{money(e.amount, t, locale)}</span>
              <ChevronDown color="#7A7C9A" className="shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="pb-3">
              {e.source === "app" ? (
                <form action={deleteExpense}>
                  <input type="hidden" name="id" value={e.id} />
                  <button type="submit" className="rounded-xl bg-red-soft px-3 py-2 text-13 font-bold text-red-ink">
                    {t.deleteExpense}
                  </button>
                </form>
              ) : (
                <span className="text-12 text-faint">{t.fromSheet}</span>
              )}
            </div>
          </details>
        ))}
      </section>

      <section className={`${card} gap-2.5`}>
        <h2 className="m-0 text-16 font-bold text-indigo">{t.byMonth}</h2>
        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: 12 }, (_, i) => {
            const m = month(year, i + 1);
            const sum = expenses.filter((e) => e.month === m).reduce((s, e) => s + e.amount, 0);
            return (
              <div key={m} className={`flex h-[50px] flex-col items-center justify-center rounded-xl ${sum > 0 ? "bg-lilac text-indigo" : "bg-past-soft text-faint"}`}>
                <span className="text-13 font-bold">{t.monthsShort[monthNumber(m) - 1].slice(0, locale === "en" ? 3 : 10)}</span>
                <span className="text-12 font-semibold">{sum > 0 ? amount(sum) : "—"}</span>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
