import {
  QUOTA_PROFILES,
  SubscriptionQuotaError,
  chatDailyLimit,
  quotaEnforcementEnabled,
  resolveSubscriptionTier,
  tierFromEntitlements,
  voiceMonthlyLimit,
} from '../../supabase/functions/_shared/subscriptionQuota';

const enabled = { enabled: true, secretKey: 'rc_secret', userId: 'runner-a' };
function reply(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}
function entitlements(entries: Record<string, { expires_date?: string | null }>) {
  return reply(200, { subscriber: { entitlements: entries } });
}
const now = Date.parse('2026-12-23T00:00:00Z');
const active = '2027-01-01T00:00:00Z';
const expired = '2026-12-01T00:00:00Z';

test('stays on the legacy profile until enforcement is explicitly enabled', async () => {
  const fetchImpl = jest.fn();
  expect(await resolveSubscriptionTier({ ...enabled, enabled: false, fetchImpl })).toBe('legacy');
  expect(fetchImpl).not.toHaveBeenCalled();
  expect(quotaEnforcementEnabled(undefined)).toBe(false);
  expect(quotaEnforcementEnabled('off')).toBe(false);
  expect(quotaEnforcementEnabled('true')).toBe(false);
  expect(quotaEnforcementEnabled('on')).toBe(true);
  expect(quotaEnforcementEnabled(' ON ')).toBe(true);
});
test('fails distinctly when enforcement is on without a RevenueCat secret', async () => {
  const fetchImpl = jest.fn();
  await expect(resolveSubscriptionTier({ ...enabled, secretKey: '  ', fetchImpl })).rejects.toMatchObject({ code: 'entitlement_not_configured' });
  expect(fetchImpl).not.toHaveBeenCalled();
  await expect(resolveSubscriptionTier({ ...enabled, secretKey: 'wrong', fetchImpl: async () => reply(401, {}) }))
    .rejects.toMatchObject({ code: 'entitlement_not_configured' });
});
test.each([
  ['network failure', async () => { throw new Error('timeout'); }],
  ['server error', async () => reply(503, {})],
  ['rate limit', async () => reply(429, {})],
  ['unreadable body', async () => reply(200, 'nope')],
  ['unexpected status', async () => reply(400, {})],
] as const)('reports a transient %s as unavailable instead of the free tier', async (_name, fetchImpl) => {
  await expect(resolveSubscriptionTier({ ...enabled, fetchImpl: fetchImpl as unknown as typeof fetch }))
    .rejects.toMatchObject({ code: 'entitlement_unavailable' });
});
test('treats a runner without a RevenueCat record as free', async () => {
  expect(await resolveSubscriptionTier({ ...enabled, now: () => now, fetchImpl: async () => reply(404, {}) })).toBe('free');
});
test('reads active entitlements with pro taking precedence over plus', async () => {
  const fetch = jest.fn(async () => entitlements({ plus: { expires_date: active }, pro: { expires_date: active } }));
  expect(await resolveSubscriptionTier({ ...enabled, now: () => now, fetchImpl: fetch })).toBe('pro');
  expect(fetch.mock.calls[0][0]).toBe('https://api.revenuecat.com/v1/subscribers/runner-a');
  expect((fetch.mock.calls[0][1] as RequestInit).headers).toEqual({ Authorization: 'Bearer rc_secret', Accept: 'application/json' });
  expect(await resolveSubscriptionTier({ ...enabled, now: () => now, fetchImpl: async () => entitlements({ plus: { expires_date: active } }) })).toBe('plus');
  expect(await resolveSubscriptionTier({ ...enabled, now: () => now, fetchImpl: async () => entitlements({ plus: { expires_date: expired }, pro: { expires_date: expired } }) })).toBe('free');
  expect(await resolveSubscriptionTier({ ...enabled, now: () => now, fetchImpl: async () => entitlements({ pro: { expires_date: expired }, plus: { expires_date: active } }) })).toBe('plus');
  expect(await resolveSubscriptionTier({ ...enabled, now: () => now, fetchImpl: async () => entitlements({ pro: { expires_date: null } }) })).toBe('pro');
});
test('never grants a tier from expired or unreadable entitlement data', () => {
  expect(tierFromEntitlements(undefined, now)).toBe('free');
  expect(tierFromEntitlements({}, now)).toBe('free');
  expect(tierFromEntitlements({ plus: { expires_date: expired } }, now)).toBe('free');
  expect(() => tierFromEntitlements({ plus: { expires_date: 'someday' } }, now)).toThrow(SubscriptionQuotaError);
  expect(() => tierFromEntitlements({ plus: {} }, now)).toThrow(SubscriptionQuotaError);
  expect(() => tierFromEntitlements('plus', now)).toThrow(SubscriptionQuotaError);
});
test('keeps the published plan limits in one place', () => {
  expect(QUOTA_PROFILES).toEqual({
    legacy: { dailyText: 40, monthlyVoice: null },
    free: { dailyText: 3, monthlyVoice: 0 },
    plus: { dailyText: 100, monthlyVoice: 65 },
    pro: { dailyText: null, monthlyVoice: 150 },
  });
  expect(chatDailyLimit('free')).toBe(3);
  expect(chatDailyLimit('plus')).toBe(100);
  expect(chatDailyLimit('pro')).toBeNull();
  expect(voiceMonthlyLimit('free')).toBe(0);
  expect(voiceMonthlyLimit('plus')).toBe(65);
  expect(voiceMonthlyLimit('pro')).toBe(150);
  expect(voiceMonthlyLimit('legacy')).toBeNull();
});
