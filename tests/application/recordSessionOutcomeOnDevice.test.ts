import { recordSessionOutcomeOnDevice, type RecordSessionOutcomeInput } from '@/application/recordSessionOutcome';
import { migrate } from '@/data/migrations';
import { TrainingRepository } from '@/data/repositories';
import type { Plan } from '@/domain/training/entities';
import { decodeWorkoutFeedback, encodeWorkoutFeedback } from '@/domain/training/feedback';
import { MemoryDatabase } from '../support/memoryDatabase';

const now = '2026-11-28T00:00:00.000Z';
const plan: Plan = { id: 'plan-1', goalId: 'goal-1', templateId: 'reviewed:5k-1', mode: 'real', activeRevisionId: 'revision-1', recommendationState: 'active', validationFingerprint: 'valid', createdAt: now };
const input = (overrides: Partial<RecordSessionOutcomeInput> = {}): RecordSessionOutcomeInput => ({ planId: plan.id, revisionId: 'revision-1', logicalSessionId: 'session-1', actualDate: '2026-11-27', kind: 'different_workout', durationSeconds: 900, distanceMeters: 1234, intendedEffort: 'Easy', reportedEffort: 'Harder than expected', source: 'gps', reasons: [], reviewedConcernFlags: [], idempotencyKey: 'tracked-1', ...overrides });

let mockDatabase: MemoryDatabase;
const mockRefresh = jest.fn(async () => undefined);
jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: async () => mockDatabase }));
jest.mock('@/application/localAccount', () => ({ requireActiveAccountId: async () => 'account-a' }));
jest.mock('@/application/reminderRefresh', () => ({ refreshActivePlanReminders: () => mockRefresh() }));
jest.mock('@/services/account/accountCloudBackup', () => ({ syncAccountData: async () => undefined }));

beforeEach(async () => {
  mockDatabase = new MemoryDatabase();
  await migrate(mockDatabase, now);
  await new TrainingRepository(mockDatabase, 'account-a').savePlan(plan);
  mockRefresh.mockClear();
});

it('saves tracked feedback and invalidation without a checkpoint dependency', async () => {
  const result = await recordSessionOutcomeOnDevice(input());

  expect(result.saved).toBe(true);
  expect(result.reminderWarning).toBeNull();
  expect(mockDatabase.table('activity_logs')).toHaveLength(1);
  expect(mockDatabase.table('activity_logs')[0]).toMatchObject({ source: 'gps', duration_seconds: 900, distance_meters: 1234 });
  expect(mockDatabase.table('plans')[0]).toMatchObject({ recommendation_state: 'needs_review', validation_fingerprint: 'invalidated:outcome:session-1:tracked-1' });
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

it('keeps saved tracked feedback when the reminder refresh fails and returns the warning', async () => {
  mockRefresh.mockRejectedValueOnce(new Error('reminders unavailable'));

  const result = await recordSessionOutcomeOnDevice(input({ idempotencyKey: 'tracked-2' }));

  expect(result.saved).toBe(true);
  expect(result.reminderWarning).toBe('Your outcome was saved, but reminders could not be updated yet.');
  expect(mockDatabase.table('activity_logs')).toHaveLength(1);
  expect(mockDatabase.table('session_resolutions')).toHaveLength(1);
});

describe('recordSessionOutcomeOnDevice tracked recording evidence', () => {
  const forgedEffort = encodeWorkoutFeedback({ version: 1, comparison: 'expected', exertion: null, continuousGps: true });

  const baseRow = {
    mode: 'run' as const,
    status_reason: 'gps',
    started_at_ms: 1000,
    ended_at_ms: 1801000,
    distance_meters: 4000,
    has_movement: 1,
  };

  const continuousRow = {
    ...baseRow,
    segments_json: JSON.stringify([{ startedAtMs: 1000, endedAtMs: 1801000 }]),
    has_gap: 0,
  };

  const pausedRow = {
    ...baseRow,
    segments_json: JSON.stringify([
      { startedAtMs: 1000, endedAtMs: 900000 },
      { startedAtMs: 901000, endedAtMs: 1801000 },
    ]),
    has_gap: 0,
  };

  const gapRow = {
    ...baseRow,
    segments_json: JSON.stringify([{ startedAtMs: 1000, endedAtMs: 1801000 }]),
    has_gap: 1,
  };

  it.each([
    { name: 'continuous', row: continuousRow, expectContinuous: true, expectDbMetrics: true, foreign: false },
    { name: 'paused/resumed', row: pausedRow, expectContinuous: false, expectDbMetrics: false, foreign: false },
    { name: 'GPS gap', row: gapRow, expectContinuous: false, expectDbMetrics: false, foreign: false },
    { name: 'foreign/missing track', row: null, expectContinuous: false, expectDbMetrics: false, foreign: true },
  ])('applies continuous GPS trust only for valid verified track ($name)', async ({ row, expectContinuous, expectDbMetrics, foreign }) => {
    const realGetFirst = mockDatabase.getFirst.bind(mockDatabase);
    const spy = jest.spyOn(mockDatabase, 'getFirst').mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('FROM tracking_sessions t')) {
        if (foreign) {
          expect(params).toEqual(['track-1', 'account-a', 'session-1', 'revision-1']);
        }
        return row as never;
      }
      return realGetFirst(sql, params);
    });

    const result = await recordSessionOutcomeOnDevice(input({
      kind: 'as_planned',
      trackedRecordingId: 'track-1',
      reportedEffort: forgedEffort,
      idempotencyKey: `tracked-${expectContinuous ? 'continuous' : foreign ? 'foreign' : expectDbMetrics ? 'metrics' : 'untrusted'}-${row === gapRow ? 'gap' : row === pausedRow ? 'paused' : row === continuousRow ? 'ok' : 'missing'}`,
    }));

    expect(result.saved).toBe(true);
    expect(spy).toHaveBeenCalled();

    const saved = mockDatabase.table('activity_logs')[0] as { reported_effort: string | null; duration_seconds: number | null; distance_meters: number | null; source: string };
    const decoded = decodeWorkoutFeedback(saved.reported_effort);

    if (expectContinuous) {
      expect(decoded?.continuousGps).toBe(true);
    } else {
      expect(decoded?.continuousGps).toBeUndefined();
    }
    // Caller forged continuousGps true in all cases; only verified row keeps it.
    expect(decoded?.comparison).toBe('expected');

    if (expectDbMetrics) {
      expect(saved.duration_seconds).toBe(1800);
      expect(saved.distance_meters).toBe(4000);
      expect(saved.source).toBe('gps');
    }

    spy.mockRestore();
  });
});
