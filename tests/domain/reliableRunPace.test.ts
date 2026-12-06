import { selectReliableRunPace, RELIABLE_PACE_MAX_SECONDS_PER_KM, RELIABLE_PACE_MIN_SECONDS_PER_KM } from '@/domain/coaching/reliableRunPace';
import type { ActivityLog, SessionResolution } from '@/domain/training/entities';

const log = (overrides: Partial<ActivityLog> & { id: string; sessionId: string }): ActivityLog => ({
  previousVersionId: null,
  actualDate: '2026-11-20',
  durationSeconds: 1800,
  distanceMeters: 5000,
  intendedEffort: 'easy',
  reportedEffort: null,
  source: 'gps',
  reasonsJson: '[]',
  concernFlagsJson: '[]',
  createdAt: '2026-11-20T12:00:00.000Z',
  ...overrides,
});

const resolution = (sessionId: string, kind: SessionResolution['kind'] = 'completed', createdAt = '2026-11-20T12:00:00.000Z'): SessionResolution => ({
  id: `resolution:${sessionId}:${kind}:${createdAt}`,
  sessionId,
  revisionId: 'revision-1',
  kind,
  reason: null,
  eventId: `event:${sessionId}:${kind}`,
  createdAt,
});

function resultFor(logs: ActivityLog[], evaluationDate: `${number}-${number}-${number}`, resolutions = logs.map((item) => resolution(item.sessionId!))) {
  return selectReliableRunPace(logs, resolutions, evaluationDate);
}

