import { redirect } from "next/navigation";
import { signInWithGoogle } from "@/app/actions";
import { GoogleG, LogoMark } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { getAdmin } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await getAdmin()) redirect("/");
  const { locale, t } = await getI18n();
  const { error } = await searchParams;
  const errorText = error === "not-allowed" ? t.notAllowed : error ? t.signInFailed : null;
  const input =
    "box-border h-[52px] w-full rounded-[14px] border-[1.5px] border-lilac-2 bg-white px-4 text-17 text-ink text-left disabled:bg-[#F7F7FB]";

  return (
    <main className="flex min-h-dvh flex-col px-6 pt-5 pb-7">
      <div className="flex justify-end">
        <LangSwitch locale={locale} t={t} long />
      </div>
      <div className="flex flex-col items-center gap-2.5 pt-2 pb-5">
        <div className="flex h-20 w-20 items-center justify-center rounded-[22px] bg-indigo">
          <LogoMark size={56} />
        </div>
        <span className={`text-32 font-extrabold text-indigo ${locale === "ar" ? "font-logo-ar" : "font-logo-en"}`}>
          {t.appName}
        </span>
        <span className="text-center text-15 text-muted">{t.tagline}</span>
      </div>

      <div className="flex flex-col gap-3.5 rounded-3xl bg-white px-5 py-[22px] shadow-[0_4px_20px_rgba(43,45,110,0.08)]">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-24 font-bold text-indigo">{t.welcome}</h1>
          <p className="m-0 text-14 text-muted">{t.signInIntro}</p>
        </div>
        {/* Resident sign-in with access codes arrives in milestone 3. */}
        <fieldset disabled className="m-0 flex flex-col gap-3.5 border-0 p-0">
          <div className="flex flex-col gap-2">
            <label htmlFor="m" className="text-14 font-semibold">{t.mobileNumber}</label>
            <input id="m" type="tel" dir="ltr" placeholder="01X XXXX XXXX" className={input} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="c" className="text-14 font-semibold">{t.accessCode}</label>
            <input id="c" type="text" dir="ltr" placeholder={t.accessCodeExample} className={`${input} tracking-[0.2em]`} />
          </div>
          <button type="button" className="h-[54px] rounded-[14px] bg-indigo text-17 font-bold text-white opacity-50">
            {t.signIn}
          </button>
        </fieldset>
        <span className="text-center text-13 text-muted">{t.residentSignInSoon}</span>
      </div>

      <div className="grow" />
      <div className="flex flex-col items-center gap-2.5 pt-6">
        {errorText && <span className="text-14 font-semibold text-red-ink">{errorText}</span>}
        <span className="text-13 text-muted">{t.buildingAdmin}</span>
        <form action={signInWithGoogle} className="w-full">
          <button
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-lilac-2 bg-white text-15 font-semibold text-ink"
          >
            <GoogleG />
            {t.signInWithGoogle}
          </button>
        </form>
      </div>
    </main>
  );
}
