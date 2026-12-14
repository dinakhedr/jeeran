import { NextResponse, type NextRequest } from "next/server";
import { allowedEmails } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Google sends the user back here after sign-in. Only the super admin's
// Google account (SUPER_ADMIN_EMAILS) may stay signed in.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));
  if (!code) return to("/sign-in?error=failed");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return to("/sign-in?error=failed");

  const email = data.user.email?.toLowerCase() ?? "";
  if (!allowedEmails().includes(email)) {
    await supabase.auth.signOut();
    return to("/sign-in?error=not-allowed");
  }
  return to("/");
}
