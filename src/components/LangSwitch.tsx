import { setLocale } from "@/app/actions";
import type { Locale } from "@/lib/i18n";
import type { Messages } from "@/lib/i18n/messages";

/** The EN / ع pill shown on every screen. */
export function LangSwitch({ locale, t, long = false }: { locale: Locale; t: Messages; long?: boolean }) {
  return (
    <form action={setLocale}>
      <input type="hidden" name="locale" value={locale === "ar" ? "en" : "ar"} />
      {long ? (
        <button type="submit" className="px-1.5 py-2.5 text-15 font-semibold text-indigo">
          {t.otherLanguageLong}
        </button>
      ) : (
        <button
          type="submit"
          aria-label={t.switchLanguage}
          className="flex h-10 min-w-11 items-center justify-center rounded-xl bg-white px-2.5 text-15 font-bold text-indigo"
        >
          {t.otherLanguageShort}
        </button>
      )}
    </form>
  );
}
