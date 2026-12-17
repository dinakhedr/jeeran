"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createAccessCode, stopAccessCode } from "@/lib/actions/codes";
import { whatsappHref } from "@/lib/format";
import { ar, en } from "@/lib/i18n/messages";

type Props = {
  locale: "ar" | "en";
  flat: number;
  contactId: string;
  role: "owner" | "tenant";
  name: string;
  hasPhone: boolean;
  codeSince: string | null;
  lastUsed: string | null;
  active: boolean;
  signInUrl: string;
};

const day = (iso: string, months: string[]) => {
  const d = new Date(iso);
  return `${d.getDate()} ${months[d.getMonth()]}`;
};

/** One person: their code status, and a button to make a new code that is shown once to share. */
export function CodeRow(p: Props) {
  const t = p.locale === "ar" ? ar : en;
  const [state, action, pending] = useActionState(createAccessCode, undefined);
  const [copied, setCopied] = useState(false);
  const roleCls = p.role === "owner" ? "bg-green-badge text-green-ink" : "bg-tenant-soft text-tenant-ink";
  const status = p.codeSince
    ? [t.codeMade(day(p.codeSince, t.monthsShort)), p.lastUsed ? t.usedOn(day(p.lastUsed, t.monthsShort)) : null].filter(Boolean).join(" · ")
    : t.noCodeYet;

  const hidden = (
    <>
      <input type="hidden" name="flat" value={p.flat} />
      <input type="hidden" name="contact" value={p.contactId} />
      <input type="hidden" name="role" value={p.role} />
    </>
  );

  return (
    <div className="flex flex-col gap-2 border-t border-line py-2.5">
      <div className="flex items-center gap-2.5">
        <span className={`shrink-0 rounded-full px-2.5 py-[3px] text-12 font-bold ${roleCls}`}>{p.role === "owner" ? t.owner : t.tenant}</span>
        <span className="flex min-w-0 grow flex-col">
          <span className={`truncate text-15 font-semibold ${p.active ? "" : "text-muted"}`}>{p.name}</span>
          <span className="truncate text-12 text-muted">{!p.active ? (p.codeSince ? status : t.noCodeInactive) : p.hasPhone ? status : t.addPhoneFirst}</span>
        </span>
        {!p.active ? (
          <span className="shrink-0 rounded-full bg-[#E4E4EC] px-2.5 py-[3px] text-12 font-bold text-muted">{t.inactive}</span>
        ) : p.hasPhone ? (
          <form action={action} className="shrink-0">
            {hidden}
            <button type="submit" disabled={pending} className="h-9 rounded-xl bg-lilac px-3 text-13 font-bold text-indigo disabled:opacity-60">
              {pending ? t.saving : p.codeSince ? t.newCode : t.makeCode}
            </button>
          </form>
        ) : (
          <Link href={`/flats/${p.flat}/edit`} className="h-9 shrink-0 rounded-xl bg-lilac px-3 py-2 text-13 font-bold text-indigo no-underline">
            {t.edit}
          </Link>
        )}
      </div>

      {state?.code && state.phone && (
        <div className="flex flex-col gap-2 rounded-[14px] bg-indigo p-3 text-white">
          <span dir="ltr" className="text-center text-24 font-bold tracking-[0.25em] text-amber">
            {state.code}
          </span>
          <span className="text-center text-12 text-lilac-2">{t.codeOnce}</span>
          <div className="flex gap-2">
            <a
              href={`${whatsappHref(state.phone)}?text=${encodeURIComponent(t.shareText(p.name, p.signInUrl, state.phone, state.code))}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 grow basis-0 items-center justify-center rounded-xl bg-[#25D366] text-14 font-bold text-white no-underline"
            >
              {t.shareWhatsApp}
            </a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(t.shareText(p.name, p.signInUrl, state.phone!, state.code!));
                setCopied(true);
              }}
              className="h-10 shrink-0 rounded-xl bg-white/15 px-4 text-14 font-bold text-white"
            >
              {copied ? t.copied : t.copy}
            </button>
          </div>
        </div>
      )}
      {state?.error && <span className="text-13 font-semibold text-red-ink">{state.error === "noPhone" ? t.addPhoneFirst : t.errors.invalid}</span>}

      {p.codeSince && !state?.code && (
        <form action={stopAccessCode} className="flex justify-end">
          {hidden}
          <button type="submit" className="text-12 font-semibold text-red-ink">
            {t.stopCode}
          </button>
        </form>
      )}
    </div>
  );
}
