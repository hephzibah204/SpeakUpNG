/**
 * Evote USER accounts auth — built for the DOSR claim model
 * (2026-12-08). Before this, Evote had no user accounts at all:
 * the only auth in the app is the env-credential admin login
 * (lib/auth.ts). User accounts are phone-number identities with
 * a password, because the phone number is the DOSR identity a
 * claim credits.
 *
 * Passwords: Node scrypt with a per-password random salt.
 * Sessions: an HMAC-SHA256 signed httpOnly cookie, the same
 * shape as the admin session in lib/auth.ts but a separate
 * cookie and secret, so the two systems never mix.
 */
import {
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export const USER_COOKIE = "evote_user";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const SCRYPT_KEYLEN = 64;

function getSecret(): string {
  return (
    process.env.USER_SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    "dev-insecure-user-secret-change-me"
  );
}

/**
 * Normalize a phone number for use as the DOSR identity: digits
 * with an optional leading +, spaces/dashes/brackets stripped.
 * Returns null when the input cannot be a phone number.
 */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s()-]+/g, "");
  return /^\+?\d{7,15}$/.test(cleaned) ? cleaned : null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [scheme, saltB64, hashB64] = stored.split("$");
    if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
    const expected = Buffer.from(hashB64, "base64");
    const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function b64urlEncode(text: string): string {
  return Buffer.from(text, "utf8").toString("base64url");
}

function sign(body: string): string {
  return createHmac("sha256", getSecret()).update(body).digest("base64url");
}

export interface UserSession {
  sub: string; // account id
  phone: string;
  exp: number; // unix seconds
  /**
   * Session version — the account's session_version at issue
   * time. Sessions are stateless HMAC tokens, so this counter is
   * how a password change invalidates every OTHER session: the
   * account's version is bumped, and version-checked routes
   * (getAuthenticatedAccount) reject tokens issued before it.
   * Tokens minted before versions existed carry no `v` and read
   * as 0, matching accounts that have never changed a password.
   */
  v?: number;
}

export function createUserSessionToken(account: {
  id: string;
  phone: string;
  sessionVersion?: number;
}): string {
  const payload: UserSession = {
    sub: account.id,
    phone: account.phone,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    v: account.sessionVersion ?? 0,
  };
  const body = b64urlEncode(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

/**
 * True when the session was issued at the account's current
 * session version — i.e. it has not been invalidated by a
 * password change since it was minted. Pure: callers load the
 * account and compare.
 */
export function sessionMatchesAccountVersion(
  session: UserSession,
  account: { sessionVersion: number },
): boolean {
  return (session.v ?? 0) === account.sessionVersion;
}

export function verifyUserSessionToken(
  token: string | undefined | null,
): UserSession | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const expected = Buffer.from(sign(body), "utf8");
    const actual = Buffer.from(sig, "utf8");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return null;
    }
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as UserSession;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/** The signed-in user session from the request cookies (route handlers only). */
export async function getUserSession(): Promise<UserSession | null> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  return verifyUserSessionToken(store.get(USER_COOKIE)?.value);
}

export const userSessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_TTL_SECONDS,
};
