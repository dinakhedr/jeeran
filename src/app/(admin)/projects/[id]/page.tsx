import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Field, inputCls, SubmitButton } from "@/components/Form";
import { PlusIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { deleteProject, recordProjectPayment, setProjectStatus } from "@/lib/actions/projects";
import { currentBuilding } from "@/lib/building";
import { todayCairo } from "@/lib/data";
import { amount, money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { toCents } from "@/lib/ledger";
import { getProject } from "@/lib/project-data";
import { schedule } from "@/lib/projects";
import { ProgressBar, StatusBadge } from "../bits";

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const [{ id }, { saved, error }] = await Promise.all([params, searchParams]);
  const p = await getProject(building, id);
  if (!p) notFound();
  const name = locale === "ar" ? p.nameAr : p.nameEn;
  const included = p.flats.filter((f) => !f.excluded);
  const share = included[included.length - 1]?.share ?? 0; // the plain share, without leftover cents
  const plan = schedule(toCents(share), p.planMonths, p.start);
  const paidCount = included.filter((f) => f.paid >= f.share - 0.004).length;
  const floors = [...new Map(p.flats.map((f) => [f.level, locale === "ar" ? f.floorAr : f.floorEn])).entries()].sort((a, b) => a[0] - b[0]);
  const card = "flex flex-col rounded-[18px] bg-white px-4 pt-3.5 pb-1";
  const row = "flex items-center gap-2.5 border-t border-line py-2.5";

  return (
    <>
      <ScreenHeader title={name} subtitle={t.projectOwnersOnly} backHref="/projects" backLabel={t.back}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      {saved && <SavedNotice text={saved === "payment" ? t.paymentSaved : t.projectSaved} />}
      {error && (
        <p className="m-0 rounded-xl bg-red-soft px-3.5 py-2.5 text-14 font-semibold text-red-ink">
          {error === "inUse" ? t.projectInUse : t.errors.invalid}
        </p>
      )}

      <div className="flex flex-col gap-2.5 rounded-[22px] bg-indigo px-[18px] py-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-15 text-lilac">{t.collected}</span>
          <StatusBadge status={p.status} label={t.projectStatus[p.status]} />
        </div>
        <span className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-32 font-bold text-amber">{amount(p.collected)}</span>
          <span className="text-15 text-lilac">/ {money(p.total, t, locale)}</span>
        </span>
        <ProgressBar value={p.collected} total={p.total} />
        <span className="flex justify-between gap-2 text-13 text-lilac">
          <span className="truncate">{t.flatsPaid(paidCount, included.length)}</span>
          <span className="whitespace-nowrap">
            {t.spent} {money(p.spent, t, locale)}
          </span>
        </span>
      </div>

      {p.description && <p className="m-0 rounded-[18px] bg-white px-4 py-3 text-14 text-muted">{p.description}</p>}

      <section className={card}>
        <div className="flex items-center justify-between pb-2">
          <h2 className="m-0 text-16 font-bold text-indigo">{t.budgetLines}</h2>
          <Money value={p.total} currency={t.currency} className="text-15 font-bold text-indigo" currencyClassName="text-12 font-semibold text-muted" />
        </div>
        {p.lines.map((l) => (
          <div key={l.id} className={row}>
            <span className="grow truncate text-15">{l.description}</span>
            <Money value={l.amount} currency={t.currency} className="text-15 font-semibold" currencyClassName="text-12 text-muted" />
          </div>
        ))}
      </section>

      <section className={card}>
        <h2 className="m-0 pb-2 text-16 font-bold text-indigo">{t.paymentPlan}</h2>
        <div className={row}>
          <span className="grow truncate text-14 font-semibold">{t.collectionMethod}</span>
          <span className="whitespace-nowrap text-14 text-muted">{p.method === "full" ? t.fullBeforeWork : t.instalments}</span>
        </div>
        <div className={row}>
          <span className="grow truncate text-14 font-semibold">{t.sharePerFlat(money(share, t, locale))}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 border-t border-line py-2.5">
          {plan.map((i) => (
            <span key={i.index} className="flex flex-col items-center rounded-xl bg-lilac px-2.5 py-1.5">
              <span className="text-12 font-bold text-indigo">{monthLabel(i.month, t, true)}</span>
              <span className="text-12 text-muted">{amount(i.cents / 100)}</span>
            </span>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-[18px] bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-16 font-bold text-indigo">{t.flatsIncluded}</h2>
          <span className="whitespace-nowrap text-13 font-semibold text-muted">
            {included.length === p.flats.length ? t.allFlatsIncluded(p.flats.length) : t.nOfMFlats(included.length, p.flats.length)}
          </span>
        </div>
        {floors.map(([level, floor]) => (
          <div key={level} className="flex flex-col gap-1.5">
            <span className="text-13 font-bold text-muted">{floor}</span>
            <div className="grid grid-cols-4 gap-2">
              {p.flats
                .filter((f) => f.level === level)
                .map((f) => {
                  const full = f.paid >= f.share - 0.004;
                  const cls = f.excluded
                    ? "border-[1.5px] border-dashed border-past-line bg-lilac text-faint"
                    : full
                      ? "border border-indigo bg-indigo text-white"
                      : f.paid > 0
                        ? "border border-amber bg-amber-soft text-indigo"
                        : "border-[1.5px] border-lilac-2 bg-white text-ink";
                  return (
                    <span key={f.id} className={`flex h-14 flex-col items-center justify-center rounded-xl ${cls}`}>
                      <span className="text-16 font-bold">{f.number}</span>
                      <span className={`text-11 font-semibold ${full && !f.excluded ? "text-amber" : ""}`}>
                        {f.excluded ? "—" : amount(f.paid)}
                      </span>
                    </span>
                  );
                })}
            </div>
          </div>
        ))}
        <span className="text-12 text-faint">{t.surplusNote}</span>
      </section>

      <details className="group rounded-[18px] bg-white px-4">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 py-3.5 text-15 font-bold text-indigo [&::-webkit-details-marker]:hidden">
          <PlusIcon size={14} />
          {t.recordProjectPayment}
        </summary>
        <form action={recordProjectPayment} className="flex flex-col gap-3 pb-4">
          <input type="hidden" name="project" value={p.id} />
          <div className="flex gap-2.5">
            <Field label={t.flat}>
              <select name="flat" className={inputCls}>
                {included.map((f) => (
                  <option key={f.id} value={f.number}>
                    {`${t.flatN(f.number)} · ${amount(Math.max(0, f.share - f.paid))}`}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.amount}>
              <input name="amount" required inputMode="decimal" dir="ltr" defaultValue={amount(plan[0]?.cents / 100 || 0).replace(/,/g, "")} className={inputCls} />
            </Field>
          </div>
          <div className="flex gap-2.5">
            <Field label={t.method}>
              <select name="method" defaultValue="instapay" className={inputCls}>
                <option value="instapay">{t.instapay}</option>
                <option value="cash">{t.cash}</option>
              </select>
            </Field>
            <Field label={t.date}>
              <input type="date" name="paidOn" required defaultValue={todayCairo()} max={todayCairo()} className={inputCls} />
            </Field>
          </div>
          <SubmitButton pendingText={t.saving}>{t.savePayment}</SubmitButton>
        </form>
      </details>

      <Link
        href={`/expenses/new?fund=${p.feeTypeId}`}
        className="flex h-[52px] items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-indigo-2 text-16 font-bold text-indigo no-underline"
      >
        <PlusIcon size={16} />
        {t.addExpense}
      </Link>

      <section className={card}>
        <form action={setProjectStatus} className="flex items-center gap-2.5 pb-3">
          <input type="hidden" name="project" value={p.id} />
          <span className="shrink-0 text-14 font-bold">{t.markStatus}</span>
          <select name="status" defaultValue={p.status} className={`${inputCls} w-0 grow`}>
            {(["collecting", "in_progress", "done"] as const).map((s) => (
              <option key={s} value={s}>
                {t.projectStatus[s]}
              </option>
            ))}
          </select>
          <button type="submit" className="h-11 shrink-0 rounded-[10px] bg-indigo px-4 text-15 font-bold text-white">
            {t.save}
          </button>
        </form>
        {p.collected === 0 && p.spent === 0 && (
          <form action={deleteProject} className="border-t border-line">
            <input type="hidden" name="project" value={p.id} />
            <button type="submit" className="w-full py-3 text-start text-15 font-semibold text-red-ink">
              {t.deleteProject}
            </button>
          </form>
        )}
      </section>
    </>
  );
}
