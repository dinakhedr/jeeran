"use client";

import { useActionState, useState } from "react";
import { ErrorNote, Field, inputCls, Segmented, SubmitButton } from "@/components/Form";
import { addExpense } from "@/lib/actions/money";
import { ar, en } from "@/lib/i18n/messages";

type Opt = { id: string; name: string };

export function ExpenseForm({
  locale,
  categories,
  funds,
  today,
  thisMonth,
}: {
  locale: "ar" | "en";
  categories: Opt[];
  funds: Opt[];
  today: string;
  thisMonth: string; // YYYY-MM
}) {
  const t = locale === "ar" ? ar : en;
  const [state, action] = useActionState(addExpense, undefined);
  const [type, setType] = useState<"oneoff" | "recurring">("oneoff");
  const [unit, setUnit] = useState<"week" | "month">("week");
  const [method, setMethod] = useState<"instapay" | "cash">("cash");

  return (
    <form action={action} className="flex flex-col gap-3">
      <section className="flex flex-col gap-3.5 rounded-[18px] bg-white p-4">
        <Field label={t.type}>
          <Segmented
            name="type"
            value={type}
            onChange={setType}
            options={[
              { value: "oneoff", label: t.oneOff },
              { value: "recurring", label: t.recurring },
            ]}
          />
        </Field>

        <Field label={t.description}>
          <input name="description" required maxLength={200} placeholder={t.descriptionExample} className={inputCls} />
        </Field>

        <Field label={t.amount}>
          <div className="relative">
            <input name="amount" required inputMode="decimal" autoComplete="off" dir="ltr" className={`${inputCls} pr-16 text-20`} />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-14 font-semibold text-muted">{t.currency}</span>
          </div>
        </Field>

        {type === "oneoff" ? (
          <>
            <Field label={t.paidOn}>
              <input type="date" name="spentOn" defaultValue={today} max={today} required className={inputCls} />
            </Field>
            <Field label={t.method}>
              <Segmented
                name="method"
                value={method}
                onChange={setMethod}
                options={[
                  { value: "cash", label: t.cash },
                  { value: "instapay", label: t.instapay },
                ]}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label={t.per}>
              <Segmented
                name="unit"
                value={unit}
                onChange={setUnit}
                options={[
                  { value: "week", label: t.week },
                  { value: "month", label: t.monthWord },
                ]}
              />
            </Field>
            <Field label={t.paymentDay}>
              <select name="payDay" defaultValue="last" className={inputCls}>
                <option value="last">{t.lastDayOfMonth}</option>
                {Array.from({ length: 28 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {t.dayOfMonth(i + 1)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.starts}>
              <input type="month" name="startsOn" defaultValue={thisMonth} required className={inputCls} />
            </Field>
          </>
        )}

        <Field label={t.category}>
          <select name="category" defaultValue={categories[0]?.id ?? ""} className={inputCls}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        {funds.length > 1 ? (
          <Field label={t.fund}>
            <select name="fund" defaultValue={funds[0].id} className={inputCls}>
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          funds[0] && <input type="hidden" name="fund" value={funds[0].id} />
        )}
      </section>
      <ErrorNote text={state?.error ? t.errors[state.error] : undefined} />
      <SubmitButton pendingText={t.saving}>{t.saveExpense}</SubmitButton>
    </form>
  );
}