describe('reliable run pace evidence selector', () => {
  it('requires completed resolutions, not just GPS activity logs', () => {
    const logs = [log({ id: 'run-1', sessionId: 'sess-1' }), log({ id: 'run-2', sessionId: 'sess-2' })];
    expect(resultFor(logs, '2026-11-22', [resolution('sess-1', 'partial'), resolution('sess-2')])).toBeNull();
    expect(resultFor(logs, '2026-11-22', [resolution('sess-1', 'skipped'), resolution('sess-2')])).toBeNull();
    expect(resultFor(logs, '2026-11-22', [resolution('sess-1', 'different_activity'), resolution('sess-2')])).toBeNull();
    expect(resultFor(logs, '2026-11-22', [resolution('sess-2')])).toBeNull();
  });

  it('uses the latest corrected outcome for each session', () => {
    const original = log({ id: 'run-old', sessionId: 'sess-1', createdAt: '2026-11-20T12:00:00.000Z' });
    const corrected = log({ id: 'run-corrected', sessionId: 'sess-1', previousVersionId: 'run-old', createdAt: '2026-11-21T12:00:00.000Z' });
    const other = log({ id: 'run-other', sessionId: 'sess-2' });
    const resolutions = [resolution('sess-1'), resolution('sess-1', 'partial', '2026-11-21T12:00:00.000Z'), resolution('sess-2')];
    expect(resultFor([original, corrected, other], '2026-11-22', resolutions)).toBeNull();
    expect(resultFor([original, corrected, other], '2026-11-22', [...resolutions, resolution('sess-1', 'completed', '2026-11-22T12:00:00.000Z')])?.sourceLogIds).toEqual(['run-corrected', 'run-other']);
  });

  it('rejects an older completed log after the same session is skipped', () => {
    const logs = [log({ id: 'run-1', sessionId: 'sess-1' }), log({ id: 'run-2', sessionId: 'sess-2' })];
    expect(resultFor(logs, '2026-11-22', [resolution('sess-1'), resolution('sess-1', 'skipped', '2026-11-21T12:00:00.000Z'), resolution('sess-2')])).toBeNull();
  });
  it('accepts two independent easy GPS runs within tolerance and returns their mean pace', () => {
    const result = resultFor([
      log({ id: 'run-2', sessionId: 'sess-2', actualDate: '2026-11-21', durationSeconds: 1750, distanceMeters: 5000 }),
      log({ id: 'run-1', sessionId: 'sess-1', actualDate: '2026-11-20', durationSeconds: 1800, distanceMeters: 5000 }),
    ], '2026-11-22');
    expect(result).not.toBeNull();
    expect(result).toEqual({ secondsPerKm: 355, sourceLogIds: ['run-1', 'run-2'], sessionIds: ['sess-1', 'sess-2'] });
  });

  it('ignores manual runs even when their duration and distance look plausible', () => {
    const gpsRunOne = log({ id: 'run-gps-1', sessionId: 'sess-1', actualDate: '2026-11-20', durationSeconds: 1800, distanceMeters: 5000 });
    const gpsRunTwo = log({ id: 'run-gps-2', sessionId: 'sess-2', actualDate: '2026-11-21', durationSeconds: 1750, distanceMeters: 5000 });
    const manualRun = log({ id: 'run-manual', sessionId: 'sess-3', source: 'manual', durationSeconds: 900, distanceMeters: 3000, intendedEffort: 'easy' });
    const result = resultFor([gpsRunOne, gpsRunTwo, manualRun], '2026-11-22');
    expect(result?.sourceLogIds).toEqual(['run-gps-1', 'run-gps-2']);
  });

  it('rejects runs with active concern flags or unparseable flag json', () => {
    const concerned = log({ id: 'run-concerned', sessionId: 'sess-1', concernFlagsJson: '["runner_reported_concern"]' });
    const invalid = log({ id: 'run-invalid', sessionId: 'sess-2', concernFlagsJson: 'not-json' });
    expect(resultFor([concerned, invalid], '2026-11-22')).toBeNull();
  });

  it('excludes logs superseded by a correction', () => {
    const result = resultFor([
      log({ id: 'run-old', sessionId: 'sess-a', actualDate: '2026-11-20', durationSeconds: 1800, distanceMeters: 5000, previousVersionId: null }),
      log({ id: 'run-new', sessionId: 'sess-b', actualDate: '2026-11-21', durationSeconds: 1750, distanceMeters: 5000, previousVersionId: 'run-old' }),
      log({ id: 'run-second', sessionId: 'sess-c', actualDate: '2026-11-22', durationSeconds: 1800, distanceMeters: 5000 }),
    ], '2026-11-22');
    expect(result?.sourceLogIds).toEqual(['run-new', 'run-second']);
    expect(result?.sourceLogIds).not.toContain('run-old');
    expect(result?.secondsPerKm).toBe(355);
  });

  it('rejects readings outside the prior 30 day window, including future dates', () => {
    const stale = log({ id: 'run-stale', sessionId: 'sess-1', actualDate: '2026-10-15', durationSeconds: 1800, distanceMeters: 5000 });
    const future = log({ id: 'run-future', sessionId: 'sess-2', actualDate: '2026-12-25', durationSeconds: 1750, distanceMeters: 5000 });
    expect(resultFor([stale, future], '2026-11-22')).toBeNull();
  });

  it('selects the consistent easy pair and ignores a pace outlier', () => {
    const consistentOne = log({ id: 'run-1', sessionId: 'sess-1', actualDate: '2026-11-20', durationSeconds: 1800, distanceMeters: 5000 });
    const consistentTwo = log({ id: 'run-2', sessionId: 'sess-2', actualDate: '2026-11-21', durationSeconds: 1750, distanceMeters: 5000 });
    const outlier = log({ id: 'run-outlier', sessionId: 'sess-3', actualDate: '2026-11-22', durationSeconds: 3000, distanceMeters: 4000 });
    const result = resultFor([consistentOne, consistentTwo, outlier], '2026-11-22');
    expect(result?.sourceLogIds).toEqual(['run-1', 'run-2']);
    expect(result?.secondsPerKm).toBe(355);
  });

  it('rejects independent runs whose paces differ beyond the tolerance', () => {
    const fast = log({ id: 'run-fast', sessionId: 'sess-1', durationSeconds: 1800, distanceMeters: 5000 });
    const slow = log({ id: 'run-slow', sessionId: 'sess-2', durationSeconds: 1200, distanceMeters: 4000 });
    expect(resultFor([fast, slow], '2026-11-22')).toBeNull();
  });

  it('requires two independent sessions for a draft pace', () => {
    const sameSession = [
      log({ id: 'run-1', sessionId: 'sess-1', actualDate: '2026-11-20', durationSeconds: 1800, distanceMeters: 5000 }),
      log({ id: 'run-2', sessionId: 'sess-1', actualDate: '2026-11-21', durationSeconds: 1750, distanceMeters: 5000 }),
    ];
    expect(resultFor(sameSession, '2026-11-22')).toBeNull();
  });

  it('rejects implausible paces outside the 3:00 to 20:00 min/km window', () => {
    const tooSlow = log({ id: 'run-too-slow', sessionId: 'sess-1', durationSeconds: 1500, distanceMeters: 1000 });
    const normal = log({ id: 'run-normal', sessionId: 'sess-2', durationSeconds: 1800, distanceMeters: 5000 });
    expect(resultFor([tooSlow, normal], '2026-11-22')).toBeNull();
    expect(RELIABLE_PACE_MIN_SECONDS_PER_KM).toBe(180);
    expect(RELIABLE_PACE_MAX_SECONDS_PER_KM).toBe(1200);
  });

  it('orders source log ids and session ids deterministically', () => {
    const result = resultFor([
      log({ id: 'run-2', sessionId: 'sess-2', actualDate: '2026-11-21', durationSeconds: 1750, distanceMeters: 5000 }),
      log({ id: 'run-1', sessionId: 'sess-1', actualDate: '2026-11-20', durationSeconds: 1800, distanceMeters: 5000 }),
    ], '2026-11-22');
    expect(result?.sourceLogIds).toEqual(['run-1', 'run-2']);
    expect(result?.sessionIds).toEqual(['sess-1', 'sess-2']);
  });

  it('updates from the newest consistent pair when older runs are still in the window', () => {
    const older = ['one', 'two'].map((name, index) => log({ id: `old-${name}`, sessionId: `old-${name}`,
      actualDate: `2026-11-${20 + index}` as `${number}-${number}-${number}`, createdAt: `2026-11-${20 + index}T12:00:00Z`,
      durationSeconds: 2400, distanceMeters: 5000 }));
    const newer = ['one', 'two'].map((name, index) => log({ id: `new-${name}`, sessionId: `new-${name}`,
      actualDate: `2026-11-${25 + index}` as `${number}-${number}-${number}`, createdAt: `2026-11-${25 + index}T12:00:00Z`,
      durationSeconds: 2100, distanceMeters: 5000 }));
    const result = resultFor([...older, ...newer], '2026-11-27');
    expect(result?.sourceLogIds).toEqual(['new-one', 'new-two']);
    expect(result?.secondsPerKm).toBe(420);
  });
});
