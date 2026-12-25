"use client";

import { Fragment, useState, type ReactNode } from "react";
import { ChevronDown } from "@/components/Icons";
import { Money } from "@/components/Money";

export type MonthCard = {
  key: number;
  name: string;
  title: string;
  total: number;
  paidText: string;
  /** settled: everyone paid (green). owing: someone has not (white, with the count in red). plain: a future month, or no dues tracked (white). */
  state: "settled" | "owing" | "plain";
  stateText: string | null;
  current: boolean;
  panel: ReactNode;
};

const look = {
  settled: { card: "bg-green-badge border-green-badge", note: "text-green-ink" },
  owing: { card: "bg-white border-white", note: "text-red-ink" },
  plain: { card: "bg-white border-white", note: "text-muted" },
};

/** 12 month cards, three to a row. A tapped month opens right under its own row. */
export function MonthCards({ cards, currency, closeLabel, initial }: { cards: MonthCard[]; currency: string; closeLabel: string; initial: number | null }) {
  const [open, setOpen] = useState<number | null>(initial);
  const rows = [0, 3, 6, 9].map((i) => cards.slice(i, i + 3));
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row) => {
        const shown = row.find((c) => c.key === open);
        return (
          <Fragment key={row[0].key}>
            <div className="grid grid-cols-3 gap-2">
              {row.map((c) => {
                const on = c.key === open;
                const s = look[c.state];
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-expanded={on}
                    onClick={() => setOpen(on ? null : c.key)}
                    className={`flex min-h-[108px] min-w-0 flex-col items-center justify-center gap-[3px] rounded-2xl border-[1.5px] px-1.5 py-2.5 ${
                      on ? "border-indigo bg-indigo text-white" : `${s.card} ${c.current ? "!border-amber" : ""}`
                    }`}
                  >
                    <span className={`text-15 font-bold ${on ? "" : "text-indigo"}`}>{c.name}</span>
                    <Money
                      value={c.total}
                      currency={currency}
                      className={`text-15 font-bold ${on ? "text-amber" : c.total ? "text-green-ink" : "text-faint"}`}
                      currencyClassName={`text-11 font-semibold ${on ? "text-amber" : c.total ? "text-green-ink" : "text-faint"}`}
                    />
                    <span className={`text-12 whitespace-nowrap ${on ? "text-lilac" : "text-muted"}`}>{c.paidText}</span>
                    {c.stateText && (
                      <span className={`text-12 font-bold whitespace-nowrap ${on ? (c.state === "owing" ? "text-[#FFC2B8]" : "text-lilac") : s.note}`}>{c.stateText}</span>
                    )}
                  </button>
                );
              })}
            </div>
            {shown && (
              <section className="flex flex-col gap-2.5 rounded-[18px] bg-white p-3">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="m-0 truncate text-16 font-bold text-indigo">{shown.title}</h2>
                  <button type="button" onClick={() => setOpen(null)} className="flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-lilac px-3 text-13 font-bold text-indigo">
                    {closeLabel}
                    <ChevronDown size={14} color="#2B2D6E" className="rotate-180" />
                  </button>
                </div>
                {shown.panel}
              </section>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
