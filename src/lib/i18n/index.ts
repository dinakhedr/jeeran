import "server-only";
import { cookies } from "next/headers";
import { ar, en, type Messages } from "./messages";

export type Locale = "ar" | "en";
export const LOCALE_COOKIE = "jeeran-lang";

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return v === "en" ? "en" : "ar"; // Arabic is the building's default language
}

export async function getI18n(): Promise<{ locale: Locale; t: Messages; dir: "rtl" | "ltr" }> {
  const locale = await getLocale();
  return { locale, t: locale === "ar" ? ar : en, dir: locale === "ar" ? "rtl" : "ltr" };
}
