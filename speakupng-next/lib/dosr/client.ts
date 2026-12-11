/**
 * DOSR partner client — Evote's side of the Dossier.NG partner API.
 *
 * Server-side only: this module reads DOSR_PLATFORM_KEY from the
 * environment and must never be imported from client code.
 *
 * CLAIM MODEL (2026-12-08): DOSR is credited only when a user
 * with an Evote account CLAIMS their accrued earnings. The earn
 * identity is therefore the account's phone number (the DOSR
 * identity) as `user_phone`, with the Evote account id as
 * `platform_user_id`. Before the claim model, earns were credited
 * directly under the voter's device fingerprint; any balance
 * credited that way stays credited under that device identity,
 * which is why `balance()` still accepts any identity string.
 *
 * Every call is strictly best-effort: a DOSR outage, a missing key
 * or a declined earn must NEVER fail or delay the underlying Evote
 * action, so nothing in this module throws — outcomes are returned
 * as values and the caller logs failures and moves on. When
 * DOSR_PLATFORM_KEY is absent the module is fully inert.
 */

export interface DosrEarnOutcome {
  ok: boolean;
  /** HTTP status from the partner API, when a response arrived. */
  status?: number;
  /** The API's plain error code on a decline (e.g. cap_exceeded). */
  code?: string;
  message?: string;
  /** DOSR credited by this call, as a decimal string ("1", "5"). */
  amountDosr?: string;
  /** The user's consolidated DOSR balance after the credit. */
  userBalanceDosr?: string;
}

export interface DosrClientDeps {
  base?: string;
  key?: string;
  fetchFn?: typeof fetch;
}

const DEFAULT_BASE = "https://dossier.ng/api/partners/v1";
const TIMEOUT_MS = 5_000;

export interface DosrHistoryEntry {
  journalId: string;
  /** Ledger movement type (e.g. "earn"). */
  type: string;
  /** Signed DOSR amount as a decimal string ("5", "-5"). */
  deltaDosr: string;
  /** Crediting platform slug, when the entry carries one. */
  platform: string | null;
  eventType: string | null;
  /** Epoch milliseconds. */
  createdAt: number;
}

export interface DosrClient {
  configured: boolean;
  earn(input: {
    /** The claiming account's phone number — the DOSR identity. */
    phone: string;
    /** The claiming Evote account's id. */
    platformUserId: string;
    eventType: string;
    idempotencyKey: string;
    reference?: string;
  }): Promise<DosrEarnOutcome>;
  balance(identity: string): Promise<string | null>;
  /** Send a one-time ownership code to the account's phone. */
  requestClaimCode(phone: string, platformUserId: string): Promise<DosrEarnOutcome>;
  /** Present the code: binds this account to the phone only on proof. */
  verifyClaimCode(phone: string, platformUserId: string, code: string): Promise<DosrEarnOutcome>;
  history(phone: string, limit?: number): Promise<DosrHistoryEntry[] | null>;
}

/**
 * Build a client. Defaults read the environment; tests inject
 * base/key/fetchFn to simulate the partner API.
 */
