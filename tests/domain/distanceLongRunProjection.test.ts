import { projectDistanceLongRuns } from '@/domain/coaching/distanceLongRunProjection';

describe('distance long-run projection', () => {
  it('starts from a conservative duration between comfortable running and longest session when requested', () => {
    const example = projectDistanceLongRuns({ goalDistanceMeters: 21_097.5, observedLongestRunMinutes: 60,
      comfortableRunMinutes: 30, easyPaceSecondsPerKm: 480 });
    expect(example.baselineMinutes).toBe(38);
    expect(example.baselineSource).toBe('comfort_longest_blend');
    expect(example.weeks[0]?.longRunMinutes).toBe(38);
    const wideGap = projectDistanceLongRuns({ goalDistanceMeters: 21_097.5, observedLongestRunMinutes: 200,
      comfortableRunMinutes: 60, easyPaceSecondsPerKm: 480 });
    expect(wideGap.baselineMinutes).toBe(75);
    expect(wideGap.weeks[0]?.longRunMinutes).toBe(75);
    expect(wideGap.weeks[0]?.longRunMinutes).toBeLessThan(200);
  });

  it('does not exceed the longest session when the answers disagree', () => {
    const result = projectDistanceLongRuns({ goalDistanceMeters: 10_000, observedLongestRunMinutes: 30,
      comfortableRunMinutes: 60, easyPaceSecondsPerKm: 480 });
    expect(result.baselineMinutes).toBe(30);
  });
  it('uses the 20-minute prescribed run/walk and 8:00 projection fallback without inventing history', () => {
    const result = projectDistanceLongRuns({ goalDistanceMeters: 5_000, observedLongestRunMinutes: null, easyPaceSecondsPerKm: null });
    expect(result.targetMinutes).toBe(40);
    expect(result.baselineSource).toBe('prescribed_run_walk');
    expect(result.paceSource).toBe('projection_fallback');
    expect(result.weeks[0]).toEqual({ week: 1, phase: 'build', longRunMinutes: 20 });
    expect(result.weeks.at(-1)?.phase).toBe('event');
    expect(result.releaseBlocked).toBe(true);
  });

  it.each([5_000, 10_000, 21_097.5, 42_195] as const)('reaches the full %s m duration target at observed pace', (distance) => {
    const result = projectDistanceLongRuns({ goalDistanceMeters: distance, observedLongestRunMinutes: 20, easyPaceSecondsPerKm: 420 });
    expect(result.targetMinutes).toBeCloseTo(distance * 420 / 60_000);
    const peak = 20 * 1.08 ** (result.weeks.filter((week) => week.phase === 'build').length - 1);
    expect(peak).toBeGreaterThanOrEqual(result.targetMinutes);
    expect(result.weeks[result.targetReachedWeek - 1]?.phase).toBe('build');
    expect(result.weeks.at(-2)?.phase).toBe('taper');
    expect(result.weeks.at(-1)).toEqual({ week: result.estimatedWeeks, phase: 'event', longRunMinutes: null });
  });

  it('delays the build for a later fixed event instead of repeating full-distance runs', () => {
    const result = projectDistanceLongRuns({ goalDistanceMeters: 10_000, observedLongestRunMinutes: 50, easyPaceSecondsPerKm: null, scheduledWeeks: 16 });
    expect(result.weeks.map((week) => week.longRunMinutes)).toEqual([50, 50, 50, 40, 50, 54, 58, 47, 63, 68, 73, 59, 79, 86, 64, null]);
    expect(result.weeks[0]?.phase).toBe('maintenance');
    expect(result.weeks[11]?.phase).toBe('recovery');
    expect(() => projectDistanceLongRuns({ goalDistanceMeters: 10_000, observedLongestRunMinutes: 50, easyPaceSecondsPerKm: null, scheduledWeeks: 11 })).toThrow(/lead time/);
  });

  it('changes the provisional week count only when the input pace changes', () => {
    const input = { goalDistanceMeters: 21_097.5 as const, observedLongestRunMinutes: 40 };
    const first = projectDistanceLongRuns({ ...input, easyPaceSecondsPerKm: 480 });
    const later = projectDistanceLongRuns({ ...input, easyPaceSecondsPerKm: 420 });
    expect(later.estimatedWeeks).toBeLessThan(first.estimatedWeeks);
    expect(projectDistanceLongRuns({ ...input, easyPaceSecondsPerKm: 480 })).toEqual(first);
  });

  it('rejects invalid goals, pace, baseline, and horizons', () => {
    const base = { goalDistanceMeters: 5_000 as const, observedLongestRunMinutes: 20, easyPaceSecondsPerKm: 480 };
    expect(() => projectDistanceLongRuns({ ...base, goalDistanceMeters: 123 as never })).toThrow(/goal/);
    expect(() => projectDistanceLongRuns({ ...base, observedLongestRunMinutes: 0 })).toThrow(/longest/);
    expect(() => projectDistanceLongRuns({ ...base, easyPaceSecondsPerKm: 0 })).toThrow(/pace/);
    expect(() => projectDistanceLongRuns({ ...base, scheduledWeeks: 401 })).toThrow(/scheduled/);
  });
});
