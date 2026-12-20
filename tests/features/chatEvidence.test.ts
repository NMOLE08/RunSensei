import type { ActivityArchiveMetadata } from '@/services/account/accountActivityArchive';
import { loadChatEvidence } from '@/features/chat/chatEvidence';
const mockPrivateSessionId = 'logical:policy-week:["private-owner-uuid","policy",1]:slot';
const now = Date.parse('2026-12-05T12:00:00Z');
let mockArchives: ActivityArchiveMetadata[] = [];
let mockArchiveUnavailable = false;
let mockPlanState = 'active';
jest.mock('@/services/account/accountActivityArchive', () => ({ listArchivedActivities: async () => {
  if (mockArchiveUnavailable) throw new Error('Archive offline');
  return mockArchives;
} }));
let mockManualKind: string | null = null;
const mockDb = { getAll: jest.fn(async (sql: string) => sql.includes('activity_logs a') ? [{ id: 'manual-private', actual_date: '2026-12-03', duration_seconds: 1200, distance_meters: 3000, outcome_kind: mockManualKind }] : []) };
jest.mock('@/application/localAccount', () => ({ getAuthenticatedAccountId: async () => 'private-owner-uuid' }));
jest.mock('@/application/trackerPreferences', () => ({ getTrackerUnits: async () => 'imperial' }));
jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: async () => mockDb }));
jest.mock('@/data/migrations', () => ({ migrate: async () => undefined }));
jest.mock('@/data/fitnessAssessmentRepository', () => ({ FitnessAssessmentRepository: class { async loadDraft() { return null; } } }));
jest.mock('@/data/repositories', () => ({ TrainingRepository: class { async getActiveExecution() { return { snapshot: { plan: { mode: 'real', recommendationState: mockPlanState }, assignments: [{ id: mockPrivateSessionId, logicalSessionId: 'logical-private', plannedDate: '2026-12-06', role: 'Easy run', prescriptionJson: JSON.stringify({ target: { durationSeconds: 1200 }, purpose: 'Comfortable aerobic running', effortCue: 'Conversational effort', steps: [{ label: 'Easy run', instruction: 'x'.repeat(900), durationSeconds: 1200, paceRange: { label: 'easy', description: null, minSecondsPerKm: 390, maxSecondsPerKm: 420 } }], approvedAlternatives: [] }) }, { logicalSessionId: 'past-private', plannedDate: '2026-12-01', role: 'Easy run', prescriptionJson: '{}' }] }, resolutions: [] }; } } }));
jest.mock('@/data/trackingMetricsRepository', () => ({ loadKmSplits: async () => [] }));

test('keeps internal plan/account IDs out of provider evidence while preserving local workout links and manual logs', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(now);
  const { evidence, sourceRoutes } = await loadChatEvidence('private-owner-uuid');
  expect(JSON.stringify(evidence)).not.toContain('private-owner-uuid');
  expect(sourceRoutes['workout:session_0']).toBe(`/workout/${encodeURIComponent(mockPrivateSessionId)}`);
  expect(evidence.activities[0].origin).toBe('manual');
  expect(evidence.context.units).toBe('imperial');
  expect(evidence.context.plan?.sessions[0].guidance).toContain('Conversational effort');
  expect(evidence.context.plan?.sessions[0].guidance).toMatch(/^Prescribed pace by step: Running 6:30–7:00 min\/km/);
  expect(evidence.context.plan?.adherence?.unreported).toBe(1);
  jest.restoreAllMocks();
});

test('a different manual workout remains visible without becoming running credit', async () => {
  mockManualKind='different_activity'; jest.spyOn(Date,'now').mockReturnValue(now);
  const {evidence}=await loadChatEvidence('private-owner-uuid');
  expect(evidence.activities[0].mode).toBe('other');
  expect(evidence.facts.find(f=>f.id==='recent_count')?.value).toBe(0);
  expect(evidence.facts.find(f=>f.id==='recent_distance')?.value).toBeNull();
  mockManualKind=null; jest.restoreAllMocks();
});

test('includes archived runs outside the seven-day phone cache without exposing their owner IDs', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(now);
  const started = now - 10 * 86400000;
  mockArchives = [{ activity_id: 'archived-private', ended_at_ms: started + 1800000, part_count: 1, summary: { schemaVersion: 1, session: { id: 'archived-private', owner_id: 'private-owner-uuid', state: 'saved', mode: 'run', started_at_ms: started, ended_at_ms: started + 1800000, segments_json: JSON.stringify([{ startedAtMs: started, endedAtMs: started + 1800000 }]), distance_meters: 5000 }, splits: [] } }];
  try {
    const { evidence, sourceRoutes } = await loadChatEvidence('private-owner-uuid');
    expect(evidence.activities).toHaveLength(2);
    expect(evidence.facts.find(f => f.id === 'previous_distance')?.value).toBe(5000);
    expect(evidence.facts.find(f => f.id === 'previous_pace')?.value).toBeNull(); // archive summary lacks GPS-edge quality
    expect(Object.values(sourceRoutes)).toContain('/activity/archived-private');
    expect(JSON.stringify(evidence)).not.toContain('private-owner-uuid');
    mockArchives.push(mockArchives[0]);
    expect((await loadChatEvidence('private-owner-uuid')).evidence.activities).toHaveLength(2);
    mockArchives[0].summary.session.owner_id = 'another-owner';
    await expect(loadChatEvidence('private-owner-uuid')).rejects.toThrow('account');
  } finally { mockArchives = []; jest.restoreAllMocks(); }
});

test('keeps the next Planner workout available when archived activity fetch fails', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(now);
  mockArchiveUnavailable = true;
  try {
    const { evidence } = await loadChatEvidence('private-owner-uuid', { recordedOnly: true });
    expect(evidence.context.plan?.sessions[0]).toMatchObject({ date: '2026-12-06', title: 'Easy run', durationSeconds: 1200 });
    expect(evidence.facts.find(fact => fact.id === 'next_duration')?.value).toBe(1200);
  } finally { mockArchiveUnavailable = false; jest.restoreAllMocks(); }
});

test('withholds upcoming recommendations when the saved plan is on health hold', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(now);
  mockPlanState = 'health_hold';
  try {
    const { evidence } = await loadChatEvidence('private-owner-uuid');
    expect(evidence.context.healthConcern).toBe(true);
    expect(evidence.context.plan).toMatchObject({ state: 'health_hold', sessions: [] });
    expect(evidence.facts.find(fact => fact.id === 'next_duration')?.value).toBeNull();
  } finally { mockPlanState = 'active'; jest.restoreAllMocks(); }
});