export function createDosrClient(deps: DosrClientDeps = {}): DosrClient {
  const key = deps.key ?? process.env.DOSR_PLATFORM_KEY;
  const base = (deps.base ?? process.env.DOSR_API_BASE ?? DEFAULT_BASE).replace(/\/+$/, "");
  const fetchFn = deps.fetchFn ?? fetch;
  const configured = Boolean(key);

  return {
    configured,

    async earn(input) {
      if (!key) {
        return { ok: false, code: "not_configured", message: "DOSR platform key is not set." };
      }
      try {
        const res = await fetchFn(`${base}/earn`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Platform-Key": key,
          },
          body: JSON.stringify({
            user_phone: input.phone,
            platform_user_id: input.platformUserId,
            event_type: input.eventType,
            idempotency_key: input.idempotencyKey,
            ...(input.reference ? { reference: input.reference } : {}),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const body = (await res.json().catch(() => null)) as Record<string, any> | null;
        if (res.ok && body?.status === "credited") {
          return {
            ok: true,
            status: res.status,
            amountDosr: body.amount_dosr,
            userBalanceDosr: body.user_balance_dosr,
          };
        }
        return {
          ok: false,
          status: res.status,
          code: body?.error?.code ?? "earn_failed",
          message: body?.error?.message ?? `DOSR earn answered HTTP ${res.status}.`,
        };
      } catch (err) {
        return {
          ok: false,
          code: "network_error",
          message: err instanceof Error ? err.message : "DOSR earn request failed.",
        };
      }
    },

    /**
     * The user's consolidated DOSR balance as a decimal string, or
     * null when it should simply not be shown: module unconfigured,
     * the user has never earned (the API answers 404), or the API
     * is unreachable. No placeholder figures, ever.
     */
    async balance(identity) {
      if (!key) return null;
      try {
        const res = await fetchFn(`${base}/users/${encodeURIComponent(identity)}/balance`, {
          headers: { "X-Platform-Key": key },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) return null;
        const body = (await res.json().catch(() => null)) as Record<string, any> | null;
        return typeof body?.balance_dosr === "string" ? body.balance_dosr : null;
      } catch {
        return null;
      }
    },

    /**
     * The user's consolidated DOSR history (every platform's
     * movements on the one account), newest first. Same read
     * rule as balance: the API only answers for users THIS
     * platform has credited before. Returns null whenever there
     * is nothing readable — unconfigured, never credited by
     * Evote (404), or unreachable — and the caller degrades to
     * Evote's local claim history. Never throws.
     */
    async requestClaimCode(phone, platformUserId) {
      if (!key) return { ok: false, code: "not_configured", message: "DOSR is not configured." };
      try {
        const res = await fetchFn(`${base}/users/claim/request-code`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Platform-Key": key },
          body: JSON.stringify({ user_phone: phone, platform_user_id: platformUserId }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const body = (await res.json().catch(() => null)) as Record<string, any> | null;
        if (res.ok && body?.status === "code_sent") return { ok: true, status: res.status };
        return { ok: false, status: res.status, code: body?.error?.code ?? "code_send_failed",
          message: body?.error?.message ?? "Could not send the code. Please try again." };
      } catch {
        return { ok: false, code: "network_error", message: "Could not send the code. Please try again." };
      }
    },

    async verifyClaimCode(phone, platformUserId, code) {
      if (!key) return { ok: false, code: "not_configured", message: "DOSR is not configured." };
      try {
        const res = await fetchFn(`${base}/users/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Platform-Key": key },
          body: JSON.stringify({ user_phone: phone, platform_user_id: platformUserId, verification_code: code }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const body = (await res.json().catch(() => null)) as Record<string, any> | null;
        if (res.ok && body?.status === "claimed") return { ok: true, status: res.status };
        return { ok: false, status: res.status, code: body?.error?.code ?? "claim_failed",
          message: body?.error?.message ?? "That code did not work. Check it and try again." };
      } catch {
        return { ok: false, code: "network_error", message: "Could not verify the code. Please try again." };
      }
    },

    async history(phone, limit = 50) {
      if (!key) return null;
      try {
        const res = await fetchFn(
          `${base}/users/${encodeURIComponent(phone)}/history?limit=${limit}`,
          {
            headers: { "X-Platform-Key": key },
            signal: AbortSignal.timeout(TIMEOUT_MS),
          },
        );
        if (!res.ok) return null;
        const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (!Array.isArray(body?.entries)) return null;
        return body.entries.map((raw) => {
          const e = (raw ?? {}) as Record<string, unknown>;
          return {
            journalId: String(e.journal_id ?? ""),
            type: typeof e.type === "string" ? e.type : "",
            deltaDosr: typeof e.delta_dosr === "string" ? e.delta_dosr : "0",
            platform: typeof e.platform === "string" ? e.platform : null,
            eventType: typeof e.event_type === "string" ? e.event_type : null,
            createdAt: Number(e.created_at ?? 0),
          };
        });
      } catch {
        return null;
      }
    },
  };
}

/** True when the DOSR module has a platform key and can call out. */
export function dosrConfigured(): boolean {
  return createDosrClient().configured;
}

export async function earnDosr(input: {
  phone: string;
  platformUserId: string;
  eventType: string;
  idempotencyKey: string;
  reference?: string;
}): Promise<DosrEarnOutcome> {
  return createDosrClient().earn(input);
}

export async function getDosrBalance(identity: string): Promise<string | null> {
  return createDosrClient().balance(identity);
}

export async function getDosrHistory(
  phone: string,
  limit?: number,
): Promise<DosrHistoryEntry[] | null> {
  return createDosrClient().history(phone, limit);
}

export async function requestDosrClaimCode(phone: string, platformUserId: string): Promise<DosrEarnOutcome> {
  return createDosrClient().requestClaimCode(phone, platformUserId);
}
export async function verifyDosrClaimCode(phone: string, platformUserId: string, code: string): Promise<DosrEarnOutcome> {
  return createDosrClient().verifyClaimCode(phone, platformUserId, code);
}
