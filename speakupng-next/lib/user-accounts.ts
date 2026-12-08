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
  createdAt: string;
}

interface AccountRow {
  id: string;
  phone: string;
  name: string | null;
  password_hash: string;
  created_at: string;
}

function toAccount(row: AccountRow): UserAccount {
  return { id: row.id, phone: row.phone, name: row.name, createdAt: row.created_at };
}

/** Phone normalization lives in lib/user-auth.ts (no DB dependency). */
export { normalizePhone } from "./user-auth";

export async function findAccountByPhone(
  phone: string,
): Promise<(UserAccount & { passwordHash: string }) | null> {
  await ensureTable();
  const row = await queryFirst<AccountRow>(
    `SELECT id, phone, name, password_hash, created_at FROM user_accounts WHERE phone = ?`,
    [phone],
  );
  return row ? { ...toAccount(row), passwordHash: row.password_hash } : null;
}

export async function findAccountById(id: string): Promise<UserAccount | null> {
  await ensureTable();
  const row = await queryFirst<AccountRow>(
    `SELECT id, phone, name, password_hash, created_at FROM user_accounts WHERE id = ?`,
    [id],
  );
  return row ? toAccount(row) : null;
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
  await execute(`UPDATE user_accounts SET phone = ? WHERE id = ?`, [phone, id]);
  const account = await findAccountById(id);
  if (!account) throw new Error("Account not found.");
  return account;
}
