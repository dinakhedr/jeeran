import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Access codes and phone numbers. No database here, so it can be unit-tested.

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/** No 0/O, 1/I/L: easy to read out and type. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

export function generateCode(): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** What people type: spaces, dashes and lower case are fine. Arabic-Indic digits too. */
export function normalizeCode(v: string): string {
  return toWestern(v).toUpperCase().replace(/[\s-]/g, "");
}

export async function hashCode(code: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(code, salt, 32);
  return ["s1", salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyCode(code: string, stored: string): Promise<boolean> {
  const [v, salt, hash] = stored.split("$");
  if (v !== "s1" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64");
  const got = await scrypt(code, Buffer.from(salt, "base64"), want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Egyptian mobile numbers in any common shape -> 01XXXXXXXXX. Other numbers: digits only. */
export function normalizePhone(v: string | null | undefined): string {
  let d = toWestern(v ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("20") && d.length === 12) d = `0${d.slice(2)}`;
  if (d.length === 10 && d.startsWith("1")) d = `0${d}`;
  return d;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");
export const newToken = () => randomBytes(32).toString("base64url");

function toWestern(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}
