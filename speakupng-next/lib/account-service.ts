import { hashPassword, verifyPassword } from "./user-auth";
import type { UserAccount } from "./user-accounts";

/**
 * Account-management rules for the Evote dashboard, written
 * against an injectable store so the rules are unit-testable
 * without a database. The production store is
 * `productionAccountStore` in lib/user-accounts-service.ts.
 *
 * THE PHONE RULE (DOSR identity): the DOSR partner API binds
 * (platform_user_id → phone) the first time an account earns —
 * on Evote, earning happens only by claiming, so "has claimed"
 * and "has earned" are the same fact. Once bound, the same
 * account id presenting a different phone is rejected by the
 * partner (409) and a claim would break. So:
 *   - an account that has NEVER claimed may change its phone
 *     freely (subject to the number not belonging to another
 *     account);
 *   - an account that HAS claimed cannot change its phone here
 *     at all. The dashboard shows the number as linked to their
 *     DOSR, in plain words.
 */

export interface AccountServiceStore {
  findById(id: string): Promise<(UserAccount & { passwordHash: string }) | null>;
  findByPhone(phone: string): Promise<UserAccount | null>;
  updateName(id: string, name: string | null): Promise<UserAccount>;
  updatePhone(id: string, phone: string): Promise<UserAccount>;
  /** Sets the new hash and bumps the session version (signs out other sessions). */
  updatePassword(id: string, passwordHash: string): Promise<UserAccount>;
  /** Prizes this account has claimed — the phone-rule fact. */
  countClaimed(accountId: string): Promise<number>;
}

export type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; error: string };

function stripHash(account: UserAccount & { passwordHash: string }): UserAccount {
  return {
    id: account.id,
    phone: account.phone,
    name: account.name,
    sessionVersion: account.sessionVersion,
    phoneVerifiedAt: account.phoneVerifiedAt,
    createdAt: account.createdAt,
  };
}

/** True once the account has claimed: its phone is bound to its DOSR identity. */
export async function accountPhoneLocked(
  store: AccountServiceStore,
  accountId: string,
): Promise<boolean> {
  return (await store.countClaimed(accountId)) > 0;
}

export async function changeAccountPhone(
  store: AccountServiceStore,
  input: { accountId: string; newPhone: string },
): Promise<ServiceResult<UserAccount>> {
  const account = await store.findById(input.accountId);
  if (!account) return { ok: false, status: 401, error: "account_required" };

  if (account.phone === input.newPhone) {
    // No change requested — nothing to do, locked or not.
    return { ok: true, value: stripHash(account) };
  }

  if (await accountPhoneLocked(store, input.accountId)) {
    return {
      ok: false,
      status: 403,
      error:
        "This phone number is linked to your DOSR and can't be changed here. Your DOSR is tied to this number.",
    };
  }

  const existing = await store.findByPhone(input.newPhone);
  if (existing && existing.id !== input.accountId) {
    return {
      ok: false,
      status: 409,
      error: "That phone number belongs to another account.",
    };
  }

  const updated = await store.updatePhone(input.accountId, input.newPhone);
  return { ok: true, value: updated };
}

export async function changeAccountName(
  store: AccountServiceStore,
  input: { accountId: string; name: string | null },
): Promise<ServiceResult<UserAccount>> {
  const account = await store.findById(input.accountId);
  if (!account) return { ok: false, status: 401, error: "account_required" };
  const trimmed = input.name?.trim() ?? "";
  if (trimmed.length > 80) {
    return { ok: false, status: 400, error: "Name is too long." };
  }
  const updated = await store.updateName(input.accountId, trimmed || null);
  return { ok: true, value: updated };
}

export async function changeAccountPassword(
  store: AccountServiceStore,
  input: { accountId: string; currentPassword: string; newPassword: string },
): Promise<ServiceResult<UserAccount>> {
  if (typeof input.newPassword !== "string" || input.newPassword.length < 6) {
    return {
      ok: false,
      status: 400,
      error: "New password must be at least 6 characters.",
    };
  }
  const account = await store.findById(input.accountId);
  if (!account) return { ok: false, status: 401, error: "account_required" };
  if (!(await verifyPassword(input.currentPassword, account.passwordHash))) {
    return {
      ok: false,
      status: 403,
      error: "Your current password is not correct.",
    };
  }
  const updated = await store.updatePassword(
    input.accountId,
    await hashPassword(input.newPassword),
  );
  return { ok: true, value: updated };
}
