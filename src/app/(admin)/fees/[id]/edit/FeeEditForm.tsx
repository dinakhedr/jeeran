"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ErrorNote, Field, inputCls, SubmitButton } from "@/components/Form";
import { ChevronForward } from "@/components/Icons";
import { feeBanner } from "@/components/styles";
import { updateFeeType } from "@/lib/actions/money";
import { ar, en } from "@/lib/i18n/messages";

type Fee = {
  id: string;
  nameAr: string;
  nameEn: string;
  color: string;
  payOptions: string[];
  dueDay: number;
  graceDays: number;
  allowPrepayNextYear: boolean;
};

const card = "flex flex-col gap-3.5 rounded-[18px] bg-white p-4";
const h2 = "m-0 text-17 font-bold text-indigo";
const label = "text-13 font-semibold text-muted";

export function FeeEditForm({ locale, fee, whoPays }: { locale: "ar" | "en"; fee: Fee; whoPays: string }) {
  const t = locale === "ar" ? ar : en;
  const [state, action] = useActionState(updateFeeType, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="fee" value={fee.id} />

      <section className={card}>
        <h2 className={h2}>{t.nameAndColour}</h2>
        <Field label={t.nameAr}>
          <input name="nameAr" required maxLength={60} dir="rtl" defaultValue={fee.nameAr} className={inputCls} />
        </Field>
        <Field label={t.nameEn}>
          <input name="nameEn" required maxLength={60} dir="ltr" defaultValue={fee.nameEn} className={inputCls} />
        </Field>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className={`${label} mb-2 p-0`}>{t.bannerColour}</legend>
          <div className="flex flex-wrap gap-3 px-1 py-0.5">
            {Object.entries(feeBanner).map(([key, c]) => (
              <label
                key={key}
                title={t.colourNames[key]}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl has-checked:ring-2 has-checked:ring-indigo has-checked:ring-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-amber"
                style={{ background: c.swatch }}
              >
                <input type="radio" name="color" value={key} defaultChecked={fee.color === key} aria-label={t.colourNames[key]} className="sr-only" />
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className={card}>
        <h2 className={h2}>{t.paymentSection}</h2>
        <fieldset className="m-0 flex flex-col border-0 p-0">
          <legend className={`${label} mb-2 p-0`}>{t.allowedWays}</legend>
          <div className="flex gap-2">
            {(["month", "quarter", "year"] as const).map((u) => (
              <label
                key={u}
                className="flex h-11 min-w-0 grow basis-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-lilac-2 bg-white px-1 text-15 font-bold text-indigo has-checked:border-indigo has-checked:bg-indigo has-checked:text-white"
              >
                <input type="checkbox" name={`pay_${u}`} defaultChecked={fee.payOptions.includes(u)} className="h-4 w-4 shrink-0 accent-amber" />
                <span className="truncate">{t.unitsChoice[u]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex gap-2.5">
          <div className="min-w-0 grow basis-0">
            <Field label={t.dueDay}>
              <select name="dueDay" defaultValue={String(fee.dueDay)} className={inputCls}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {t.dayN(d)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="min-w-0 grow basis-0">
            <Field label={t.gracePeriod}>
              <span className={`${inputCls} flex items-center gap-2 focus-within:border-indigo`}>
                <input
                  name="graceDays"
                  inputMode="numeric"
                  maxLength={2}
                  defaultValue={String(fee.graceDays)}
                  className="w-0 min-w-0 grow bg-transparent font-semibold outline-none"
                />
                <span className="shrink-0 text-14 font-normal text-muted">{t.days}</span>
              </span>
            </Field>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-3 border-t border-line pt-3">
          <span className="flex min-w-0 grow flex-col gap-0.5">
            <span className="text-15 font-bold whitespace-normal">{t.prepayNextYear}</span>
            <span className="text-13 font-normal whitespace-normal text-muted">{t.prepayHint}</span>
          </span>
          <input type="checkbox" role="switch" name="prepay" defaultChecked={fee.allowPrepayNextYear} className="peer sr-only" />
          <span
            aria-hidden
            className="relative h-[30px] w-[50px] shrink-0 rounded-full bg-lilac-2 transition-colors peer-checked:bg-indigo peer-focus-visible:outline-2 peer-focus-visible:outline-amber after:absolute after:top-[3px] after:start-[3px] after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:after:start-[23px]"
          />
        </label>
      </section>

      <Link href={`/fees/${fee.id}`} className="flex items-center gap-2.5 rounded-[18px] bg-white p-4 text-ink no-underline">
        <span className="flex min-w-0 grow flex-col">
          <span className="text-17 font-bold text-indigo">{t.whoPays}</span>
          <span className="truncate text-14 text-muted">{whoPays}</span>
        </span>
        <ChevronForward color="#7A7C9A" />
      </Link>

      <ErrorNote text={state?.error ? t.errors[state.error] : undefined} />
      <SubmitButton pendingText={t.saving}>{t.saveChanges}</SubmitButton>
      <span className="text-center text-13 text-muted">{t.ratesEditedOnFees}</span>
    </form>
  );
}
