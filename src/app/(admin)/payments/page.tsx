import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronDown, PlusIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { YearTabs } from "@/components/YearTabs";
import { deletePayment } from "@/lib/actions/money";
import { currentBuilding } from "@/lib/building";
import { getPaymentRows, getYearRange } from "@/lib/data";
import { money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const years = await getYearRange(building);
  const { y } = await searchParams;
  const year = years.includes(Number(y)) ? Number(y) : years[0];
  const rows = await getPaymentRows(building, year);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const months = [...new Set(rows.map((r) => r.month))];
  const methodName = (m: string) => (m === "instapay" ? t.instapay : m === "cash" ? t.cash : t.unknownMethod);
  const day = (iso: string) => `${Number(iso.slice(8, 10))} ${t.monthsShort[Number(iso.slice(5, 7)) - 1]}`;

  return (
    <>
      <ScreenHeader title={t.payments} subtitle={`${year} · ${money(total, t, locale)}`}>
        <Link
          href="/payments/new"
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo px-3 text-14 font-bold whitespace-nowrap text-white no-underline"
        >
          <PlusIcon size={15} />
          {t.recordPayment}
        </Link>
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
            {list.map((r) => {
              const covers =
                r.coversFrom !== null && r.coversTo !== null
                  ? t.coversRange(monthLabel(r.coversFrom, t, true), monthLabel(r.coversTo, t, true))
                  : null;
              const sub = [day(r.paidOn), r.method === "unknown" ? null : methodName(r.method), covers].filter(Boolean).join(" · ");
              return (
                <details key={r.id} className="group border-t border-line">
                  <summary className="flex cursor-pointer list-none items-center gap-2.5 py-2.5 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 grow flex-col">
                      <span className="truncate text-15 font-semibold">{r.flat ? t.flatN(r.flat) : "—"}</span>
                      <span className="truncate text-12 text-muted">{sub}</span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-14 font-bold text-green-ink">{money(r.amount, t, locale)}</span>
                    <ChevronDown color="#7A7C9A" className="shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="flex flex-col gap-2 pb-3 text-13 text-muted">
                    {r.payer && <span className="truncate">{`${t.paidBy}: ${r.payer}`}</span>}
                    {r.note && <span>{r.note}</span>}
                    <div className="flex items-center gap-2">
                      {r.flat && (
                        <Link href={`/flats/${r.flat}`} className="rounded-xl bg-lilac px-3 py-2 text-13 font-bold text-indigo no-underline">
                          {t.flatN(r.flat)}
                        </Link>
                      )}
                      {r.source === "app" ? (
                        <form action={deletePayment}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="back" value={`/payments?y=${year}`} />
                          <button type="submit" className="rounded-xl bg-red-soft px-3 py-2 text-13 font-bold text-red-ink">
                            {t.deletePayment}
                          </button>
                        </form>
                      ) : (
                        <span className="text-12 text-faint">{t.fromSheet}</span>
                      )}
                    </div>
                  </div>
                </details>
              );
            })}
          </section>
        );
      })}
    </>
  );
}
