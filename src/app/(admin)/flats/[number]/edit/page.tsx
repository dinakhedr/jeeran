import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ErrorNote, Field, SubmitButton } from "@/components/Form";
import { inputCls } from "@/components/styles";
import { ChevronDown, PencilIcon, TrashIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { SavedNotice } from "@/components/Notice";
import { ScreenHeader } from "@/components/ScreenHeader";
import { addTenant, changeOwner, deleteFlatStatus, endTenancy, setFlatStatus, updateFlatStatus, updatePerson } from "@/lib/actions/flats";
import { currentBuilding } from "@/lib/building";
import { getFlatEdit, todayCairo, type EditPerson } from "@/lib/data";
import { monthLabel } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import type { Messages } from "@/lib/i18n/messages";
import { monthFromDate } from "@/lib/ledger";

const card = "flex flex-col gap-3 rounded-[18px] bg-white p-4";

/** A tap-to-open block inside a card, for the less common actions. */
function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-[14px] bg-lilac">
      <summary className="flex h-12 cursor-pointer list-none items-center justify-between gap-2 px-3.5 text-15 font-bold text-indigo [&::-webkit-details-marker]:hidden">
        <span className="truncate">{title}</span>
        <ChevronDown color="#2B2D6E" className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 px-3.5 pb-3.5">{children}</div>
    </details>
  );
}

function PersonFields({ t, p }: { t: Messages; p?: EditPerson | null }) {
  return (
    <>
      <Field label={t.personName}>
        <input name="name" required maxLength={80} defaultValue={p?.name ?? ""} className={inputCls} />
      </Field>
      <Field label={t.phone} hint={<span className="text-12 font-normal text-faint">{t.phoneHint}</span>}>
        <input name="phone" type="tel" inputMode="tel" dir="ltr" maxLength={20} defaultValue={p?.phone ?? ""} className={`${inputCls} rtl:text-right`} />
      </Field>
    </>
  );
}

function PastRow({ p, t }: { p: EditPerson; t: Messages }) {
  const label = (d: string) => monthLabel(monthFromDate(d), t, true);
  const range = p.start && p.end ? `${label(p.start)} – ${label(p.end)}` : p.end ? t.until(label(p.end)) : "";
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-past-soft px-3 py-2.5">
      <span className="truncate text-14 font-semibold text-muted">{p.name}</span>
      <span className="shrink-0 text-12 text-faint">{range}</span>
    </div>
  );
}

