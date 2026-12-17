import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { newToken, normalizeCode, normalizePhone, sha256, verifyCode } from "./codes";
import { sql } from "./db";

// Owners and tenants sign in with their mobile number and the code Dina made
// for them. Everything a resident sees is looked up from the session on the
// server: their flat, their role, and (for tenants) their tenancy dates.

export const RESIDENT_COOKIE = "jeeran-resident";
const SESSION_DAYS = 90;
const WINDOW_MIN = 15;
const MAX_PER_PHONE = 5;
const MAX_PER_IP = 20;

export type Resident = {
  sessionId: string;
  codeId: string;
  role: "owner" | "tenant";
  contactId: string;
  name: string;
  flatId: string;
  flatNumber: number;
  buildingId: string;
  /** Tenants only: first day of their tenancy, YYYY-MM-DD. */
  since: string | null;
};

const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : d ? String(d) : null);

/** The signed-in resident, or null. Looked up once per request. The code must still be active and the person still owner or tenant. */
export const getResident = cache(async (): Promise<Resident | null> => {
  const token = (await cookies()).get(RESIDENT_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const [r] = await sql`
    select s.id as session_id, a.id as code_id, a.role, a.contact_id, c.name, f.id as flat_id, f.number, f.building_id,
           (select t.start_date from jeeran.tenancies t
              where t.flat_id = a.flat_id and t.contact_id = a.contact_id and (t.end_date is null or t.end_date >= current_date)
              order by t.start_date desc nulls last limit 1) as tenancy_start,
           exists (select 1 from jeeran.tenancies t
              where t.flat_id = a.flat_id and t.contact_id = a.contact_id and (t.end_date is null or t.end_date >= current_date)) as is_tenant,
           exists (select 1 from jeeran.ownerships o
              where o.flat_id = a.flat_id and o.contact_id = a.contact_id and o.end_date is null) as is_owner
    from jeeran.resident_sessions s
    join jeeran.access_codes a on a.id = s.access_code_id and a.revoked_at is null
    join jeeran.contacts c on c.id = a.contact_id
    join jeeran.flats f on f.id = a.flat_id
    where s.token_hash = ${sha256(token)} and s.expires_at > now()`;
  if (!r) return null;
  if (r.role === "owner" ? !r.is_owner : !r.is_tenant) return null;
  return {
    sessionId: r.session_id,
    codeId: r.code_id,
    role: r.role,
    contactId: r.contact_id,
    name: r.name,
    flatId: r.flat_id,
    flatNumber: Number(r.number),
    buildingId: r.building_id,
    since: r.role === "tenant" ? iso(r.tenancy_start) : null,
  };
});

export async function requireResident(): Promise<Resident> {
  const r = await getResident();
  if (!r) redirect("/sign-in");
  return r;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

export type SignInResult = "ok" | "missing" | "wrong" | "tooMany";

/** Check mobile + code, and start a session. Slow to guess: few tries per number and per network. */
export async function signInResident(phoneInput: string, codeInput: string): Promise<SignInResult> {
  const phone = normalizePhone(phoneInput);
  const code = normalizeCode(codeInput);
  if (phone.length < 7 || code.length < 4 || code.length > 12) return "missing";

  const phoneKey = `p:${sha256(phone)}`;
  const ipKey = `ip:${sha256(await clientIp())}`;
  const [counts] = await sql`
    select count(*) filter (where key = ${phoneKey})::int as by_phone, count(*) filter (where key = ${ipKey})::int as by_ip
    from jeeran.sign_in_attempts where key in (${phoneKey}, ${ipKey}) and at > now() - make_interval(mins => ${WINDOW_MIN})`;
  if (counts.by_phone >= MAX_PER_PHONE || counts.by_ip >= MAX_PER_IP) return "tooMany";

  // Few codes per building, so the phone match is done here after a narrow query.
  const candidates = await sql`
    select a.id, a.code_hash, c.phone from jeeran.access_codes a join jeeran.contacts c on c.id = a.contact_id
    where a.revoked_at is null and c.phone is not null`;
  let match: string | null = null;
  for (const c of candidates) {
    if (normalizePhone(c.phone) !== phone) continue;
    if (await verifyCode(code, c.code_hash)) {
      match = c.id;
      break;
    }
  }
  if (!match) {
    await sql`insert into jeeran.sign_in_attempts (key) values (${phoneKey}), (${ipKey})`;
    await sql`delete from jeeran.sign_in_attempts where at < now() - interval '1 day'`;
    return "wrong";
  }

  const token = newToken();
  await sql`delete from jeeran.sign_in_attempts where key = ${phoneKey}`;
  await sql`delete from jeeran.resident_sessions where expires_at < now()`;
  await sql`
    insert into jeeran.resident_sessions (token_hash, access_code_id, expires_at)
    values (${sha256(token)}, ${match}, now() + make_interval(days => ${SESSION_DAYS}))`;
  await sql`update jeeran.access_codes set last_used_at = now() where id = ${match}`;
  (await cookies()).set(RESIDENT_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return "ok";
}

export async function signOutResident() {
  const jar = await cookies();
  const token = jar.get(RESIDENT_COOKIE)?.value;
  if (token) await sql`delete from jeeran.resident_sessions where token_hash = ${sha256(token)}`;
  jar.delete(RESIDENT_COOKIE);
}
