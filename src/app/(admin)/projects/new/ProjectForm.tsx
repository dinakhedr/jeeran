"use client";

import { useActionState, useState } from "react";
import { ErrorNote, Field, inputCls, Segmented, SubmitButton } from "@/components/Form";
import { PlusIcon } from "@/components/Icons";
import { createProject } from "@/lib/actions/projects";
import { amount as fmt } from "@/lib/format";
import { ar, en } from "@/lib/i18n/messages";

type Flat = { id: string; number: number; floor: string; level: number };

export function ProjectForm({ locale, flats, startMonth }: { locale: "ar" | "en"; flats: Flat[]; startMonth: string }) {
  const t = locale === "ar" ? ar : en;
  const [state, action] = useActionState(createProject, undefined);
  const [lines, setLines] = useState([{ key: 0, d: "", a: "" }]);
  const [method, setMethod] = useState<"full" | "instalments">("instalments");
  const [months, setMonths] = useState(4);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  // Controlled so a failed save (which resets the form) keeps what was typed.
  const [text, setText] = useState({ nameAr: "", nameEn: "", description: "", start: startMonth });
  const bind = (k: keyof typeof text) => ({ name: k, value: text[k], onChange: (e: { target: { value: string } }) => setText({ ...text, [k]: e.target.value }) });

  const totalCents = lines.reduce((s, l) => s + (Math.round(Number(l.a.replace(/,/g, "")) * 100) || 0), 0);
  const included = flats.length - excluded.size;
  const shareCents = included > 0 ? Math.floor(totalCents / included) : 0;
  const perMonth = method === "full" ? shareCents : Math.floor(shareCents / months);
  const cur = (n: number) => (locale === "en" ? `${t.currency} ${fmt(n)}` : `${fmt(n)} ${t.currency}`);
  const floors = [...new Map(flats.map((f) => [f.level, f.floor])).entries()].sort((a, b) => a[0] - b[0]);
  const box = "h-11 w-0 grow rounded-[10px] border-[1.5px] border-lilac-2 bg-white px-3 text-15 font-semibold";

  return (
    <form action={action} className="flex flex-col gap-3">
      <section className="flex flex-col gap-3.5 rounded-[18px] bg-white p-4">
        <Field label={t.nameAr}>
          <input {...bind("nameAr")} required maxLength={60} dir="rtl" className={inputCls} />
        </Field>
        <Field label={t.nameEn}>
          <input {...bind("nameEn")} required maxLength={60} dir="ltr" className={inputCls} />
        </Field>
        <Field label={t.descriptionOptional}>
          <input {...bind("description")} maxLength={500} className={inputCls} />
        </Field>
      </section>

      <section className="flex flex-col gap-2 rounded-[18px] bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-16 font-bold text-indigo">{t.budgetLines}</h2>
          <span className="whitespace-nowrap text-15 font-bold text-indigo">{cur(totalCents / 100)}</span>
        </div>
        {lines.map((l, i) => (
          <div key={l.key} className="flex gap-2">
            <input
              name="lineDesc"
              aria-label={t.lineDescription}
              placeholder={t.lineDescription}
              maxLength={120}
              value={l.d}
              onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, d: e.target.value } : x)))}
              className={`${box} grow-[2]`}
            />
            <input
              name="lineAmount"
              aria-label={t.amount}
              placeholder={t.amount}
              inputMode="decimal"
              dir="ltr"
              value={l.a}
              onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))}
              className={box}
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => setLines([...lines, { key: Math.max(...lines.map((x) => x.key)) + 1, d: "", a: "" }])}
          className="flex items-center gap-1.5 self-start py-1.5 text-14 font-bold text-indigo"
        >
          <PlusIcon size={14} />
          {t.addLine}
        </button>
      </section>

      <section className="flex flex-col gap-3.5 rounded-[18px] bg-white p-4">
        <h2 className="m-0 text-16 font-bold text-indigo">{t.paymentPlan}</h2>
        <Field label={t.collectionMethod}>
          <Segmented
            name="method"
            value={method}
            onChange={setMethod}
            options={[
              { value: "full", label: t.fullBeforeWork },
              { value: "instalments", label: t.instalments },
            ]}
          />
        </Field>
        <div className="flex gap-2.5">
          {method === "instalments" && (
            <Field label={t.numberOfMonths}>
              <select name="months" value={months} onChange={(e) => setMonths(Number(e.target.value))} className={inputCls}>
                {Array.from({ length: 23 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t.startMonth}>
            <input type="month" {...bind("start")} required className={inputCls} />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl bg-lilac px-3.5 py-2.5">
          <span className="truncate text-14 font-semibold text-indigo">{t.sharePerFlat(cur(shareCents / 100))}</span>
          {method === "instalments" && (
            <span className="whitespace-nowrap text-13 text-muted">
              {cur(perMonth / 100)} × {months}
            </span>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2.5 rounded-[18px] bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-16 font-bold text-indigo">{t.flatsIncluded}</h2>
          <span className="whitespace-nowrap text-13 font-semibold text-muted">
            {excluded.size === 0 ? t.allFlatsIncluded(flats.length) : t.nOfMFlats(included, flats.length)}
          </span>
        </div>
        <span className="text-12 text-faint">{t.excludeHint}</span>
        {floors.map(([level, name]) => (
          <div key={level} className="flex flex-col gap-1.5">
            <span className="text-13 font-bold text-muted">{name}</span>
            <div className="grid grid-cols-4 gap-2">
              {flats
                .filter((f) => f.level === level)
                .map((f) => {
                  const out = excluded.has(f.id);
                  return (
                    <label
                      key={f.id}
                      className={`flex h-12 cursor-pointer items-center justify-center rounded-xl text-16 font-bold ${
                        out ? "border-[1.5px] border-dashed border-past-line bg-lilac text-faint line-through" : "border border-indigo bg-indigo text-white"
                      }`}
                    >
                      <input
                        type="checkbox"
                        name={`exclude_${f.id}`}
                        checked={out}
                        onChange={() => {
                          const n = new Set(excluded);
                          if (out) n.delete(f.id);
                          else n.add(f.id);
                          setExcluded(n);
                        }}
                        className="sr-only"
                      />
                      {f.number}
                    </label>
                  );
                })}
            </div>
          </div>
        ))}
        <span className="text-12 text-faint">{t.surplusNote}</span>
      </section>

      <ErrorNote text={state?.error ? t.projectErrors[state.error] : undefined} />
      <SubmitButton pendingText={t.saving}>{t.saveProject}</SubmitButton>
    </form>
  );
}
