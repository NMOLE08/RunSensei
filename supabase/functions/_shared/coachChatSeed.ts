import { buildChatEvidence, type ChatActivity, type ChatContext } from './coachChat.ts';

/** Explicit opt-in demo fixture; never inserts activities, plans or assessment facts. */
export function buildSeededChatEvidence(nowMs: number, scenario: 'normal' | 'gaps' | 'timer' | 'health' = 'normal', coach: ChatContext['coach'] = 'moss') {
  const date = (offset: number) => new Date(nowMs + offset * 86400000).toISOString().slice(0, 10);
  const startedAtMs = (offset: number) => Math.min(nowMs, Date.parse(`${date(offset)}T08:00:00Z`));
  const run = (id: string, offset: number, distanceMeters: number, activeSeconds: number): ChatActivity => ({ id, origin: 'native', distanceQuality: 'reliable', mode: 'run', startedAtMs: startedAtMs(offset), distanceMeters, activeSeconds, splits: [], feedback: { rpe: 4, difficulty: 'comfortable', fatigue: 'none', discomfort: 'none' } });
  const activities = [run('demo_latest', -1, 8000, 2400), run('demo_easy', -3, 5000, 1650), run('demo_long', -5, 10000, 3300), run('demo_prev_a', -8, 7000, 2310), run('demo_prev_b', -10, 5000, 1650), run('demo_prev_c', -12, 6000, 1980)];
  activities[0].splits = [330,320,310,300,295,290,280,275].map((paceSecPerKm,i) => ({ kilometre: i+1, paceSecPerKm, gpsCoverage: 'continuous' }));
  if (scenario === 'gaps') activities.push({ ...run('demo_gap', -2, 2000, 800), distanceQuality: 'gaps', splits: [{ kilometre: 1, paceSecPerKm: 300, gpsCoverage: 'gaps' }, { kilometre: 2, paceSecPerKm: 500, gpsCoverage: 'gaps' }] });
  if (scenario === 'timer') activities.splice(0, activities.length, { ...run('demo_timer', -1, 0, 1200), distanceMeters: null, distanceQuality: 'unknown', origin: 'timer' });
  const context: ChatContext = { dataMode: 'synthetic', coach, units: 'metric', timezone: 'UTC', goal: '10k', goalDate: date(56), targetTimeSeconds: 3000, healthConcern: scenario === 'health', plan: { title: 'Synthetic plan example — not an active prescription', state: scenario === 'health' ? 'health_hold' : 'demo_preview_not_active', adherence: { completed: 3, partial: 1, skipped: 1, unreported: 2 }, sessions: [{ id: 'demo_next', date: date(1), title: 'Easy run example', durationSeconds: 1800, distanceMeters: null, guidance: 'Synthetic example only: comfortable conversational effort. This is not an active workout prescription.' }] } };
  return buildChatEvidence(activities, context, nowMs);
}
