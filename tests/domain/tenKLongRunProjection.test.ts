import {
  computeTenKLongRunProjection,
  FALLBACK_EASY_PACE_SECONDS_PER_KM,
  MAX_PROJECTION_WEEKS,
  PROJECTION_POLICY_VERSION,
  TEN_K_KM,
  tenKLongRunProjectionPolicy,
  type TenKLongRunProjectionInput,
} from '@/domain/coaching/tenKLongRunProjection';

function input(overrides: Partial<TenKLongRunProjectionInput> = {}): TenKLongRunProjectionInput {
  return { recentLongestSessionMinutes: 50, ...overrides };
}

function sequence(result: ReturnType<typeof computeTenKLongRunProjection>) {
  return result.weeks.map((week) => [week.phase, week.longRunMinutes] as const);
}

describe('computeTenKLongRunProjection', () => {
  it('uses 480 sec/km strictly as a fallback when measured easy pace is absent', () => {
    for (const easyPaceSecondsPerKm of [null, undefined]) {
      const result = computeTenKLongRunProjection(input({ easyPaceSecondsPerKm }));
      expect(result.paceSource).toBe('projection_fallback_480');
      expect(result.paceSecondsPerKm).toBe(FALLBACK_EASY_PACE_SECONDS_PER_KM);
      expect(result.paceSecondsPerKm).toBe(480);
      expect(result.targetKm).toBe(TEN_K_KM);
      expect(result.targetMinutes).toBe(10 * (480 / 60));
      expect(result.assumptions).toContain('easy_pace_absent_480_seconds_per_km_used_strictly_as_projection_fallback');
      expect(result.assumptions).not.toContain('target_duration_from_available_easy_pace');
    }
    // Omitting the field entirely is also "absent".
    expect(computeTenKLongRunProjection({ recentLongestSessionMinutes: 50 }).paceSource).toBe('projection_fallback_480');
  });

  it('derives the 10 km duration target from an available easy pace and exposes its source', () => {
    const result = computeTenKLongRunProjection(input({
      recentLongestSessionMinutes: 40,
      easyPaceSecondsPerKm: 360,
    }));

    expect(result.paceSource).toBe('available_easy_pace');
    expect(result.paceSecondsPerKm).toBe(360);
    expect(result.targetMinutes).toBe(60);
    expect(result.assumptions).toContain('target_duration_from_available_easy_pace');
    expect(result.assumptions).not.toContain('easy_pace_absent_480_seconds_per_km_used_strictly_as_projection_fallback');
    expect(result.targetReachedWeek).toBe(9);
  });

  it('compounds every build peak by 8% from the previous build peak, including after recovery', () => {
    const result = computeTenKLongRunProjection(input());
    const builds = result.weeks.filter((week) => week.phase === 'build').map((week) => week.longRunMinutes!);

    expect(result.weeks[0]).toEqual({ week: 1, phase: 'build', longRunMinutes: 50 });
    expect(builds).toEqual([50, 54, 58, 63, 68, 73, 79, 86]);
    // Displayed minutes may round, but the underlying peaks keep growing:
    // build week n shows round(50 * 1.08^(n-1)), whatever fell in between.
    builds.forEach((minutes, index) => {
      const unroundedPeak = 50 * 1.08 ** index;
      expect(minutes).toBe(Math.round(unroundedPeak));
      if (index > 0) expect(minutes).toBeGreaterThanOrEqual(builds[index - 1]!);
    });
    // No one-minute guard: even a tiny baseline compounds by exactly 8%.
    const tiny = computeTenKLongRunProjection(input({ recentLongestSessionMinutes: 2 }));
    expect(tiny.weeks[1]!.longRunMinutes).toBe(2);
    expect(tiny.weeks[1]!.longRunMinutes).toBe(Math.round(2 * 1.08));
  });

  it('makes every fourth pre-taper week an 80% recovery without interrupting peak growth', () => {
    const result = computeTenKLongRunProjection(input());

    expect(sequence(result)).toEqual([
      ['build', 50],
      ['build', 54],
      ['build', 58],
      ['recovery', 47],
      ['build', 63],
      ['build', 68],
      ['build', 73],
      ['recovery', 59],
      ['build', 79],
      ['build', 86],
      ['taper', 64],
      ['event', null],
    ]);
    expect(result.weeks.filter((week) => week.phase === 'recovery').map((week) => [week.week, week.longRunMinutes]))
      .toEqual([[4, 47], [8, 59]]);
    // Recovery reduces only its own display; week 5 and 9 resume the higher peak.
    expect(result.weeks[3]!.longRunMinutes).toBe(Math.round(50 * 1.08 ** 2 * 0.8));
    expect(result.weeks[4]!.longRunMinutes).toBe(Math.round(50 * 1.08 ** 3));
    expect(result.weeks[7]!.longRunMinutes).toBe(Math.round(50 * 1.08 ** 5 * 0.8));
    expect(result.weeks[8]!.longRunMinutes).toBe(Math.round(50 * 1.08 ** 6));
  });

  it('adds one 75% taper after the first unrounded target peak, then a null goal-event week', () => {
    const result = computeTenKLongRunProjection(input());
    const weeks = result.weeks;
    const taper = weeks[weeks.length - 2]!;
    const event = weeks[weeks.length - 1]!;

    // The unrounded peak (85.69...) crosses 80 first; 86 is just its display.
    expect(50 * 1.08 ** 6).toBeLessThan(result.targetMinutes);
    expect(50 * 1.08 ** 7).toBeGreaterThanOrEqual(result.targetMinutes);
    expect(result.peakLongRunMinutes).toBe(86);
    expect(result.targetReachedWeek).toBe(10);
    expect(weeks.filter((week) => week.phase === 'taper')).toHaveLength(1);
    expect(weeks.filter((week) => week.phase === 'event')).toHaveLength(1);
    expect(taper).toEqual({ week: 11, phase: 'taper', longRunMinutes: Math.round(50 * 1.08 ** 7 * 0.75) });
    expect(taper.longRunMinutes).toBe(64);
    expect(event).toEqual({ week: 12, phase: 'event', longRunMinutes: null });
    expect(weeks.slice(0, -1).every((week) => typeof week.longRunMinutes === 'number')).toBe(true);
    expect(weeks.every((week, index) => week.week === index + 1)).toBe(true);
    expect(result.estimatedWeeks).toBe(weeks.length);
    expect(result.estimatedWeeks).toBe(12);
  });

  it('tapers immediately when the positive baseline already meets the target', () => {
    const result = computeTenKLongRunProjection(input({ recentLongestSessionMinutes: 80 }));

    expect(sequence(result)).toEqual([['build', 80], ['taper', 60], ['event', null]]);
    expect(result.targetReachedWeek).toBe(1);
    expect(result.estimatedWeeks).toBe(3);
  });

  it('holds the reached peak for a later fixed event, with recovery and one taper week', () => {
    const result = computeTenKLongRunProjection({ recentLongestSessionMinutes: 50, scheduledWeeks: 16 });
    expect(result.estimatedWeeks).toBe(16);
    expect(result.targetReachedWeek).toBe(10);
    expect(result.weeks.slice(10).map((week) => [week.phase, week.longRunMinutes])).toEqual([
      ['maintenance', 86], ['recovery', 69], ['maintenance', 86], ['maintenance', 86], ['taper', 64], ['event', null],
    ]);
    expect(() => computeTenKLongRunProjection({ recentLongestSessionMinutes: 50, scheduledWeeks: 11 })).toThrow(/scheduledWeeks/);
  });

  it('stays bounded for a tiny baseline and a very slow measured pace', () => {
    const result = computeTenKLongRunProjection(input({
      recentLongestSessionMinutes: 1,
      easyPaceSecondsPerKm: 1800,
    }));

    expect(result.targetMinutes).toBe(300);
    expect(result.weeks.length).toBeLessThanOrEqual(MAX_PROJECTION_WEEKS);
    expect(result.weeks.at(-1)).toEqual({ week: result.estimatedWeeks, phase: 'event', longRunMinutes: null });
  });

  it.each([null, undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY, '40'])(
    'rejects a missing or nonpositive longest baseline (%p) instead of inventing one',
    (value) => {
      expect(() => computeTenKLongRunProjection(input({ recentLongestSessionMinutes: value as number })))
        .toThrow(/recentLongestSessionMinutes/);
    },
  );

  it.each([0, -30, Number.NaN, Number.POSITIVE_INFINITY, '300'])(
    'rejects an invalid measured easy pace (%p) rather than treating it as absent',
    (value) => {
      expect(() => computeTenKLongRunProjection(input({ easyPaceSecondsPerKm: value as number })))
        .toThrow(/easyPaceSecondsPerKm/);
    },
  );

  it('rejects a missing input object', () => {
    expect(() => computeTenKLongRunProjection(null as never)).toThrow(/projection input/);
  });

  it('remains a draft, release-blocked, deterministic projection', () => {
    const request = input();
    const before = JSON.stringify(request);
    const result = computeTenKLongRunProjection(request);

    expect(result).toMatchObject({
      reviewStatus: 'draft',
      releaseBlocked: true,
      draftOnly: true,
      notForProduction: true,
      researchOnly: true,
      productionEligible: false,
    });
    expect(result.policyVersion).toBe(PROJECTION_POLICY_VERSION);
    expect(result.policyVersion).toContain('draft');
    expect(tenKLongRunProjectionPolicy.releaseBlocked).toBe(true);
    expect(Object.isFrozen(tenKLongRunProjectionPolicy)).toBe(true);
    expect(computeTenKLongRunProjection(request)).toEqual(result);
    expect(JSON.stringify(request)).toBe(before);
  });
});
