import {
  computeDynamicHalfMarathonProjection,
  HALF_MARATHON_KM,
  MAX_LONG_RUN_MINUTES,
  MAX_PROJECTION_WEEKS,
  PROJECTION_POLICY_VERSION,
  type DynamicHalfMarathonProjectionInput,
} from '@/domain/coaching/dynamicHalfMarathonProjection';

function input(overrides: Partial<DynamicHalfMarathonProjectionInput> = {}): DynamicHalfMarathonProjectionInput {
  return { longestMinutes: 40, paceSecondsPerKm: 300, fixedEventWeeks: null, ...overrides };
}

describe('computeDynamicHalfMarathonProjection', () => {
  it('starts from walk/run when the longest run is null or zero and projects only distance coverage', () => {
    const result = computeDynamicHalfMarathonProjection(input({ longestMinutes: null, paceSecondsPerKm: 360 }));

    expect(result.weeks.slice(0, 4).map((week) => [week.phase, week.longRunMinutes])).toEqual([
      ['walk-run', 20],
      ['walk-run', 25],
      ['walk-run', 30],
      ['walk-run', 35],
    ]);
    expect(result.distanceCoverageWeek).toBe(29);
    expect(result.status).toBe('coverage_projected');
    const coverageWeek = result.weeks[result.weeks.length - 1]!;
    expect(coverageWeek.longRunMinutes).toBe(130);
    expect(coverageWeek.longRunKilometers).toBeCloseTo((130 * 60) / 360, 6);
    expect(coverageWeek.longRunKilometers!).toBeGreaterThanOrEqual(HALF_MARATHON_KM);
    expect(result).toMatchObject({ researchOnly: true, productionEligible: false });
    expect(result.policyVersion).toBe(PROJECTION_POLICY_VERSION);
    expect(result.policyVersion).toContain('draft');
    expect(computeDynamicHalfMarathonProjection(input({ longestMinutes: 0, paceSecondsPerKm: 360 })).distanceCoverageWeek).toBe(29);
  });

  it('keeps accumulated build through cutbacks for an established runner', () => {
    const result = computeDynamicHalfMarathonProjection(input());

    expect(result.weeks.slice(0, 9).map((week) => week.longRunMinutes)).toEqual([40, 45, 50, 40, 55, 60, 65, 48, 70]);
    expect(result.weeks.slice(0, 9).map((week) => week.phase)).toEqual([
      'build', 'build', 'build', 'cutback', 'build', 'build', 'build', 'cutback', 'build',
    ]);
    expect(result.distanceCoverageWeek).toBe(19);
    expect(result.weeks[17]?.longRunKilometers).toBe(21);
    expect(result.weeks[17]!.longRunKilometers!).toBeLessThan(HALF_MARATHON_KM);
    expect(result.status).toBe('coverage_projected');
  });

  it('reports a plateau when a slow pace cannot cover the distance before the long-run cap', () => {
    const result = computeDynamicHalfMarathonProjection(input({ paceSecondsPerKm: 600, fixedEventWeeks: 12 }));

    expect(result.status).toBe('plateau');
    expect(result.distanceCoverageWeek).toBeNull();
    expect(result.weeks[result.weeks.length - 1]?.longRunMinutes).toBe(MAX_LONG_RUN_MINUTES);
    expect(result.weeks[result.weeks.length - 1]?.longRunKilometers).toBe(15);
    expect(result.weeks.length).toBeLessThan(MAX_PROJECTION_WEEKS);
    expect(result.weeks.every((week) => week.longRunMinutes <= MAX_LONG_RUN_MINUTES)).toBe(true);
    // Coverage is unknown, so the fixed date cannot be flagged as too early.
    expect(result.fixedEventBeforeCoverage).toBe(false);
  });

  it('never derives a numerical distance when pace is unknown', () => {
    const result = computeDynamicHalfMarathonProjection(input({ paceSecondsPerKm: null, fixedEventWeeks: 12 }));

    expect(result.status).toBe('pace_unknown');
    expect(result.distanceCoverageWeek).toBeNull();
    expect(result.weeks.every((week) => week.longRunKilometers === null)).toBe(true);
    expect(result.fixedEventBeforeCoverage).toBe(false);
    expect(result.reasonCodes).toEqual([]);
    expect(result.weeks.length).toBeLessThanOrEqual(MAX_PROJECTION_WEEKS);
  });

  it('flags a fixed event earlier than coverage only when both are known', () => {
    const early = computeDynamicHalfMarathonProjection(input({ fixedEventWeeks: 12 }));
    expect(early.distanceCoverageWeek).toBe(19);
    expect(early.fixedEventBeforeCoverage).toBe(true);
    expect(early.reasonCodes).toEqual(['fixed_event_before_coverage']);

    for (const fixedEventWeeks of [19, 20, null]) {
      const result = computeDynamicHalfMarathonProjection(input({ fixedEventWeeks }));
      expect(result.fixedEventBeforeCoverage).toBe(false);
      expect(result.reasonCodes).toEqual([]);
    }
  });

  it('caps the long run at 150 minutes and the projection at 80 weeks', () => {
    const capped = computeDynamicHalfMarathonProjection(input({ longestMinutes: 200, paceSecondsPerKm: 600 }));
    expect(capped.weeks).toHaveLength(1);
    expect(capped.weeks[0]?.longRunMinutes).toBe(MAX_LONG_RUN_MINUTES);
    expect(capped.status).toBe('plateau');

    const fromZero = computeDynamicHalfMarathonProjection(input({ longestMinutes: null, paceSecondsPerKm: 600 }));
    expect(fromZero.weeks.every((week) => week.longRunMinutes <= MAX_LONG_RUN_MINUTES)).toBe(true);
    expect(fromZero.weeks.length).toBeLessThanOrEqual(MAX_PROJECTION_WEEKS);
  });

  it('rejects invalid input instead of silently coercing it', () => {
    expect(() => computeDynamicHalfMarathonProjection(input({ longestMinutes: -1 }))).toThrow(/longestMinutes/);
    expect(() => computeDynamicHalfMarathonProjection(input({ longestMinutes: Number.NaN }))).toThrow(/longestMinutes/);
    expect(() => computeDynamicHalfMarathonProjection(input({ longestMinutes: Number.POSITIVE_INFINITY }))).toThrow(/longestMinutes/);
    expect(() => computeDynamicHalfMarathonProjection(input({ paceSecondsPerKm: 0 }))).toThrow(/paceSecondsPerKm/);
    expect(() => computeDynamicHalfMarathonProjection(input({ paceSecondsPerKm: -30 }))).toThrow(/paceSecondsPerKm/);
    expect(() => computeDynamicHalfMarathonProjection(input({ fixedEventWeeks: 0 }))).toThrow(/fixedEventWeeks/);
    expect(() => computeDynamicHalfMarathonProjection(input({ fixedEventWeeks: 2.5 }))).toThrow(/fixedEventWeeks/);
    expect(() => computeDynamicHalfMarathonProjection(input({ fixedEventWeeks: Number.NaN }))).toThrow(/fixedEventWeeks/);
    expect(() => computeDynamicHalfMarathonProjection('bad input' as never)).toThrow(/projection input/);
  });
});
