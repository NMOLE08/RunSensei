import { buildChatEvidence, validateChatEvidence, validateChatAnswer, chatSystemPrompt, type ChatActivity, type ChatContext } from '../../supabase/functions/_shared/coachChat';

const now = Date.parse('2026-12-05T12:00:00Z');
const context: ChatContext = { coach: 'moss', units: 'metric', timezone: 'UTC', goal: '5k', goalDate: null, healthConcern: false, plan: null };
const activity = (id: string, changes: Partial<ChatActivity> = {}): ChatActivity => ({ id, mode: 'run', startedAtMs: Date.parse('2026-12-04T10:00:00Z'), activeSeconds: 1800, distanceMeters: 5000, splits: [], feedback: null, ...changes });

it('weights pace by valid running distance and excludes walks and timer-only records', () => {
  const e = buildChatEvidence([activity('a'), activity('b', { activeSeconds: 600, distanceMeters: 1000 }), activity('timer', { distanceMeters: null }), activity('walk', { mode: 'walk', distanceMeters: 10000 })], context, now);
  expect(e.facts.find(f => f.id === 'recent_pace')?.value).toBe(400);
  expect(e.facts.find(f => f.id === 'recent_distance')?.value).toBe(6000);
  expect(e.facts.find(f => f.id === 'recent_count')?.value).toBe(3);
});
it('deduplicates IDs and uses complete calendar days, excluding today from comparison', () => {
  const a = activity('a'); const e = buildChatEvidence([a, a, activity('today', { startedAtMs: now })], context, now);
  expect(e.facts.find(f => f.id === 'recent_count')?.value).toBe(1);
  expect(e.window).toEqual({ from: '2026-11-28', through: '2026-12-04', previousFrom: '2026-11-21', previousThrough: '2026-11-27' });
  expect(e.latestRun?.id).toBe('today');
});
it('uses the runner timezone at a day boundary', () => {
  const e = buildChatEvidence([activity('a', { startedAtMs: Date.parse('2026-12-04T22:00:00Z') })], { ...context, timezone: 'Asia/Kolkata' }, now);
  expect(e.facts.find(f => f.id === 'recent_count')?.value).toBe(0);
});
it('returns unknown pace and disclosed incomplete coverage for empty history', () => {
  const e = buildChatEvidence([], context, now);
  expect(e.facts.find(f => f.id === 'recent_pace')?.value).toBeNull();
  expect(e.warnings).toContain('Only recorded Torto activities are included; missing records do not establish inactivity.');
  expect(e.latestRun).toBeNull();
});
it('does not treat gap splits or a partial kilometre as a reliable split comparison', () => {
  const e = buildChatEvidence([activity('a', { splits: [{ kilometre: 1, paceSecPerKm: 300, gpsCoverage: 'gaps' }, { kilometre: 2, paceSecPerKm: 350, gpsCoverage: 'continuous' }] })], context, now);
  expect(e.latestRun?.splits).toHaveLength(2);
  expect(e.latestRun?.splitRangeSeconds).toBeNull();
  expect(e.warnings.some(x => x.includes('GPS gaps'))).toBe(true);
});
it('rejects forged facts, invalid timestamps, unknown context keys and non-finite inputs', () => {
  const e = buildChatEvidence([activity('a')], context, now);
  expect(() => validateChatEvidence({ ...e, facts: [{ id: 'recent_distance', value: 9999999 }] }, now)).toThrow();
  expect(() => buildChatEvidence([activity('a', { activeSeconds: NaN })], context, now)).toThrow();
  expect(() => validateChatEvidence({ ...e, context: { ...context, latitude: 12 } }, now)).toThrow();
  expect(() => validateChatEvidence({ ...e, capturedAtMs: now + 600000 }, now)).toThrow();
});
it('allows bounded known fact/source references and rejects fabricated ones', () => {
  const e = buildChatEvidence([activity('a')], context, now);
  const answer = { paragraphs: ['Here is what your recorded running shows.'], factIds: ['recent_distance'], sourceIds: ['run:a'], suggestedQuestions: ['Review my last run'] };
  expect(validateChatAnswer(answer, e)).toEqual(answer);
  expect(() => validateChatAnswer({ ...answer, sourceIds: ['run:another-account'] }, e)).toThrow();
  expect(() => validateChatAnswer({ ...answer, factIds: ['vo2max'] }, e)).toThrow();
  expect(() => validateChatAnswer({ ...answer, paragraphs: ['Your VO2max is 55.'] }, e)).toThrow();
});
it('keeps both personas constrained to evidence and no plan mutations', () => {
  expect(chatSystemPrompt('moss')).toContain('Moss');
  expect(chatSystemPrompt('jett')).toContain('Jett');
  expect(chatSystemPrompt('jett')).toContain('Never change a training plan');
});
it('does not turn unknown distances or an empty comparison window into a measured decline', () => {
  const e = buildChatEvidence([activity('prior', { startedAtMs: Date.parse('2026-11-24T12:00:00Z') }), activity('timer', { distanceMeters: null })], context, now);
  expect(e.facts.find(f => f.id === 'recent_distance')?.value).toBeNull();
  expect(e.facts.find(f => f.id === 'distance_change')?.value).toBeNull();
  const gap = buildChatEvidence([activity('gapped', { distanceQuality: 'gaps' })], context, now);
  expect(gap.facts.find(f => f.id === 'latest_pace')?.value).toBeNull();
  expect(gap.facts.find(f => f.id === 'recent_pace')?.value).toBeNull();
});