export default async function EditFlatPage({ params, searchParams }: PageProps<"/flats/[number]/edit">) {
  const [{ locale, t }, building] = await Promise.all([getI18n(), currentBuilding()]);
  if (!building) redirect("/more");
  const { number } = await params;
  const { saved, error } = await searchParams;
  const flat = /^\d+$/.test(number) ? await getFlatEdit(building, Number(number)) : null;
  if (!flat) notFound();
  const today = todayCairo();
  const n = String(flat.number);
  const current = flat.statuses.find((s) => s.from <= today) ?? flat.statuses.at(-1);
  const errorText = typeof error === "string" ? (t.flatErrors[error] ?? t.errors.invalid) : undefined;

  return (
    <>
      <ScreenHeader
        title={t.editFlat}
        subtitle={`${t.flatN(flat.number)} · ${locale === "ar" ? flat.floorAr : flat.floorEn}`}
        backHref={`/flats/${n}`}
        backLabel={t.back}
      >
        <LangSwitch locale={locale} t={t} />
      </ScreenHeader>

      <div id="form" className="contents" />
      {saved && <SavedNotice text={t.flatSaved} />}
      <ErrorNote text={errorText} />

      {/* Owner */}
      <section className={card}>
        <h2 className="m-0 text-16 font-bold text-indigo">{t.owner}</h2>
        {flat.owner ? (
          <form action={updatePerson} className="flex flex-col gap-3">
            <input type="hidden" name="flat" value={n} />
            <input type="hidden" name="contact" value={flat.owner.contactId} />
            <PersonFields t={t} p={flat.owner} />
            <SubmitButton pendingText={t.saving}>{t.saveChanges}</SubmitButton>
          </form>
        ) : (
          <span className="text-14 text-muted">{t.noOwner}</span>
        )}
        <More title={flat.owner ? t.changeOwner : t.newOwner}>
          {flat.owner && <span className="text-13 text-muted">{t.changeOwnerHint}</span>}
          <form action={changeOwner} className="flex flex-col gap-3">
            <input type="hidden" name="flat" value={n} />
            <PersonFields t={t} />
            <Field label={t.ownerFrom}>
              <input type="date" name="from" required defaultValue={today} className={inputCls} />
            </Field>
            <SubmitButton pendingText={t.saving}>{t.changeOwner}</SubmitButton>
          </form>
        </More>
        {flat.pastOwners.length > 0 && (
          <>
            <span className="pt-1 text-13 font-bold text-muted">{t.pastOwners}</span>
            {flat.pastOwners.map((p) => (
              <PastRow key={p.id} p={p} t={t} />
            ))}
          </>
        )}
      </section>

      {/* Tenants */}
      <section className={card}>
        <h2 className="m-0 text-16 font-bold text-tenant-ink">{t.tenants}</h2>
        {flat.tenants.length === 0 && <span className="text-14 text-muted">{t.noTenants}</span>}
        {flat.tenants.map((p) => (
          <div key={p.id} className="flex flex-col gap-3 rounded-[14px] border-s-4 border-tenant-ink bg-tenant-soft p-3">
            <form action={updatePerson} className="flex flex-col gap-3">
              <input type="hidden" name="flat" value={n} />
              <input type="hidden" name="contact" value={p.contactId} />
              <input type="hidden" name="tenancy" value={p.id} />
              <PersonFields t={t} p={p} />
              <Field label={t.tenantFrom}>
                <input type="date" name="start" defaultValue={p.start ?? ""} max={today} className={inputCls} />
              </Field>
              <SubmitButton pendingText={t.saving}>{t.saveChanges}</SubmitButton>
            </form>
            <More title={t.endTenancy}>
              <form action={endTenancy} className="flex flex-col gap-3">
                <input type="hidden" name="flat" value={n} />
                <input type="hidden" name="tenancy" value={p.id} />
                <Field label={t.movedOut}>
                  <input type="date" name="end" required defaultValue={today} className={inputCls} />
                </Field>
                <SubmitButton pendingText={t.saving}>{t.endTenancy}</SubmitButton>
              </form>
            </More>
          </div>
        ))}
        <More title={t.addTenant}>
          <form action={addTenant} className="flex flex-col gap-3">
            <input type="hidden" name="flat" value={n} />
            <PersonFields t={t} />
            <Field label={t.tenantFrom}>
              <input type="date" name="from" required defaultValue={today} className={inputCls} />
            </Field>
            {current?.status !== "rented" && (
              <label className="flex items-center gap-2.5 text-14 font-semibold">
                <input type="checkbox" name="markRented" defaultChecked className="h-5 w-5 shrink-0 accent-indigo" />
                <span className="truncate">{t.markRented}</span>
              </label>
            )}
            <SubmitButton pendingText={t.saving}>{t.addTenant}</SubmitButton>
          </form>
        </More>
        {flat.pastTenants.length > 0 && (
          <>
            <span className="pt-1 text-13 font-bold text-muted">{t.inactive}</span>
            {flat.pastTenants.map((p) => (
              <PastRow key={p.id} p={p} t={t} />
            ))}
          </>
        )}
      </section>

      {/* Status */}
      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 truncate text-16 font-bold text-indigo">{t.flatStatus}</h2>
          {current && <span className="shrink-0 rounded-full bg-lilac px-3 py-1 text-13 font-bold text-indigo">{t.statusName[current.status]}</span>}
        </div>
        <span className="text-13 text-muted">{t.statusHint}</span>
        <More title={t.changeStatus}>
          <form action={setFlatStatus} className="flex flex-col gap-3">
            <input type="hidden" name="flat" value={n} />
            <Field label={t.flatStatus}>
              <select name="status" defaultValue={current?.status ?? "owner"} className={inputCls}>
                {(["owner", "rented", "empty"] as const).map((s) => (
                  <option key={s} value={s}>
                    {t.statusName[s]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.statusFrom}>
              <input type="month" name="from" required defaultValue={today.slice(0, 7)} className={inputCls} />
            </Field>
            <SubmitButton pendingText={t.saving}>{t.changeStatus}</SubmitButton>
          </form>
        </More>
        {flat.statuses.length > 0 && (
          <>
            <span className="pt-1 text-13 font-bold text-muted">{t.statusHistory}</span>
            {flat.statuses.map((s) => (
              <details key={s.id} className="group rounded-xl bg-past-soft">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
                  <span className="grow truncate text-14 font-semibold">{t.statusName[s.status]}</span>
                  <span className="shrink-0 text-12 text-muted">{t.since(monthLabel(monthFromDate(s.from), t, true))}</span>
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-indigo group-open:bg-indigo group-open:text-white">
                    <PencilIcon size={15} />
                  </span>
                </summary>
                <div className="flex flex-col gap-3 px-3 pb-3">
                  <form action={updateFlatStatus} className="flex flex-col gap-3">
                    <input type="hidden" name="flat" value={n} />
                    <input type="hidden" name="id" value={s.id} />
                    <Field label={t.flatStatus}>
                      <select name="status" defaultValue={s.status} className={inputCls}>
                        {(["owner", "rented", "empty"] as const).map((x) => (
                          <option key={x} value={x}>
                            {t.statusName[x]}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={t.statusFrom}>
                      <input type="month" name="from" required defaultValue={s.from.slice(0, 7)} className={inputCls} />
                    </Field>
                    <SubmitButton pendingText={t.saving}>{t.saveChanges}</SubmitButton>
                  </form>
                  {flat.statuses.length > 1 && (
                    <form action={deleteFlatStatus}>
                      <input type="hidden" name="flat" value={n} />
                      <input type="hidden" name="id" value={s.id} />
                      <button
                        type="submit"
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-soft text-15 font-bold text-red-ink"
                      >
                        <TrashIcon size={18} />
                        {t.deleteStatusRow}
                      </button>
                    </form>
                  )}
                </div>
              </details>
            ))}
          </>
        )}
      </section>
    </>
  );
}
