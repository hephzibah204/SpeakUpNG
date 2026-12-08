import type { DosrClaimsStore, PendingClaim } from "../lib/dosr/claims";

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
}
