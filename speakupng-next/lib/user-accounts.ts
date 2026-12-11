import { randomUUID } from "crypto";
import { execute, queryFirst } from "@/lib/db";
import { USER_ACCOUNTS_TABLE_DDL } from "./dosr/schema";

/**
 * Evote user accounts — the minimal account system the DOSR
 * claim model needs. An account is a phone number (the DOSR
 * identity) plus a password. There is no OTP: the app has no
 * phone-verification system, so the number is captured on the
 * account/claim form and the account + phone together are the
 * identity a claim credits.
 *
 * Backed by lib/db (Neon Postgres); the table DDL runs lazily
 * once per process (idempotent), matching lib/dosr/claims-store.
 */

let ensured: Promise<void> | null = null;

function ensureTable(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      for (const stmt of USER_ACCOUNTS_TABLE_DDL.split(";")) {
        const sql = stmt.trim();
        if (sql) await execute(sql);
      }
    })().catch((err) => {
      ensured = null;
      throw err;
    });
  }
  return ensured;
}

export interface UserAccount {
  id: string;
  phone: string;
  name: string | null;
  /** Bumped on every password change; older sessions stop matching. */
  sessionVersion: number;
  phoneVerifiedAt: string | null;
  createdAt: string;
}

interface AccountRow {
  id: string;
  phone: string;
  name: string | null;
  password_hash: string;
  session_version: number | string | null;
  phone_verified_at: string | null;
  created_at: string;
}

const ACCOUNT_COLUMNS = `id, phone, name, password_hash, session_version, phone_verified_at, created_at`;

function toAccount(row: AccountRow): UserAccount {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    sessionVersion: Number(row.session_version ?? 0),
    phoneVerifiedAt: row.phone_verified_at ?? null,
    createdAt: row.created_at,
  };
}

/** Phone normalization lives in lib/user-auth.ts (no DB dependency). */
export { normalizePhone } from "./user-auth";

export async function findAccountByPhone(
  phone: string,
): Promise<(UserAccount & { passwordHash: string }) | null> {
  await ensureTable();
  const row = await queryFirst<AccountRow>(
    `SELECT ${ACCOUNT_COLUMNS} FROM user_accounts WHERE phone = ?`,
    [phone],
  );
  return row ? { ...toAccount(row), passwordHash: row.password_hash } : null;
}

export async function findAccountById(id: string): Promise<UserAccount | null> {
  await ensureTable();
  const row = await queryFirst<AccountRow>(
    `SELECT ${ACCOUNT_COLUMNS} FROM user_accounts WHERE id = ?`,
    [id],
  );
  return row ? toAccount(row) : null;
}

export async function findAccountWithHashById(
  id: string,
): Promise<(UserAccount & { passwordHash: string }) | null> {
  await ensureTable();
  const row = await queryFirst<AccountRow>(
    `SELECT ${ACCOUNT_COLUMNS} FROM user_accounts WHERE id = ?`,
    [id],
  );
  return row ? { ...toAccount(row), passwordHash: row.password_hash } : null;
}

export async function createAccount(input: {
  phone: string;
  name?: string | null;
  passwordHash: string;
}): Promise<UserAccount> {
  await ensureTable();
  const id = randomUUID();
  await execute(
    `INSERT INTO user_accounts (id, phone, name, password_hash) VALUES (?, ?, ?, ?)`,
    [id, input.phone, input.name?.trim() || null, input.passwordHash],
  );
  const account = await findAccountById(id);
  if (!account) throw new Error("Account creation failed.");
  return account;
}

export async function updateAccountPhone(id: string, phone: string): Promise<UserAccount> {
  await ensureTable();
  await execute(`UPDATE user_accounts SET phone = ?, phone_verified_at = NULL WHERE id = ?`, [phone, id]);
  const account = await findAccountById(id);
  if (!account) throw new Error("Account not found.");
  return account;
}

export async function updateAccountName(id: string, name: string | null): Promise<UserAccount> {
  await ensureTable();
  await execute(`UPDATE user_accounts SET name = ? WHERE id = ?`, [name, id]);
  const account = await findAccountById(id);
  if (!account) throw new Error("Account not found.");
  return account;
}

/**
 * Set a new password hash AND bump the session version in the
 * same write: every session token issued before this change
 * stops matching the account (see sessionMatchesAccountVersion),
 * which is how a password change signs out other devices even
 * though user sessions are stateless HMAC tokens.
 */
export async function updateAccountPassword(id: string, passwordHash: string): Promise<UserAccount> {
  await ensureTable();
  await execute(
    `UPDATE user_accounts SET password_hash = ?, session_version = session_version + 1 WHERE id = ?`,
    [passwordHash, id],
  );
  const account = await findAccountById(id);
  if (!account) throw new Error("Account not found.");
  return account;
}

/**
 * The version-checked signed-in account for a route handler:
 * the session cookie must be valid AND issued at the account's
 * current session version (a password change elsewhere
 * invalidates it). Returns null when signed out either way.
 * Sensitive routes use this instead of trusting the raw session.
 */
export async function getAuthenticatedAccount(): Promise<UserAccount | null> {
  const { getUserSession, sessionMatchesAccountVersion } = await import("./user-auth");
  const session = await getUserSession();
  if (!session) return null;
  const account = await findAccountById(session.sub);
  if (!account) return null;
  return sessionMatchesAccountVersion(session, account) ? account : null;
}

/** Record that this account proved ownership of its current phone number. */
export async function markPhoneVerified(id: string): Promise<void> {
  await ensureTable();
  await execute(`UPDATE user_accounts SET phone_verified_at = now() WHERE id = ?`, [id]);
}
