"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { PencilIcon, PlusIcon, TrashIcon } from "@/components/Icons";
import { inputCls } from "@/components/styles";
import { addTenant, changeOwner, deleteFlatStatus, endTenancy, saveFlat, setFlatStatus } from "@/lib/actions/flats";
import type { EditPerson } from "@/lib/data";
import { monthLabel } from "@/lib/format";
import { ar, en } from "@/lib/i18n/messages";
import { monthFromDate, type Status } from "@/lib/ledger";

// The Edit flat screen. Names, phones, move-in dates and status rows all save
// with the one "Save changes" button pinned above the tabs. Side actions
// (change owner, add tenant, end tenancy, add a status change) open small
// panels with their own small, outlined buttons. Inputs point at their form
// with the `form` attribute, so no form is nested inside another.

type Flat = {
  number: number;
  statuses: { id: string; status: Status; from: string }[];
  owner: EditPerson | null;
  pastOwners: EditPerson[];
  tenants: EditPerson[];
  pastTenants: EditPerson[];
};

const MAIN = "flat-main";
const card = "flex flex-col gap-3 rounded-[18px] bg-white p-4";
const small = "h-11 " + inputCls.replace("h-12 ", "");
const label = "text-13 font-semibold text-muted";

function Input({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between gap-2">
        <span className={`${label} truncate`}>{title}</span>
        {hint && <span className="text-12 text-faint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** A small rounded button that opens a side panel. */
function Pill({ icon, children, onClick, tone = "indigo" }: { icon: ReactNode; children: ReactNode; onClick: () => void; tone?: "indigo" | "tenant" }) {
  const cls = tone === "tenant" ? "border-[#E8C77A] text-tenant-ink" : "border-lilac-2 text-indigo";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-10 items-center gap-1.5 self-start rounded-full border-[1.5px] bg-white px-3.5 text-14 font-bold ${cls}`}
    >
      {icon}
      {children}
    </button>
  );
}

/** Cancel and a small outlined confirm button, for side panels only. */
function PanelButtons({ form, text, cancel, onCancel }: { form: string; text: string; cancel: string; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onCancel} className="h-10 rounded-xl px-4 text-14 font-bold text-muted">
        {cancel}
      </button>
      <button type="submit" form={form} className="h-10 rounded-xl bg-white px-[18px] text-14 font-bold text-indigo shadow-[inset_0_0_0_1.5px_#2B2D6E]">
        {text}
      </button>
    </div>
  );
}

function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-lilac-2 p-3">
      {title && <span className="text-15 font-bold text-indigo">{title}</span>}
      {children}
    </div>
  );
}

function SaveBar({ dirty, t }: { dirty: boolean; t: typeof en }) {
  const { pending } = useFormStatus();
  return (
    <div className="sticky bottom-[calc(63px+max(14px,env(safe-area-inset-bottom)))] z-10 -mx-4 -mb-4 mt-1 flex items-center gap-2.5 border-t border-line bg-white px-4 py-2.5 shadow-[0_-6px_16px_rgba(25,26,58,0.08)]">
      <span className="grow truncate text-13 text-muted">{dirty ? t.unsavedChanges : t.noChangesYet}</span>
      <button
        type="submit"
        disabled={pending}
        className={`h-12 shrink-0 rounded-[14px] px-7 text-16 font-bold text-white disabled:opacity-60 ${dirty ? "bg-indigo" : "bg-[#9FA0C4]"}`}
      >
        {pending ? t.saving : t.saveChanges}
      </button>
    </div>
  );
}

export function FlatEditForm({ locale, flat, today }: { locale: "ar" | "en"; flat: Flat; today: string }) {
  const t = locale === "ar" ? ar : en;
  const n = String(flat.number);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<string | null>(null);
  const current = flat.statuses.find((s) => s.from <= today) ?? flat.statuses.at(-1);
  const month = (d: string) => monthLabel(monthFromDate(d), t, true);

  // Any typing in the main form lights up the Save button.
  useEffect(() => {
    const mark = (e: Event) => {
      if ((e.target as HTMLInputElement | null)?.form?.id === MAIN) setDirty(true);
    };
    document.addEventListener("input", mark);
    document.addEventListener("change", mark);
    return () => {
      document.removeEventListener("input", mark);
      document.removeEventListener("change", mark);
    };
  }, []);

  const past = (p: EditPerson) => {
    const range = p.start && p.end ? `${month(p.start)} – ${month(p.end)}` : p.end ? t.until(month(p.end)) : "";
    return (
      <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-past-soft px-3 py-2.5">
        <span className="truncate text-14 font-semibold text-muted">{p.name}</span>
        <span className="shrink-0 text-12 text-faint">{range}</span>
      </div>
    );
  };

  const personInputs = (prefix: string, p: EditPerson | null, form: string) => (
    <>
      <Input title={t.personName}>
        <input form={form} name={`${prefix}name`} required maxLength={80} defaultValue={p?.name ?? ""} className={small} />
      </Input>
      <Input title={t.phone} hint={t.phoneHint}>
        <input form={form} name={`${prefix}phone`} type="tel" inputMode="tel" dir="ltr" maxLength={20} defaultValue={p?.phone ?? ""} className={`${small} rtl:text-right`} />
      </Input>
    </>
  );

  const close = () => setPanel(null);

  return (
    <>
      {/* Owner */}
      <section className={card}>
        <h2 className="m-0 text-17 font-bold text-indigo">{t.owner}</h2>
        {flat.owner ? (
          <>
            <input form={MAIN} type="hidden" name="owner_contact" value={flat.owner.contactId} />
            {personInputs("owner_", flat.owner, MAIN)}
          </>
        ) : (
          <span className="text-14 text-muted">{t.noOwner}</span>
        )}
        {panel === "owner" ? (
          <Panel title={flat.owner ? t.changeOwner : t.newOwner}>
            {flat.owner && <span className="text-13 text-muted">{t.changeOwnerHint}</span>}
            {personInputs("", null, "change-owner")}
            <Input title={t.ownerFrom}>
              <input form="change-owner" type="date" name="from" required defaultValue={today} className={small} />
            </Input>
            <PanelButtons form="change-owner" text={t.save} cancel={t.cancel} onCancel={close} />
          </Panel>
        ) : (
          <Pill icon={<SwapIcon />} onClick={() => setPanel("owner")}>
            {flat.owner ? t.changeOwner : t.newOwner}
          </Pill>
        )}
        {flat.pastOwners.length > 0 && (
          <>
            <span className="pt-1 text-13 font-bold text-muted">{t.pastOwners}</span>
            {flat.pastOwners.map(past)}
          </>
        )}
      </section>

      {/* Tenants */}
      <section className={card}>
        <h2 className="m-0 text-17 font-bold text-tenant-ink">{t.tenants}</h2>
        {flat.tenants.length === 0 && <span className="text-14 text-muted">{t.noTenants}</span>}
        {flat.tenants.map((p) => (
          <div key={p.id} className="flex flex-col gap-2.5 rounded-[14px] bg-tenant-soft p-3">
            <input form={MAIN} type="hidden" name="tenancy" value={p.id} />
            <input form={MAIN} type="hidden" name={`t_${p.id}_contact`} value={p.contactId} />
            {personInputs(`t_${p.id}_`, p, MAIN)}
            <Input title={t.tenantFrom}>
              <input form={MAIN} type="date" name={`t_${p.id}_start`} defaultValue={p.start ?? ""} max={today} className={small} />
            </Input>
            {panel === `end-${p.id}` ? (
              <div className="flex flex-col gap-2.5 rounded-xl bg-white/70 p-2.5">
                <input form={`end-${p.id}`} type="hidden" name="tenancy" value={p.id} />
                <Input title={t.movedOut}>
                  <input form={`end-${p.id}`} type="date" name="end" required defaultValue={today} className={small} />
                </Input>
                <PanelButtons form={`end-${p.id}`} text={t.endTenancy} cancel={t.cancel} onCancel={close} />
              </div>
            ) : (
              <Pill icon={<ExitIcon />} tone="tenant" onClick={() => setPanel(`end-${p.id}`)}>
                {t.endTenancy}
              </Pill>
            )}
          </div>
        ))}
        {panel === "tenant" ? (
          <Panel title={t.newTenant}>
            {personInputs("", null, "add-tenant")}
            <Input title={t.tenantFrom}>
              <input form="add-tenant" type="date" name="from" required defaultValue={today} className={small} />
            </Input>
            {current?.status !== "rented" && (
              <label className="flex items-center gap-2.5 text-14 font-semibold">
                <input form="add-tenant" type="checkbox" name="markRented" defaultChecked className="h-5 w-5 shrink-0 accent-indigo" />
                <span className="truncate">{t.markRented}</span>
              </label>
            )}
            <PanelButtons form="add-tenant" text={t.addAction} cancel={t.cancel} onCancel={close} />
          </Panel>
        ) : (
          <Pill icon={<PlusIcon size={14} />} onClick={() => setPanel("tenant")}>
            {t.addTenant}
          </Pill>
        )}
        {flat.pastTenants.length > 0 && (
          <>
            <span className="pt-1 text-13 font-bold text-muted">{t.pastTenants}</span>
            {flat.pastTenants.map(past)}
          </>
        )}
      </section>

      {/* Status */}
      <section className={card}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 truncate text-17 font-bold text-indigo">{t.flatStatus}</h2>
          {current && <span className="shrink-0 rounded-full bg-lilac px-3 py-1 text-13 font-bold text-indigo">{t.statusName[current.status]}</span>}
        </div>
        <span className="text-13 text-muted">{t.statusHint}</span>
        {flat.statuses.map((s) => {
          const canDelete = flat.statuses.length > 1;
          const del = canDelete && (
            <button
              type="submit"
              form={MAIN}
              formAction={deleteFlatStatus.bind(null, s.id)}
              formNoValidate
              aria-label={t.deleteStatusRow}
              title={t.deleteStatusRow}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-soft text-red-ink"
            >
              <TrashIcon size={18} />
            </button>
          );
          if (editing.has(s.id)) {
            return (
              <div key={s.id} className="flex items-end gap-2 rounded-[14px] bg-past-soft p-2.5">
                <input form={MAIN} type="hidden" name="statusRow" value={s.id} />
                <div className="min-w-0 grow basis-0">
                  <Input title={t.flatStatus}>
                    <select form={MAIN} name={`s_${s.id}_status`} defaultValue={s.status} className={small}>
                      {(["owner", "rented", "empty"] as const).map((x) => (
                        <option key={x} value={x}>
                          {t.statusName[x]}
                        </option>
                      ))}
                    </select>
                  </Input>
                </div>
                <div className="min-w-0 grow basis-0">
                  <Input title={t.statusFrom}>
                    <input form={MAIN} type="month" name={`s_${s.id}_from`} required defaultValue={s.from.slice(0, 7)} className={small} />
                  </Input>
                </div>
                {del}
              </div>
            );
          }
          return (
            <div key={s.id} className="flex items-center gap-2 rounded-xl bg-past-soft py-1.5 ps-3 pe-1.5">
              <span className="grow truncate text-15 font-bold">{t.statusName[s.status]}</span>
              <span className="shrink-0 text-13 text-muted">{t.since(month(s.from))}</span>
              <button
                type="button"
                onClick={() => {
                  setEditing(new Set(editing).add(s.id));
                  setDirty(true);
                }}
                aria-label={t.editStatusRow}
                title={t.editStatusRow}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-indigo"
              >
                <PencilIcon size={17} />
              </button>
              {del}
            </div>
          );
        })}
        {panel === "status" ? (
          <Panel title={t.addStatusChange}>
            <div className="flex gap-2">
              <div className="min-w-0 grow basis-0">
                <Input title={t.flatStatus}>
                  <select form="add-status" name="status" defaultValue={current?.status ?? "owner"} className={small}>
                    {(["owner", "rented", "empty"] as const).map((x) => (
                      <option key={x} value={x}>
                        {t.statusName[x]}
                      </option>
                    ))}
                  </select>
                </Input>
              </div>
              <div className="min-w-0 grow basis-0">
                <Input title={t.statusFrom}>
                  <input form="add-status" type="month" name="from" required defaultValue={today.slice(0, 7)} className={small} />
                </Input>
              </div>
            </div>
            <PanelButtons form="add-status" text={t.addAction} cancel={t.cancel} onCancel={close} />
          </Panel>
        ) : (
          <Pill icon={<PlusIcon size={14} />} onClick={() => setPanel("status")}>
            {t.addStatusChange}
          </Pill>
        )}
      </section>

      {/* The forms themselves. Inputs above join them with the `form` attribute. */}
      <form id="change-owner" action={changeOwner} className="hidden">
        <input type="hidden" name="flat" value={n} />
      </form>
      <form id="add-tenant" action={addTenant} className="hidden">
        <input type="hidden" name="flat" value={n} />
      </form>
      <form id="add-status" action={setFlatStatus} className="hidden">
        <input type="hidden" name="flat" value={n} />
      </form>
      {flat.tenants.map((p) => (
        <form key={p.id} id={`end-${p.id}`} action={endTenancy} className="hidden">
          <input type="hidden" name="flat" value={n} />
        </form>
      ))}
      <form id={MAIN} action={saveFlat} className="contents">
        <input type="hidden" name="flat" value={n} />
        <SaveBar dirty={dirty} t={t} />
      </form>
    </>
  );
}

function SwapIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
    </svg>
  );
}

function ExitIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10" />
    </svg>
  );
}
