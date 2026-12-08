import { earnDosr } from "./client";
import {
  claimDosrAccruals,
  type ClaimResult,
  type DosrClaimsStore,
} from "./claims";
import { dosrClaimsStore } from "./claims-store";

/**
 * Claim service — the production wiring of the claim flow:
 * accrued events on this device are credited to the claiming
 * account through the DOSR partner API (lib/dosr/client.ts),
 * one earn per event, marked claimed only after each succeeds.
 */
export async function claimAccrualsForAccount(
  input: { deviceHash: string; accountId: string; phone: string },
  store: DosrClaimsStore = dosrClaimsStore,
): Promise<ClaimResult> {
  return claimDosrAccruals(
    store,
    (earnInput) => earnDosr(earnInput),
    input,
  );
}
