import { redirect } from "next/navigation";
import { ChevronDown } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { amount, money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { monthNumber, yearOf } from "@/lib/ledger";
import { requireResident } from "@/lib/resident";
import { getResidentPayments } from "@/lib/resident-data";

export default async function MyPaymentsPage() {
  const r = await requireResident();
  const { locale, t } = await getI18n();
  const data = await getResidentPayments(r);
  if (!data) redirect("/sign-in");
  const ledgerStart = yearOf(data.duesStart);

  return (
    <>
      <ScreenHeader title={t.myPayments} subtitle={t.flatN(r.flatNumber)}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>

      {data.pending.length > 0 && (
        <section className="flex flex-col gap-2 rounded-[18px] border-[1.5px] border-amber bg-white p-4">
          <h2 className="m-0 text-15 font-bold text-indigo">{t.waitingConfirm}</h2>
          {data.pending.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 border-t border-line pt-2">
              <span className="truncate text-13 text-muted">
                {`${t.instapay} · ${new Date(p.at).getDate()} ${t.monthsShort[new Date(p.at).getMonth()]}`}
              </span>
              <span className="shrink-0 text-15 font-bold">{money(p.amount, t, locale)}</span>
            </div>
          ))}
        </section>
      )}

      <section className="flex flex-col rounded-[18px] bg-white p-4">
        {data.years.map((y) => {
          const ledgerYear = y.year >= ledgerStart;
          const full = y.due > 0 && y.paid + 0.004 >= y.due;
          const badge = full
            ? { text: t.paidInFull, cls: "bg-green-badge text-green-ink" }
            : y.paid <= 0.004 && y.year > yearOf(data.now)
              ? { text: t.upcoming, cls: "bg-[#E4E4EC] text-muted" }
              : y.paid <= 0.004
              ? { text: ledgerYear ? t.unpaid : t.noPayments, cls: ledgerYear ? "bg-red-soft text-red-ink" : "bg-[#E4E4EC] text-muted" }
              : { text: t.partPaid, cls: "bg-amber-soft text-amber-dark" };
          return (
            <details key={y.year} open={y.year === yearOf(data.now)} className="group border-t border-line first:border-t-0">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="text-15 font-bold">{y.year}</span>
                <span className="grow truncate text-14 text-muted">{t.ofTotal(amount(y.paid), `${amount(y.due)} ${t.currency}`)}</span>
                <span className={`rounded-full px-2.5 py-[3px] text-12 font-bold ${badge.cls}`}>{badge.text}</span>
                <ChevronDown color="#7A7C9A" className="transition-transform group-open:rotate-180" />
              </summary>
              <div className="grid grid-cols-4 gap-1.5 pt-0.5 pb-3">
                {y.months.map((m) => {
                  const settled = m.due > 0 && m.paid + 0.004 >= m.due;
                  const future = m.month > data.now;
                  let [bg, fg, txt] = ["bg-past-soft", "text-faint", "—"];
                  if (ledgerYear && m.charged && !future) {
                    if (settled) [bg, fg, txt] = ["bg-green-soft", "text-green-ink", amount(m.paid)];
                    else if (m.paid > 0.004) [bg, fg, txt] = ["bg-amber-soft", "text-amber-dark", amount(m.paid)];
                    else [bg, fg, txt] = ["bg-red-soft", "text-red-ink", amount(m.due)];
                  } else if (m.paid > 0.004) [bg, fg, txt] = ["bg-green-soft", "text-green-ink", amount(m.paid)];
                  return (
                    <div key={m.month} className={`flex min-w-0 flex-col items-center gap-0.5 rounded-[10px] px-1 py-1.5 ${bg}`}>
                      <span className="truncate text-12 text-muted">{t.monthsShort[monthNumber(m.month) - 1]}</span>
                      <span className={`truncate text-13 font-bold ${fg}`}>{txt}</span>
                    </div>
                  );
                })}
              </div>
            </details>
          );
        })}
        {r.role === "tenant" && <span className="pt-2 text-12 text-muted">{t.recordsStart(monthLabel(data.start, t))}</span>}
      </section>
    </>
  );
}
