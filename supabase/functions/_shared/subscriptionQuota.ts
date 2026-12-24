/**
 * Server-side subscription quota profiles.
 *
 * Tier is always sourced here, from the RevenueCat REST API keyed by the authenticated
 * Supabase UUID. No client ever sends a tier. While SUBSCRIPTION_QUOTA_ENFORCEMENT is not
 * `on`, everything stays on the `legacy` profile so rollout changes nothing by default.
 */

export type SubscriptionTier = 'free' | 'plus' | 'pro';
export type QuotaProfile = SubscriptionTier | 'legacy';
export type QuotaErrorCode = 'entitlement_unavailable' | 'entitlement_not_configured';

/** Live sessions are hard-bounded server-side, whatever the profile. */
export const VOICE_SESSION_SECONDS = 300;

export type QuotaProfileLimits = Readonly<{ dailyText: number | null; monthlyVoice: number | null }>;

/**
 * `dailyText: null` means text is unlimited. `monthlyVoice` is live voice minutes per UTC
 * month; `monthlyVoice: null` means voice is allowed but not counted (rollout-off profile).
 */
export const QUOTA_PROFILES: Readonly<Record<QuotaProfile, QuotaProfileLimits>> = Object.freeze({
  legacy: Object.freeze({ dailyText: 40, monthlyVoice: null }),
  free: Object.freeze({ dailyText: 3, monthlyVoice: 0 }),
  plus: Object.freeze({ dailyText: 100, monthlyVoice: 65 }),
  pro: Object.freeze({ dailyText: null, monthlyVoice: 150 }),
});

export function chatDailyLimit(profile: QuotaProfile): number | null {
  return QUOTA_PROFILES[profile].dailyText;
}

export function voiceMonthlyLimit(profile: QuotaProfile): number | null {
  return QUOTA_PROFILES[profile].monthlyVoice;
}

/**
 * A distinct failure from a quota rejection: the entitlement could not be read, so the
 * request is refused with its own status instead of being mistaken for the free tier.
 */
export class SubscriptionQuotaError extends Error {
  readonly code: QuotaErrorCode;

  constructor(code: QuotaErrorCode, message: string) {
    super(message);
    this.name = 'SubscriptionQuotaError';
    this.code = code;
  }
}

/** Only an explicit `on` enables enforcement; every other value keeps the legacy profile. */
export function quotaEnforcementEnabled(raw: string | undefined | null): boolean {
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'on';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unavailable(message: string): SubscriptionQuotaError {
  return new SubscriptionQuotaError('entitlement_unavailable', message);
}

function entitlementActive(expiresDate: unknown, now: number): boolean {
  if (expiresDate === null) return true; // Lifetime entitlements never expire.
  if (expiresDate === undefined) throw unavailable('RevenueCat returned an entitlement without an expiration date.');
  if (typeof expiresDate !== 'string') throw unavailable('RevenueCat returned an unreadable expiration date.');
  const parsed = Date.parse(expiresDate);
  if (!Number.isFinite(parsed)) throw unavailable('RevenueCat returned an unreadable expiration date.');
  return parsed > now;
}

/** Pro wins over plus when both are active; expired entitlements never grant a tier. */
export function tierFromEntitlements(entitlements: unknown, now: number): SubscriptionTier {
  if (entitlements === undefined || entitlements === null) return 'free';
  if (!isRecord(entitlements)) throw unavailable('RevenueCat returned unreadable entitlements.');
  for (const tier of ['pro', 'plus'] as const) {
    const info = entitlements[tier];
    if (info === undefined) continue;
    if (!isRecord(info)) throw unavailable('RevenueCat returned unreadable entitlements.');
    if (entitlementActive(info.expires_date, now)) return tier;
  }
  return 'free';
}

export type SubscriptionTierOptions = Readonly<{
  enabled: boolean;
  secretKey: string;
  userId: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}>;

/**
 * Resolves the authoritative quota profile for one verified owner.
 * Throws `SubscriptionQuotaError` with a distinct code for transient failures
 * (`entitlement_unavailable`) versus missing or rejected configuration
 * (`entitlement_not_configured`); callers must not fall back to a paid tier.
 */
export async function resolveSubscriptionTier(options: SubscriptionTierOptions): Promise<QuotaProfile> {
  if (!options.enabled) return 'legacy';
  const secretKey = options.secretKey.trim();
  if (!secretKey) throw new SubscriptionQuotaError('entitlement_not_configured', 'REVENUECAT_SECRET_API_KEY is not configured.');
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw unavailable('The RevenueCat client is unavailable.');

  let response: Response;
  try {
    response = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(options.userId)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
    });
  } catch {
    throw unavailable('The RevenueCat request failed.');
  }

  if (response.status === 404) return 'free'; // A runner who never purchased has no subscriber record.
  if (response.status === 401 || response.status === 403) {
    throw new SubscriptionQuotaError('entitlement_not_configured', 'RevenueCat rejected the secret API key.');
  }
  if (response.status === 429 || response.status >= 500) throw unavailable('RevenueCat is temporarily unavailable.');
  if (!response.ok) throw unavailable(`RevenueCat returned status ${response.status}.`);

  let payload: unknown;
  try { payload = await response.json(); } catch { throw unavailable('RevenueCat returned an unreadable body.'); }
  const subscriber = isRecord(payload) ? payload.subscriber : undefined;
  if (!isRecord(subscriber)) throw unavailable('RevenueCat returned an unreadable subscriber.');
  return tierFromEntitlements(subscriber.entitlements, (options.now ?? Date.now)());
}
