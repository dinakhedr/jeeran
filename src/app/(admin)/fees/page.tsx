import Link from "next/link";
import { redirect } from "next/navigation";
import { PencilIcon, PlusIcon, TrashIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { feeBanner } from "@/components/styles";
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
  const row = "flex items-center gap-2 border-t border-line py-2";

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
        const banner = feeBanner[f.color] ?? feeBanner.indigo;
        return (
          <section key={f.id} className="flex flex-col overflow-hidden rounded-[18px] bg-white">
            <div className={`flex items-center gap-2.5 px-4 py-3.5 ${banner.bg}`}>
              <span className="flex min-w-0 grow flex-col">
                <h2 className={`m-0 truncate text-19 font-bold ${banner.fg}`}>{locale === "ar" ? f.nameAr : f.nameEn}</h2>
                <span className={`text-13 ${banner.sub}`}>{t.fundBalance}</span>
              </span>
              <Money value={f.balance} currency={t.currency} className={`text-22 font-bold ${banner.fg}`} currencyClassName={`text-13 font-semibold ${banner.fg}`} />
            </div>

            <div className="flex flex-col px-4 pt-1 pb-3.5">
              <span className="pt-2.5 pb-1.5 text-15 font-bold">{t.rates}</span>
              {f.rates.map((r) => {
                const upcoming = r.from > now;
                return (
                  <div key={r.id} className={`${row} min-h-[60px]`}>
                    <span className="flex min-w-0 grow flex-col">
                      <span className="truncate text-16 font-bold">{t.ratePer(money(r.amount, t, locale), t.units[r.unit])}</span>
                      <span className="truncate text-13 text-muted">{t.fromMonth(monthLabel(r.from, t, true))}</span>
                    </span>
                    {upcoming && <span className="shrink-0 rounded-full bg-amber-soft px-2.5 py-[3px] text-13 font-bold text-amber-dark">{t.upcoming}</span>}
                    {r.id === currentId && <span className="shrink-0 rounded-full bg-green-badge px-2.5 py-[3px] text-13 font-bold text-green-ink">{t.current}</span>}
                    {upcoming && (
                      <form action={deleteRate} className="shrink-0">
                        <input type="hidden" name="id" value={r.id} />
                        <button
                          type="submit"
                          aria-label={t.deleteRate}
                          title={t.deleteRate}
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-soft text-red-ink"
                        >
                          <TrashIcon size={20} />
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
              <details className="group border-t border-line">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 py-3 text-15 font-bold text-indigo [&::-webkit-details-marker]:hidden">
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

              <div className="mt-1 flex flex-col gap-2.5 rounded-[14px] bg-past-soft px-3.5 py-3">
                <span className="text-13 font-bold text-muted">{t.settings}</span>
                <div className="flex items-start gap-2">
                  <span className="shrink-0 text-14 font-bold">{t.whoPays}</span>
                  <span className="flex min-w-0 grow flex-col items-end text-end">
                    <span className="truncate text-14 text-muted">{t.nOfFlats(f.payingFlats, f.totalFlats)}</span>
                    {summary && <span className="max-w-full truncate text-12 text-faint">{summary}</span>}
                    {exempt.length > 0 && <span className="max-w-full truncate text-12 text-faint">{`${t.ruleExempt}: ${exempt.join(", ")}`}</span>}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-14 font-bold">{t.due}</span>
                  <span className="grow truncate text-end text-14 text-muted">{t.dueSummary(f.dueDay, f.graceDays)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-14 font-bold">{t.payOptions}</span>
                  <span className="flex grow flex-wrap justify-end gap-1">
                    {f.payOptions.map((u) => (
                      <span key={u} className="rounded-full bg-lilac px-2.5 py-[3px] text-13 font-bold text-indigo">
                        {t.unitsChoice[u]}
                      </span>
                    ))}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 grow truncate text-14 font-bold">{t.prepayRow}</span>
                  {f.allowPrepayNextYear ? (
                    <span className="shrink-0 rounded-full bg-green-badge px-2.5 py-[3px] text-13 font-bold text-green-ink">{t.allowed}</span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-[#E4E4EC] px-2.5 py-[3px] text-13 font-bold text-muted">{t.prepayOff}</span>
                  )}
                </div>
              </div>
              <Link
                href={`/fees/${f.id}/edit`}
                className="mt-3 flex h-[46px] items-center justify-center gap-2 rounded-xl bg-lilac text-15 font-bold text-indigo no-underline"
              >
                <PencilIcon size={18} />
                {t.editTypeAndSettings}
              </Link>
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
