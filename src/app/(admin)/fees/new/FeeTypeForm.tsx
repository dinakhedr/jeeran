"use client";

import { useActionState } from "react";
import { ErrorNote, Field, inputCls, SubmitButton } from "@/components/Form";
import { addFeeType } from "@/lib/actions/money";
import { ar, en } from "@/lib/i18n/messages";

export function FeeTypeForm({ locale, thisMonth }: { locale: "ar" | "en"; thisMonth: string }) {
  const t = locale === "ar" ? ar : en;
  const [state, action] = useActionState(addFeeType, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <section className="flex flex-col gap-3.5 rounded-[18px] bg-white p-4">
        <Field label={t.nameAr}>
          <input name="nameAr" required maxLength={60} dir="rtl" className={inputCls} />
        </Field>
        <Field label={t.nameEn}>
          <input name="nameEn" required maxLength={60} dir="ltr" className={inputCls} />
        </Field>
        <Field label={t.firstRate}>
          <div className="flex gap-2">
            <div className="relative w-0 grow">
              <input name="amount" required inputMode="decimal" dir="ltr" className={`${inputCls} pr-14`} />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-13 font-semibold text-muted">{t.currency}</span>
            </div>
            <select name="unit" defaultValue="month" className={`${inputCls} w-0 grow`}>
              {(["month", "quarter", "year"] as const).map((u) => (
                <option key={u} value={u}>
                  {t.unitsChoice[u]}
                </option>
              ))}
            </select>
          </div>
        </Field>
        <Field label={t.starts}>
          <input type="month" name="from" defaultValue={thisMonth} required className={inputCls} />
        </Field>
      </section>
      <ErrorNote text={state?.error ? t.errors[state.error] : undefined} />
      <SubmitButton pendingText={t.saving}>{t.save}</SubmitButton>
    </form>
  );
}
