import Link from "next/link";
import { redirect } from "next/navigation";
import { PlusIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { addRate, deleteRate } from "@/lib/actions/money";
import { currentBuilding } from "@/lib/building";
import { currentMonth, getFees } from "@/lib/data";
import { money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { monthToDate } from "@/lib/ledger";

export default async function FeesPage({ searchParams }: PageProps<"/fees">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { saved, error } = await searchParams;
  const now = currentMonth();
  // Projects keep their own funds and live on the Projects screen.
  const fees = (await getFees(building, now)).filter((f) => f.kind === "regular");
  const row = "flex items-center gap-2.5 border-t border-line py-2.5";

  return (
    <>
      <ScreenHeader title={t.feesAndFunds} subtitle={t.feeTypesSubtitle} backHref="/more" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      {saved && <SavedNotice text={t.saved} />}
      {error && <p className="m-0 rounded-xl bg-red-soft px-3.5 py-2.5 text-14 font-semibold text-red-ink">{t.errors.invalid}</p>}

      {fees.map((f) => {
        // The rate in force now is the newest one that has started.
        const currentId = f.rates.find((r) => r.from <= now)?.id;
        const exempt = f.overrides.filter((o) => o.rule === "exempt").map((o) => o.number);
        const always = f.overrides.filter((o) => o.rule === "always").map((o) => o.number);
        const summary = [
          !f.payingStatuses.includes("empty") ? t.emptyExcluded : null,
          always.length ? t.exceptFlats(always.join(", ")) : null,
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <section key={f.id} className="flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1">
            <div className="flex items-center gap-2.5 pb-2.5">
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-17 font-bold text-indigo">{locale === "ar" ? f.nameAr : f.nameEn}</span>
                <span className="text-12 text-muted">{t.fundBalance}</span>
              </span>
              <Money value={f.balance} currency={t.currency} className="text-20 font-bold text-indigo" currencyClassName="text-12 font-semibold text-muted" />
            </div>

            <div className="flex items-center justify-between border-t border-line pt-2.5 pb-1">
              <span className="text-14 font-bold">{t.rates}</span>
            </div>
            {f.rates.map((r) => {
              const upcoming = r.from > now;
              return (
                <div key={r.id} className={row}>
                  <span className="flex min-w-0 grow flex-col">
                    <span className="truncate text-15 font-semibold">{t.ratePer(money(r.amount, t, locale), t.units[r.unit])}</span>
                    <span className="truncate text-12 text-muted">{t.fromMonth(monthLabel(r.from, t, true))}</span>
                  </span>
                  {upcoming && <span className="shrink-0 rounded-full bg-amber-soft px-2.5 py-[3px] text-12 font-bold text-amber-dark">{t.upcoming}</span>}
                  {r.id === currentId && <span className="shrink-0 rounded-full bg-green-badge px-2.5 py-[3px] text-12 font-bold text-green-ink">{t.current}</span>}
                  {upcoming && (
                    <form action={deleteRate} className="shrink-0">
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="rounded-[10px] bg-red-soft px-2.5 py-1.5 text-12 font-bold text-red-ink">
                        {t.remove}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
            <details className="group border-t border-line">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 py-2.5 text-14 font-bold text-indigo [&::-webkit-details-marker]:hidden">
                <PlusIcon size={14} />
                {t.addRate}
              </summary>
              <form action={addRate} className="flex flex-col gap-2 pb-3">
                <input type="hidden" name="fee" value={f.id} />
                <div className="flex gap-2">
                  <input
                    name="amount"
                    required
                    inputMode="decimal"
                    dir="ltr"
                    placeholder={t.amount}
                    className="h-11 w-0 grow rounded-[10px] border-[1.5px] border-lilac-2 px-3 text-15 font-semibold"
                  />
                  <select name="unit" defaultValue="month" className="h-11 w-0 grow rounded-[10px] border-[1.5px] border-lilac-2 bg-white px-2 text-15 font-semibold">
                    {(["month", "quarter", "year"] as const).map((u) => (
                      <option key={u} value={u}>
                        {t.unitsChoice[u]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="month"
                    name="from"
                    required
                    defaultValue={monthToDate(now + 1).slice(0, 7)}
                    className="h-11 w-0 grow rounded-[10px] border-[1.5px] border-lilac-2 px-3 text-15 font-semibold"
                  />
                  <button type="submit" className="h-11 shrink-0 rounded-[10px] bg-indigo px-4 text-15 font-bold text-white">
                    {t.save}
                  </button>
                </div>
              </form>
            </details>

            <div className={row}>
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-14 font-bold">
                  {t.whoPays} <span className="font-semibold text-muted">· {t.nOfFlats(f.payingFlats, f.totalFlats)}</span>
                </span>
                {summary && <span className="truncate text-12 text-muted">{summary}</span>}
                {exempt.length > 0 && <span className="truncate text-12 text-muted">{`${t.ruleExempt}: ${exempt.join(", ")}`}</span>}
              </span>
              <Link href={`/fees/${f.id}`} className="shrink-0 rounded-xl bg-lilac px-3 py-2 text-13 font-bold text-indigo no-underline">
                {t.edit}
              </Link>
            </div>
            <div className={row}>
              <span className="shrink-0 text-14 font-bold">{t.due}</span>
              <span className="grow truncate text-end text-14 text-muted">{t.dueRule}</span>
            </div>
            <div className={`${row} flex-wrap`}>
              <span className="shrink-0 text-14 font-bold">{t.payOptions}</span>
              <span className="flex grow justify-end gap-1">
                {(["month", "quarter", "year"] as const).map((u) => (
                  <span key={u} className="rounded-full bg-lilac px-2.5 py-[3px] text-12 font-bold text-indigo">
                    {t.unitsChoice[u]}
                  </span>
                ))}
              </span>
              <span className="w-full truncate text-12 text-faint">{t.noPrepayNewYear}</span>
            </div>
          </section>
        );
      })}

      <Link
        href="/fees/new"
        className="flex h-[52px] items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-indigo-2 text-16 font-bold text-indigo no-underline"
      >
        <PlusIcon size={16} />
        {t.addFeeType}
      </Link>
    </>
  );
}
