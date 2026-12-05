import { loadChatEvidence } from '@/features/chat/chatEvidence';
const mockPrivateSessionId = 'logical:policy-week:["private-owner-uuid","policy",1]:slot';
const now = Date.parse('2026-12-05T12:00:00Z');
let mockManualKind: string | null = null;
const mockDb = { getAll: jest.fn(async (sql: string) => sql.includes('activity_logs a') ? [{ id: 'manual-private', actual_date: '2026-12-03', duration_seconds: 1200, distance_meters: 3000, outcome_kind: mockManualKind }] : []) };
jest.mock('@/application/localAccount', () => ({ getAuthenticatedAccountId: async () => 'private-owner-uuid' }));
jest.mock('@/application/trackerPreferences', () => ({ getTrackerUnits: async () => 'imperial' }));
jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: async () => mockDb }));
jest.mock('@/data/migrations', () => ({ migrate: async () => undefined }));
jest.mock('@/data/fitnessAssessmentRepository', () => ({ FitnessAssessmentRepository: class { async loadDraft() { return null; } } }));
jest.mock('@/data/repositories', () => ({ TrainingRepository: class { async getActiveExecution() { return { snapshot: { plan: { mode: 'real', recommendationState: 'active' }, assignments: [{ logicalSessionId: mockPrivateSessionId, plannedDate: '2026-12-06', role: 'Easy run', prescriptionJson: JSON.stringify({ target: { durationSeconds: 1200 }, purpose: 'Comfortable aerobic running', effortCue: 'Conversational effort' }) }, { logicalSessionId: 'past-private', plannedDate: '2026-12-01', role: 'Easy run', prescriptionJson: '{}' }] }, resolutions: [] }; } } }));
jest.mock('@/data/trackingMetricsRepository', () => ({ loadKmSplits: async () => [] }));

test('keeps internal plan/account IDs out of provider evidence while preserving local workout links and manual logs', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(now);
  const { evidence, sourceRoutes } = await loadChatEvidence('private-owner-uuid');
  expect(JSON.stringify(evidence)).not.toContain('private-owner-uuid');
  expect(sourceRoutes['workout:session_0']).toBe(`/workout/${encodeURIComponent(mockPrivateSessionId)}`);
  expect(evidence.activities[0].origin).toBe('manual');
  expect(evidence.context.units).toBe('imperial');
  expect(evidence.context.plan?.sessions[0].guidance).toContain('Conversational effort');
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
