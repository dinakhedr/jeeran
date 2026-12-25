import { Money } from "@/components/Money";
import { money } from "@/lib/format";
import type { Messages } from "@/lib/i18n/messages";

type Totals = { balance: number; collected: number; spent: number; period: number | null; yearOnly: boolean; opening: number | null; ahead: number };

/** The building balance, with everything collected and spent so far under it. */
export function BalanceCard({ totals, label, t, locale }: { totals: Totals; label: string; t: Messages; locale: "ar" | "en" }) {
  return (
    <div className="flex flex-col gap-1 rounded-[22px] bg-indigo px-[18px] py-3.5 text-white">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-15 text-lilac">{label}</span>
        {totals.period !== null && (
          <span className="shrink-0 text-12 text-lilac-2">{totals.yearOnly ? t.inYear(totals.period) : t.sinceYear(totals.period)}</span>
        )}
      </div>
      <span className="text-38 font-bold text-amber">{money(totals.balance, t, locale)}</span>
      {totals.ahead > 0.004 && totals.period !== null && (
        <span className="truncate text-12 text-lilac-2">{t.includesAhead(money(totals.ahead, t, locale), totals.period + 1)}</span>
      )}
      <div className={`mt-1 grid gap-2.5 border-t border-white/15 pt-2.5 ${totals.opening !== null ? "grid-cols-3" : "grid-cols-2"}`}>
        {[
          ...(totals.opening !== null ? [{ label: t.yearOpening, value: totals.opening, cls: "text-white" }] : []),
          { label: t.totalPayments, value: totals.collected, cls: "text-[#8FD9B6]" },
          { label: t.totalExpenses, value: totals.spent, cls: "text-[#F7B59A]" },
        ].map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-12 text-lilac-2">{s.label}</span>
            <Money value={s.value} currency={t.currency} className={`${totals.opening !== null ? "text-16" : "text-17"} font-bold ${s.cls}`} currencyClassName="text-11 font-semibold text-lilac-2" />
          </div>
        ))}
      </div>
    </div>
  );
}
