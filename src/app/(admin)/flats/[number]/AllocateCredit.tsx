"use client";

import { useState, useTransition } from "react";
import { ErrorNote } from "@/components/Form";
import { ChevronDown, CloseIcon } from "@/components/Icons";
import { Money } from "@/components/Money";
import { allocateCredit } from "@/lib/actions/money";
import { amount, money } from "@/lib/format";
import { ar, en } from "@/lib/i18n/messages";
import { monthNumber, monthToDate, spreadCredit, suggestCredit, yearOf, type CreditMonth, type Month } from "@/lib/ledger";

type Props = {
  locale: "ar" | "en";
  flat: number;
  creditCents: number; // everything that can be spread, allocated or not
  options: CreditMonth[];
  allocated: CreditMonth[];
};

/** Spread a flat's credit over later months. Opens and closes; saved months can be removed again. */
export function AllocateCredit({ locale, flat, creditCents, options, allocated }: Props) {
  const t = locale === "ar" ? ar : en;
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Month[]>(() => {
    const kept = [...new Set(allocated.map((a) => a.month))].filter((m) => options.some((o) => o.month === m));
    return kept.length ? kept : suggestCredit(options, creditCents);
  });
  const [error, setError] = useState<string>();
  const [saving, start] = useTransition();

  const spread = spreadCredit(options, creditCents, picked) ?? [];
  const leftCents = creditCents - spread.reduce((s, x) => s + x.cents, 0);
  const savedCents = allocated.reduce((s, x) => s + x.cents, 0);
  const allSaved = savedCents > 0 && savedCents >= creditCents;
  const years = [...new Set(options.map((o) => yearOf(o.month)))];

  const tap = (m: Month) => {
    setError(undefined);
    if (picked.includes(m)) setPicked(picked.filter((x) => x !== m));
    else if (leftCents > 0) setPicked([...picked, m]);
  };
  const save = () =>
    start(async () => {
      const r = await allocateCredit(flat, picked.map((m) => monthToDate(m).slice(0, 7)));
      if (r.error) setError(r.error);
      else setOpen(false);
    });

  return (
    <section className={`flex flex-col rounded-[18px] border-[1.5px] bg-white px-4 py-1 ${allSaved ? "border-[#8CCFB9]" : "border-amber"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[52px] items-center gap-2.5 text-start">
        <h2 className="m-0 grow truncate text-16 font-bold text-indigo">{allSaved ? t.creditAllocated : t.allocateCredit}</h2>
        <span className={`shrink-0 rounded-full px-3 py-1 ${allSaved ? "bg-green-badge text-green-ink" : "bg-amber-soft text-amber-ink"}`}>
          <Money value={(allSaved ? savedCents : creditCents - savedCents) / 100} currency={t.currency} className="text-15 font-bold" currencyClassName="text-11 font-semibold" />
        </span>
        <ChevronDown size={18} color="#2B2D6E" className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="flex flex-col gap-3 pt-1 pb-3">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-13 text-muted">{t.tapToAllocate}</span>
            <button
              type="button"
              disabled={!picked.length || saving}
              onClick={() => setPicked([])}
              className="h-9 shrink-0 rounded-[10px] bg-red-soft px-3 text-13 font-bold whitespace-nowrap text-red-ink disabled:opacity-40"
            >
              {t.removeAll}
            </button>
          </div>
          {years.map((y) => {
            const months = options.filter((o) => yearOf(o.month) === y);
            const same = months.every((o) => o.cents === months[0].cents);
            return (
              <div key={y} className="flex flex-col gap-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-15 font-bold">{y}</span>
                  {same && <span className="truncate text-13 text-muted">{t.aMonth(money(months[0].cents / 100, t, locale))}</span>}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {months.map((o) => {
                    const on = picked.includes(o.month);
                    const takes = spread.find((x) => x.month === o.month)?.cents ?? 0;
                    return (
                      <button
                        key={o.month}
                        type="button"
                        aria-pressed={on}
                        disabled={saving || (!on && leftCents <= 0)}
                        onClick={() => tap(o.month)}
                        className={`relative flex h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] px-0.5 ${
                          on ? "border-indigo bg-indigo text-white" : leftCents > 0 ? "border-lilac-2 bg-white text-ink" : "border-lilac-2 bg-white text-faint"
                        }`}
                      >
                        <span className="text-13 font-semibold">{t.monthsShort[monthNumber(o.month) - 1]}</span>
                        <span className={`text-12 font-bold whitespace-nowrap ${on ? "text-amber" : "text-faint"}`}>
                          {on ? `${amount(takes / 100)} ${t.currency}` : "—"}
                        </span>
                        {on && (
                          <span className="absolute -end-[5px] -top-[7px] flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-red-ink">
                            <CloseIcon size={10} color="#FFFFFF" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
            <span className="truncate text-14 text-muted">{t.leftToAllocate}</span>
            <Money value={leftCents / 100} currency={t.currency} className="text-18 font-bold" currencyClassName="text-11 font-semibold text-muted" />
          </div>
          <ErrorNote text={error ? t.errors[error] : undefined} />
          <button
            type="button"
            disabled={saving || (!picked.length && !allocated.length)}
            onClick={save}
            className="h-[50px] rounded-[14px] bg-indigo text-16 font-bold text-white disabled:opacity-50"
          >
            {saving ? t.saving : t.save}
          </button>
        </div>
      )}
    </section>
  );
}
