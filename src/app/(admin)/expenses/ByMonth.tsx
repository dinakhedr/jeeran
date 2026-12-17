"use client";

import { useState } from "react";
import { amount } from "@/lib/format";
import { ar, en } from "@/lib/i18n/messages";

type Item = { id: string; month: number; description: string; spentOn: string; amount: number; category: string | null };

/** 12 month tiles; tapping one lists that month's expenses under the grid. */
export function ByMonth({ locale, year, firstMonth, items }: { locale: "ar" | "en"; year: number; firstMonth: number; items: Item[] }) {
  const t = locale === "ar" ? ar : en;
  const [open, setOpen] = useState<number | null>(null);
  const day = (iso: string) => `${Number(iso.slice(8, 10))} ${t.monthsShort[Number(iso.slice(5, 7)) - 1]}`;
  const list = open === null ? [] : items.filter((e) => e.month === open);

  return (
    <>
      <div className="grid grid-cols-4 gap-1.5">
        {Array.from({ length: 12 }, (_, i) => {
          const m = firstMonth + i;
          const sum = items.filter((e) => e.month === m).reduce((s, e) => s + e.amount, 0);
          const selected = open === m;
          const style = selected
            ? "bg-indigo text-white"
            : sum > 0
              ? "bg-lilac text-indigo"
              : "bg-past-soft text-faint";
          return (
            <button
              key={m}
              type="button"
              aria-pressed={selected}
              onClick={() => setOpen(selected ? null : m)}
              className={`flex h-[50px] flex-col items-center justify-center rounded-xl ${style}`}
            >
              <span className="text-13 font-bold">{t.monthsShort[i].slice(0, locale === "en" ? 3 : 10)}</span>
              <span className={`text-12 font-semibold ${selected ? "text-amber" : ""}`}>{sum > 0 ? amount(sum) : "—"}</span>
            </button>
          );
        })}
      </div>
      {open !== null && (
        <div className="flex flex-col rounded-[14px] bg-past-soft px-3 pt-2.5 pb-1">
          <span className="pb-1.5 text-14 font-bold text-indigo">{t.monthExpenses(`${t.months[open - firstMonth]} ${year}`)}</span>
          {list.length === 0 && <span className="border-t border-line py-2.5 text-13 text-muted">{t.noExpensesMonth}</span>}
          {list.map((e) => (
            <div key={e.id} className="flex items-center gap-2.5 border-t border-line py-2">
              <span className="flex min-w-0 grow flex-col">
                <span className="truncate text-14 font-semibold">{e.description}</span>
                <span className="truncate text-12 text-muted">{[day(e.spentOn), e.category].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap text-14 font-bold text-indigo">
                {amount(e.amount)} <span className="text-11 text-muted">{t.currency}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
