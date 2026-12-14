"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { residentSignIn } from "@/lib/actions/resident";
import { ar, en } from "@/lib/i18n/messages";

const input = "box-border h-[52px] w-full rounded-[14px] border-[1.5px] border-lilac-2 bg-white px-4 text-17 text-ink text-left outline-none focus:border-indigo";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="h-[54px] rounded-[14px] bg-indigo text-17 font-bold text-white disabled:opacity-60">
      {label}
    </button>
  );
}

export function ResidentForm({ locale }: { locale: "ar" | "en" }) {
  const t = locale === "ar" ? ar : en;
  const [state, action] = useActionState(residentSignIn, undefined);
  return (
    <form action={action} className="m-0 flex flex-col gap-3.5">
      <div className="flex flex-col gap-2">
        <label htmlFor="m" className="text-14 font-semibold">
          {t.mobileNumber}
        </label>
        <input id="m" name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required maxLength={20} placeholder="01X XXXX XXXX" className={input} />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="c" className="text-14 font-semibold">
          {t.accessCode}
        </label>
        <input
          id="c"
          name="code"
          type="text"
          dir="ltr"
          required
          maxLength={12}
          autoCapitalize="characters"
          autoComplete="one-time-code"
          spellCheck={false}
          placeholder={t.accessCodeExample}
          className={`${input} uppercase tracking-[0.2em]`}
        />
      </div>
      {state?.error && (
        <p role="alert" className="m-0 rounded-xl bg-red-soft px-3.5 py-2.5 text-14 font-semibold text-red-ink">
          {t.signInErrors[state.error]}
        </p>
      )}
      <Submit label={t.signIn} />
    </form>
  );
}
