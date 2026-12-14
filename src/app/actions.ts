"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE } from "@/lib/i18n";
import { BUILDING_COOKIE } from "@/lib/building";
import { requireAdmin } from "@/lib/auth";
import { createClient, supabaseConfigured } from "@/lib/supabase/server";

const YEAR = 60 * 60 * 24 * 365;

export async function setLocale(formData: FormData) {
  const locale = formData.get("locale") === "en" ? "en" : "ar";
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: YEAR, sameSite: "lax" });
}

export async function chooseBuilding(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("building") ?? "");
  (await cookies()).set(BUILDING_COOKIE, id, { path: "/", maxAge: YEAR, sameSite: "lax", httpOnly: true });
  redirect("/");
}

export async function signInWithGoogle() {
  if (!supabaseConfigured()) redirect("/sign-in?error=setup");
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback`, queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) redirect("/sign-in?error=failed");
  redirect(data.url);
}

export async function signOut() {
  if (supabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/sign-in");
}
