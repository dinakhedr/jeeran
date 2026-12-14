"use client";

import { useState, useTransition } from "react";
import { CheckIcon } from "@/components/Icons";
import { markRecurringPaid, undoRecurringPaid } from "@/lib/actions/money";
import { amount as fmt } from "@/lib/format";
import { ar, en } from "@/lib/i18n/messages";
import { monthNumber, monthToDate, type Month } from "@/lib/ledger";

type M = { month: Month; expenseId: string | null; amount: number | null; units: number | null };

/** 12-month tracker for one recurring expense: pick a month, set its weeks, mark it paid. */
export function RecurringTracker({
  locale,
  id,
  unit,
  unitAmount,
  defaultUnits,
  months,
  now,
}: {
  locale: "ar" | "en";
  id: string;
  unit: "week" | "month";
  unitAmount: number;
  defaultUnits: number;
  months: M[];
  now: Month;
}) {
  const t = locale === "ar" ? ar : en;
  const firstOpen = months.find((m) => !m.expenseId && m.month <= now)?.month;
  const [sel, setSel] = useState<Month>(firstOpen ?? months.findLast((m) => m.month <= now)?.month ?? months[0]?.month);
  const [weeks, setWeeks] = useState<Record<number, number>>({});
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const cur = months.find((m) => m.month === sel);
  if (!cur) return null;
  const w = cur.units ?? weeks[sel] ?? defaultUnits;
  const selAmount = cur.amount ?? unitAmount * (unit === "week" ? w : 1);
  const cur$ = (n: number) => (locale === "en" ? `${t.currency} ${fmt(n)}` : `${fmt(n)} ${t.currency}`);
  const run = (f: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await f();
      setError(!!r?.error);
    });

  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-12 text-faint">{t.tapMonth}</span>
      <div className="grid grid-cols-4 gap-1.5">
        {months.map((m) => {
          const paid = !!m.expenseId;
          const future = m.month > now;
          const amt = m.amount ?? unitAmount * (unit === "week" ? weeks[m.month] ?? defaultUnits : 1);
          return (
            <button
              key={m.month}
              type="button"
              onClick={() => setSel(m.month)}
              aria-pressed={m.month === sel}
              className={`flex h-[50px] flex-col items-center justify-center rounded-xl border-2 ${m.month === sel ? "border-indigo" : "border-transparent"} ${
                paid ? "bg-green-soft text-green-ink" : future ? "bg-past-soft text-faint" : "bg-amber-soft text-amber-dark"
              }`}
            >
              <span className="text-13 font-bold">{t.monthsShort[monthNumber(m.month) - 1].slice(0, locale === "en" ? 3 : 10)}</span>
              <span className="flex items-center gap-0.5 text-12 font-semibold">
                {paid && <CheckIcon size={11} />}
                {fmt(amt)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2.5 rounded-[14px] bg-lilac p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-15 font-bold text-indigo">{`${t.months[monthNumber(sel) - 1]} ${Math.floor(sel / 12)}`}</span>
          <span className="shrink-0 whitespace-nowrap text-15 font-bold text-indigo">{cur$(selAmount)}</span>
        </div>
        {unit === "week" && !cur.expenseId && (
          <div className="flex items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-13 text-muted">{`${cur$(unitAmount)} ×`}</span>
            {[4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setWeeks({ ...weeks, [sel]: n })}
                className={`h-9 grow rounded-[10px] border-[1.5px] border-indigo text-14 font-bold ${w === n ? "bg-indigo text-white" : "text-indigo"}`}
              >
                {t.weeksN(n)}
              </button>
            ))}
          </div>
        )}
        {cur.expenseId ? (
          <div className="flex items-center gap-2">
            <span className="flex grow items-center gap-1.5 text-14 font-bold text-green-ink">
              <CheckIcon size={15} />
              {t.paid}
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => undoRecurringPaid(id, monthToDate(sel).slice(0, 7)))}
              className="h-9 rounded-[10px] bg-white px-3.5 text-14 font-bold text-indigo disabled:opacity-60"
            >
              {t.undo}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => markRecurringPaid(id, monthToDate(sel).slice(0, 7), w))}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-indigo text-15 font-bold text-white disabled:opacity-60"
          >
            <CheckIcon size={15} />
            {pending ? t.saving : t.markAsPaid}
          </button>
        )}
        {error && <span className="text-13 font-semibold text-red-ink">{t.errors.invalid}</span>}
      </div>
    </div>
  );
}
