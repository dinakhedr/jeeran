import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getResident } from "./resident";
import { createClient, supabaseConfigured } from "./supabase/server";

export type Admin = { email: string; name: string; dev: boolean };

function allowedEmails(): string[] {
  return (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Local preview without Google: only outside production, and only when asked for. */
function devBypass(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.DEV_ADMIN_BYPASS === "1";
}

// Once per request: the layout and the page both ask, and React's cache shares the answer.
// getClaims checks the sign-in token's signature on the server (the signing keys are
// fetched once and kept), instead of asking Supabase Auth over the network each time.
export const getAdmin = cache(async (): Promise<Admin | null> => {
  if (devBypass()) return { email: "dev@localhost", name: "Dev", dev: true };
  if (!supabaseConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const email = typeof claims?.email === "string" ? claims.email.toLowerCase() : undefined;
  if (!email || !allowedEmails().includes(email)) return null;
  const meta = (claims?.user_metadata ?? {}) as Record<string, unknown>;
  return { email, name: String(meta.full_name ?? meta.name ?? email), dev: false };
});

/** Use at the top of every admin page and server function. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect((await getResident()) ? "/me" : "/sign-in");
  return admin;
}

export { allowedEmails };
