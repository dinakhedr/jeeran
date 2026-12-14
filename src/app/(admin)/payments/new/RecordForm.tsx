"use client";

import { useRouter } from "next/navigation";
import { useActionState, useMemo, useState } from "react";
import { ErrorNote, Field, inputCls, Segmented, SubmitButton } from "@/components/Form";
import { CheckIcon } from "@/components/Icons";
import { recordPayment } from "@/lib/actions/money";
import { amount as fmt } from "@/lib/format";
import { ar, en } from "@/lib/i18n/messages";
import { monthNumber, monthToDate, openMonths, selectedCents, toggleThrough, yearOf, type Month, type PayMonthLike } from "@/lib/ledger";

type Props = {
  locale: "ar" | "en";
  flats: { number: number; floor: string }[];
  flat: number;
  fees: { id: string; name: string }[];
  feeId: string;
  months: PayMonthLike[];
  now: Month;
  today: string;
  people: { id: string; name: string; role: "owner" | "tenant" }[];
};

const ym = (m: Month) => monthToDate(m).slice(0, 7);

export function RecordForm({ locale, flats, flat, fees, feeId, months, now, today, people }: Props) {
  const t = locale === "ar" ? ar : en;
  const router = useRouter();
  const [state, action] = useActionState(recordPayment, undefined);
  const open = useMemo(() => openMonths(months), [months]);
  // Start with everything owed up to this month chosen.
  const [through, setThrough] = useState<Month | null>(() => {
    const owed = open.filter((m) => m <= now);
    return owed.length ? owed[owed.length - 1] : null;
  });
  const chosenCents = selectedCents(months, through);
  const [typed, setTyped] = useState<string | null>(null);
  const amountText = typed ?? (chosenCents ? String(chosenCents / 100) : "");
  const owedNowCents = months.filter((m) => m.charged && m.month <= now).reduce((s, m) => s + m.dueCents - m.paidCents, 0);
  const amountCents = Math.round(Number(amountText.replace(/,/g, "")) * 100) || 0;
  const leftCents = owedNowCents - amountCents;
  const years = [...new Set(months.map((m) => yearOf(m.month)))];
  const [year, setYear] = useState(() => yearOf(open[0] ?? now));
  const [method, setMethod] = useState<"instapay" | "cash">("instapay");
  const chosen = through === null ? [] : open.filter((m) => m <= through);
  const cur = (n: string) => (locale === "en" ? `${t.currency} ${n}` : `${n} ${t.currency}`);

  return (
    <form action={action} className="flex flex-col gap-3">
      <section className="flex flex-col gap-3.5 rounded-[18px] bg-white p-4">
        <Field label={t.flat}>
          <select
            name="flat"
            value={flat}
            onChange={(e) => router.replace(`/payments/new?flat=${e.target.value}${fees.length > 1 ? `&fee=${feeId}` : ""}`)}
            className={inputCls}
          >
            {flats.map((f) => (
              <option key={f.number} value={f.number}>
                {`${t.flatN(f.number)} · ${f.floor}`}
              </option>
            ))}
          </select>
        </Field>

        {fees.length > 1 ? (
          <Field label={t.fee}>
            <select name="fee" value={feeId} onChange={(e) => router.replace(`/payments/new?flat=${flat}&fee=${e.target.value}`)} className={inputCls}>
              {fees.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <input type="hidden" name="fee" value={feeId} />
        )}

        <Field label={t.amount}>
          <div className="relative">
            <input
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              onChange={(e) => setTyped(e.target.value)}
              className={`${inputCls} pr-16 text-20`}
              dir="ltr"
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-14 font-semibold text-muted">{t.currency}</span>
          </div>
        </Field>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-13 font-semibold text-muted">{t.coversYear(year)}</span>
            {years.length > 1 && (
              <span className="flex gap-1">
                {years.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setYear(y)}
                    className={`rounded-full px-2.5 py-[3px] text-12 font-bold ${y === year ? "bg-indigo text-white" : "bg-lilac text-indigo"}`}
                  >
                    {y}
                  </button>
                ))}
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {months
              .filter((m) => yearOf(m.month) === year)
              .map((m) => {
                const settled = m.charged && m.paidCents >= m.dueCents;
                const isChosen = chosen.includes(m.month);
                const left = (m.dueCents - m.paidCents) / 100;
                let cls = "border-lilac-2 bg-white text-muted";
                if (!m.charged) cls = "border-transparent bg-past-soft text-faint";
                else if (settled) cls = "border-transparent bg-green-soft text-green-ink";
                else if (isChosen) cls = "border-credit bg-credit text-white";
                return (
                  <button
                    key={m.month}
                    type="button"
                    disabled={!m.charged || settled}
                    onClick={() => {
                      setThrough(toggleThrough(months, through, m.month));
                      setTyped(null);
                    }}
                    aria-pressed={isChosen}
                    className="flex flex-col items-center"
                  >
                    <span className={`flex h-[52px] w-full flex-col items-center justify-center rounded-xl border-[1.5px] ${cls}`}>
                      <span className="text-13 font-bold">{t.monthsShort[monthNumber(m.month) - 1].slice(0, locale === "en" ? 3 : 10)}</span>
                      <span className="flex items-center gap-0.5 text-12 font-semibold">
                        {(settled || isChosen) && <CheckIcon size={11} />}
                        {!m.charged ? "—" : settled ? t.monthsPaid : fmt(left)}
                      </span>
                    </span>
                  </button>
                );
              })}
          </div>
          <span className="text-12 text-faint">{t.pickMonthsHint}</span>
          <input type="hidden" name="coversFrom" value={chosen.length ? ym(chosen[0]) : ""} />
          <input type="hidden" name="coversTo" value={chosen.length ? ym(chosen[chosen.length - 1]) : ""} />
        </div>

        <Field label={t.method}>
          <Segmented
            name="method"
            value={method}
            onChange={setMethod}
            options={[
              { value: "instapay", label: t.instapay },
              { value: "cash", label: t.cash },
            ]}
          />
        </Field>

        <Field label={t.date}>
          <input type="date" name="paidOn" defaultValue={today} max={today} required className={inputCls} />
        </Field>

        <Field label={t.paidBy}>
          <select name="payer" defaultValue={people.find((p) => p.role === "tenant")?.id ?? people[0]?.id ?? ""} className={inputCls}>
            <option value="">{t.notChosen}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.role === "owner" ? t.owner : t.tenant} · ${p.name}`}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t.note}>
          <input name="note" maxLength={500} placeholder={t.optional} className={inputCls} />
        </Field>
      </section>

      <p className="m-0 flex items-center justify-center gap-1.5 text-14 text-muted">
        <span>{leftCents >= 0 ? t.leftAfter : t.creditAfter}</span>
        <span className={`whitespace-nowrap font-bold ${leftCents > 0 ? "text-late-ink" : "text-green-ink"}`}>{cur(fmt(Math.abs(leftCents) / 100))}</span>
      </p>
      <ErrorNote text={state?.error ? t.errors[state.error] : undefined} />
      <SubmitButton pendingText={t.saving}>{t.savePayment}</SubmitButton>
    </form>
  );
}
