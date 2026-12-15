import { redirect } from "next/navigation";
import { ErrorNote } from "@/components/Form";
import { CheckIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { Money } from "@/components/Money";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { claimProject } from "@/lib/actions/resident";
import { currentMonth, getBuilding } from "@/lib/data";
import { amount, money, monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { getOwnerProjects } from "@/lib/project-data";
import { requireResident } from "@/lib/resident";
import { ProgressBar } from "@/app/(admin)/projects/bits";

export default async function OwnerProjectsPage({ searchParams }: PageProps<"/me/projects">) {
  const r = await requireResident();
  if (r.role !== "owner") redirect("/me"); // tenants don't see projects
  const { locale, t } = await getI18n();
  const b = await getBuilding(r.buildingId);
  if (!b || b.id !== r.buildingId) redirect("/sign-in");
  const now = currentMonth();
  const projects = await getOwnerProjects(b, r.flatId, now);
  const { saved, error } = await searchParams;
  const errorText = error === "tooManyClaims" ? t.tooManyClaims : error ? t.claimFailed : undefined;

  return (
    <>
      <ScreenHeader title={t.projects} subtitle={t.ownersOnly}>
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>
      {saved === "claim" && <SavedNotice text={t.claimSent} />}
      <ErrorNote text={errorText} />
      {projects.length === 0 && <p className="m-0 rounded-[18px] bg-white px-4 py-5 text-center text-15 text-muted">{t.noProjects}</p>}

      {projects.map((p) => {
        const left = Math.max(0, Math.round((p.share - p.paid) * 100) / 100);
        let covered = Math.round(p.paid * 100);
        const name = locale === "ar" ? p.nameAr : p.nameEn;
        return (
          <div key={p.id} className="flex flex-col gap-3">
            <section className="flex flex-col gap-3 rounded-[22px] bg-indigo px-[18px] py-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-17 font-bold">{name}</span>
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-[3px] text-12 font-bold text-white">{t.projectStatus[p.status]}</span>
              </div>
              <div className="flex gap-2">
                <div className="flex min-w-0 grow basis-0 flex-col gap-1">
                  <span className="truncate text-13 text-lilac-2">{t.yourShare}</span>
                  <Money value={p.share} currency={t.currency} className="text-24 font-bold text-white" currencyClassName="text-13 font-semibold text-lilac-2" />
                </div>
                <div className="flex min-w-0 grow basis-0 flex-col gap-1">
                  <span className="truncate text-13 text-lilac-2">{t.left}</span>
                  <Money value={left} currency={t.currency} className="text-24 font-bold text-amber" currencyClassName="text-13 font-semibold text-amber" />
                </div>
              </div>

              {p.next ? (
                <form action={claimProject} className="flex flex-col gap-3">
                  <input type="hidden" name="project" value={p.id} />
                  <div className="flex gap-1.5" role="radiogroup">
                    {(p.plan.length > 1 && p.next.leftCents < left * 100 - 0.5
                      ? [
                          { key: "next", label: t.instalmentN(p.next.index), value: p.next.leftCents / 100 },
                          { key: "all", label: t.wholeShare, value: left },
                        ]
                      : [{ key: "all", label: t.wholeShare, value: left }]
                    ).map((o, i) => (
                      <label
                        key={o.key}
                        className="flex min-w-0 grow basis-0 cursor-pointer flex-col items-center gap-0.5 rounded-xl bg-white/10 px-1 py-2 has-[:checked]:bg-white has-[:checked]:text-indigo"
                      >
                        <input type="radio" name="choice" value={o.key} defaultChecked={i === 0} className="sr-only" />
                        <span className="truncate text-13 font-semibold">{o.label}</span>
                        <span className="truncate text-15 font-bold">{money(o.value, t, locale)}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    {b.instapayLink ? (
                      <a
                        href={b.instapayLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-12 grow basis-0 items-center justify-center rounded-2xl bg-amber text-15 font-bold text-indigo no-underline"
                      >
                        {t.payWithInstapay}
                      </a>
                    ) : (
                      <span className="flex h-12 grow basis-0 items-center justify-center rounded-2xl bg-white/10 text-13 text-lilac-2">{t.noInstapay}</span>
                    )}
                    <button type="submit" className="h-12 grow basis-0 rounded-2xl border-[1.5px] border-white/40 text-15 font-bold text-white">
                      {t.iPaid}
                    </button>
                  </div>
                  {p.pending > 0 && <span className="text-12 font-semibold text-amber">{t.pendingAmount(money(p.pending, t, locale))}</span>}
                </form>
              ) : (
                <span className="flex items-center gap-1.5 text-14 font-semibold text-lilac-2">
                  <CheckIcon size={14} />
                  {t.projectPaidUp}
                </span>
              )}
            </section>

            <section className="flex flex-col gap-2.5 rounded-[18px] bg-white p-4">
              <h2 className="m-0 text-15 font-bold text-indigo">
                {p.plan.length > 1 ? t.yourPlan(p.plan.length, money(p.plan[0].cents / 100, t, locale)) : t.fullPaymentOn(monthLabel(p.plan[0].month, t, true))}
              </h2>
              <div className="grid grid-cols-4 gap-1.5">
                {p.plan.map((i) => {
                  const paid = covered >= i.cents;
                  covered = Math.max(0, covered - i.cents);
                  const due = !paid && i.month <= now;
                  const cls = paid ? "bg-green-soft text-green-ink" : due ? "bg-red-soft text-red-ink" : "border-[1.5px] border-lilac-2 bg-white text-muted";
                  return (
                    <span key={i.index} className={`flex h-[52px] flex-col items-center justify-center rounded-xl ${cls}`}>
                      <span className="text-12 font-bold">{monthLabel(i.month, t, true)}</span>
                      <span className="flex items-center gap-0.5 text-12 font-semibold">
                        {paid && <CheckIcon size={11} />}
                        {amount(i.cents / 100)}
                      </span>
                    </span>
                  );
                })}
              </div>
            </section>

            <section className="flex flex-col gap-1 rounded-[18px] bg-white px-4 pt-3.5 pb-1">
              <h2 className="m-0 pb-1.5 text-15 font-bold text-indigo">{t.budgetLines}</h2>
              {p.lines.map((l) => (
                <div key={l.id} className="flex items-center gap-2.5 border-t border-line py-2.5">
                  <span className="grow truncate text-14">{l.description}</span>
                  <Money value={l.amount} currency={t.currency} className="text-14 font-semibold" currencyClassName="text-12 text-muted" />
                </div>
              ))}
              <div className="flex flex-col gap-1.5 border-t border-line py-2.5">
                <span className="text-12 text-muted">{t.progressOf(money(p.collected, t, locale), money(p.total, t, locale))}</span>
                <ProgressBar value={p.collected} total={p.total} />
              </div>
            </section>
          </div>
        );
      })}
    </>
  );
}
