import type { DosrClaimsStore, PendingClaim } from "../lib/dosr/claims";
import type { AccountServiceStore } from "../lib/account-service";
import type { UserAccount } from "../lib/user-accounts";

/** In-memory DosrClaimsStore with the production store's uniqueness semantics. */
export class FakeClaimsStore implements DosrClaimsStore {
  claims: PendingClaim[] = [];
  private seq = 0;

  async insertClaim(input: {
    deviceHash: string;
    eventType: PendingClaim["eventType"];
    refId: string;
    amountDosr: number;
  }) {
    const dupe = this.claims.some(
      (c) =>
        c.deviceHash === input.deviceHash &&
        c.eventType === input.eventType &&
        c.refId === input.refId,
    );
    if (dupe) return "duplicate" as const;
    this.claims.push({
      id: `claim-${++this.seq}`,
      deviceHash: input.deviceHash,
      eventType: input.eventType,
      refId: input.refId,
      amountDosr: input.amountDosr,
      status: "unclaimed",
      claimedBy: null,
      claimedAt: null,
    });
    return "inserted" as const;
  }

  async countByDeviceAndType(
    deviceHash: string,
    eventType: PendingClaim["eventType"],
  ) {
    return this.claims.filter(
      (c) => c.deviceHash === deviceHash && c.eventType === eventType,
    ).length;
  }

  async listUnclaimed(deviceHash: string) {
    return this.claims.filter(
      (c) => c.deviceHash === deviceHash && c.status === "unclaimed",
    );
  }

  async markClaimed(id: string, accountId: string) {
    const claim = this.claims.find((c) => c.id === id);
    if (claim && claim.status === "unclaimed") {
      claim.status = "claimed";
      claim.claimedBy = accountId;
      claim.claimedAt = new Date().toISOString();
    }
  }

  async listClaimedByAccount(accountId: string) {
    return this.claims.filter(
      (c) => c.claimedBy === accountId && c.status === "claimed",
    );
  }

  async countClaimedByAccount(accountId: string) {
    return (await this.listClaimedByAccount(accountId)).length;
  }
}

/**
 * In-memory AccountServiceStore: accounts keyed by id, with the
 * production semantics that matter to the rules — updatePassword
 * stores the new hash and bumps the session version.
 */
export class FakeAccountStore implements AccountServiceStore {
  accounts = new Map<string, UserAccount & { passwordHash: string }>();
  claimedCounts = new Map<string, number>();

  add(account: UserAccount & { passwordHash: string }) {
    this.accounts.set(account.id, { ...account });
    return this;
  }

  setClaimedCount(accountId: string, n: number) {
    this.claimedCounts.set(accountId, n);
    return this;
  }

  async findById(id: string) {
    const a = this.accounts.get(id);
    return a ? { ...a } : null;
  }

  async findByPhone(phone: string) {
    for (const a of this.accounts.values()) {
      if (a.phone === phone) {
        const { passwordHash: _ph, ...rest } = a;
        return rest;
      }
    }
    return null;
  }

  async updateName(id: string, name: string | null) {
    const a = this.accounts.get(id);
    if (!a) throw new Error("Account not found.");
    a.name = name;
    const { passwordHash: _ph, ...rest } = a;
    return rest;
  }

  async updatePhone(id: string, phone: string) {
    const a = this.accounts.get(id);
    if (!a) throw new Error("Account not found.");
    a.phone = phone;
    const { passwordHash: _ph, ...rest } = a;
    return rest;
  }

  async updatePassword(id: string, passwordHash: string) {
    const a = this.accounts.get(id);
    if (!a) throw new Error("Account not found.");
    a.passwordHash = passwordHash;
    a.sessionVersion += 1;
    const { passwordHash: _ph, ...rest } = a;
    return rest;
  }

  async countClaimed(accountId: string) {
    return this.claimedCounts.get(accountId) ?? 0;
  }
}
