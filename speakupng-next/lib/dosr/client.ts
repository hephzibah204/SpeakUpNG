/**
 * DOSR partner client — Evote's side of the Dossier.NG partner API.
 *
 * Server-side only: this module reads DOSR_PLATFORM_KEY from the
 * environment and must never be imported from client code.
 *
 * Evote has no user accounts and no phone numbers. A user's identity
 * here is their device fingerprint (lib/device-fingerprint.ts), a
 * 64-character SHA-256 hex string. The partner API accepts that
 * pre-hashed form as `user_phone`, and it is also sent as
 * `platform_user_id`.
 *
 * Every call is strictly best-effort: a DOSR outage, a missing key
 * or a declined earn must NEVER fail or delay the underlying Evote
 * action (a poll vote, a score-card share), so nothing in this
 * module throws — outcomes are returned as values and the caller
 * logs failures and moves on. When DOSR_PLATFORM_KEY is absent the
 * module is fully inert.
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

export interface DosrClient {
  configured: boolean;
  earn(input: {
    identity: string;
    eventType: string;
    idempotencyKey: string;
    reference?: string;
  }): Promise<DosrEarnOutcome>;
  balance(identity: string): Promise<string | null>;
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
            user_phone: input.identity,
            platform_user_id: input.identity,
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
  };
}

/** True when the DOSR module has a platform key and can call out. */
export function dosrConfigured(): boolean {
  return createDosrClient().configured;
}

export async function earnDosr(input: {
  identity: string;
  eventType: string;
  idempotencyKey: string;
  reference?: string;
}): Promise<DosrEarnOutcome> {
  return createDosrClient().earn(input);
}

export async function getDosrBalance(identity: string): Promise<string | null> {
  return createDosrClient().balance(identity);
}
