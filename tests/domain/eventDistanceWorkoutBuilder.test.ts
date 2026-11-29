import { buildDraftEventDistanceWorkout, type DraftEventDistanceWorkoutInput } from '@/domain/coaching/eventDistanceWorkoutBuilder';
import { buildNorwegian4x4 } from '@/domain/coaching/structuredQualityWorkouts';
import type { PacePrescription, PaceRange } from '@/domain/coaching/coachingEngineContracts';
import { durationSeconds, type PolicyWorkout } from '@/domain/planning/multiDistancePolicy';

const EASY_RANGE: PaceRange = { label: 'easy', description: null, minSecondsPerKm: 360, maxSecondsPerKm: 390 };
const STEADY_RANGE: PaceRange = { label: 'steady', description: null, minSecondsPerKm: 320, maxSecondsPerKm: 340 };
const THRESHOLD_RANGE: PaceRange = { label: 'threshold', description: null, minSecondsPerKm: 300, maxSecondsPerKm: 315 };
const INTERVAL_RANGE: PaceRange = { label: 'interval', description: null, minSecondsPerKm: 280, maxSecondsPerKm: 295 };
const GOAL_RANGE: PaceRange = { label: 'goal', description: null, minSecondsPerKm: 290, maxSecondsPerKm: 310 };

function prescription(overrides: Partial<PacePrescription> = {}): PacePrescription {
  return {
    state: 'calibrated',
    policyVersion: 'test-pace.v1',
    reviewStatus: 'draft',
    releaseBlocked: true,
    draftOnly: true,
    notForProduction: true,
    benchmarkSecondsPerKm: 300,
    paceRanges: [EASY_RANGE, STEADY_RANGE, THRESHOLD_RANGE, INTERVAL_RANGE],
    calibration: {
      state: 'calibrated',
      reasonCodes: ['calibrated_from_recent_performance'],
      source: 'performance',
      performanceDate: '2026-11-01',
      ageDays: 10,
      policyVersion: 'test-pace.v1',
      reviewStatus: 'draft',
      releaseBlocked: true,
    },
    goalPaceSecondsPerKm: null,
    reasonCodes: [],
    goalPaceRange: null,
    ...overrides,
  };
}

function uncalibratedPrescription(overrides: Partial<PacePrescription> = {}): PacePrescription {
  return prescription({
    state: 'unavailable',
    benchmarkSecondsPerKm: null,
    paceRanges: [],
    calibration: {
      state: 'unavailable',
      reasonCodes: ['performance_measurement_missing'],
      source: 'none',
      performanceDate: null,
      ageDays: null,
      policyVersion: 'test-pace.v1',
      reviewStatus: 'draft',
      releaseBlocked: true,
    },
    ...overrides,
  });
}

function input(overrides: Partial<DraftEventDistanceWorkoutInput> = {}): DraftEventDistanceWorkoutInput {
  const merged = {
    slot: 'quality',
    role: 'quality' as const,
    phase: 'build',
    purpose: 'Test workout',
    requirement: 'required' as const,
    durationMinutes: 60,
    eventDistanceMeters: null,
    qualityType: 'none' as const,
    pacePrescription: prescription(),
    ...overrides,
  };
  // Role-aware qualityType default: quality needs a real quality type; other roles require none.
  const qualityType = overrides.qualityType === undefined
    ? (merged.role === 'quality' ? 'controlled_quality' : 'none')
    : merged.qualityType;
  return { ...merged, qualityType };
}

function eventInput(overrides: Partial<DraftEventDistanceWorkoutInput> = {}): DraftEventDistanceWorkoutInput {
  return input({
    slot: 'event',
    role: 'event',
    phase: 'event',
    purpose: 'Race day',
    durationMinutes: null,
    eventDistanceMeters: 10_000,
    ...overrides,
  });
}

describe('buildDraftEventDistanceWorkout - event role', () => {
  it('requires positive event distance and emits a single event step', () => {
    const workout = buildDraftEventDistanceWorkout(eventInput({ eventDistanceMeters: 42_195 }));
    expect(workout.target).toEqual({ kind: 'distance_meters', value: 42_195 });
    expect(workout.steps).toHaveLength(1);
    expect(workout.steps[0]!.kind).toBe('event');
    expect(workout.steps[0]!.target).toEqual({ kind: 'distance_meters', value: 42_195 });
    expect(workout.steps[0]!.repeats).toBe(1);
    expect(durationSeconds(workout.steps)).toBeNull();
  });

  it('attaches goalPaceRange only - no calibrated training ranges leak onto events', () => {
    const workout = buildDraftEventDistanceWorkout(eventInput({
      pacePrescription: prescription({ goalPaceRange: GOAL_RANGE }),
    }));
    const step = workout.steps[0]!;
    expect(step.paceRange).toEqual(GOAL_RANGE);
    expect(step.paceRange?.label).toBe('goal');
    // Nothing else numeric is attached.
    expect(Object.keys(step).sort()).toEqual(['effort', 'instruction', 'kind', 'paceRange', 'purpose', 'repeats', 'target'].sort());
  });

  it('goal-only isolation: goal_pace_only prescription still gives event its goal range while training ranges stay empty', () => {
    const goalOnly = uncalibratedPrescription({ state: 'goal_pace_only', goalPaceRange: GOAL_RANGE, goalPaceSecondsPerKm: 300 });
    const event = buildDraftEventDistanceWorkout(eventInput({ pacePrescription: goalOnly }));
    expect(event.steps[0]!.paceRange).toEqual(GOAL_RANGE);

    // Same prescription on a non-event role is effort-only: goalPaceRange is event-only.
    const easy = buildDraftEventDistanceWorkout(input({ role: 'easy', slot: 'easy', durationMinutes: 30, pacePrescription: goalOnly }));
    expect(easy.steps[0]!.paceRange).toBeUndefined();
    const steady = buildDraftEventDistanceWorkout(input({ role: 'quality', qualityType: 'controlled_steady', pacePrescription: goalOnly }));
    expect(steady.steps[0]!.paceRange).toBeUndefined();
  });

  it('goal-only isolation: calibrated prescription without goalPaceRange yields an effort-only event', () => {
    const workout = buildDraftEventDistanceWorkout(eventInput({ pacePrescription: prescription({ goalPaceRange: null }) }));
    expect(workout.steps[0]!.paceRange).toBeUndefined();
    expect(workout.steps[0]!.effort).not.toBeNull();
    // Calibrated training ranges never substitute for goalPaceRange on events.
    expect(workout.steps[0]!.paceRange?.label).not.toBe('easy');
  });

  it('is protected', () => {
    expect(buildDraftEventDistanceWorkout(eventInput()).protected).toBe(true);
  });
});

describe('buildDraftEventDistanceWorkout - easy and long roles', () => {
  it.each(['easy', 'long'] as const)('%s requires positive duration and uses calibrated easy range', (role) => {
    const workout = buildDraftEventDistanceWorkout(input({ role, slot: role, durationMinutes: 45 }));
    expect(workout.target).toEqual({ kind: 'duration_seconds', value: 45 * 60 });
    expect(workout.steps).toHaveLength(1);
    expect(workout.steps[0]!.kind).toBe('work');
    expect(workout.steps[0]!.target).toEqual({ kind: 'duration_seconds', value: 45 * 60 });
    expect(workout.steps[0]!.paceRange).toEqual(EASY_RANGE);
    expect(durationSeconds(workout.steps)).toBe(workout.target.kind === 'duration_seconds' ? workout.target.value : null);
  });

  it('protects long runs but not easy runs', () => {
    expect(buildDraftEventDistanceWorkout(input({ role: 'long', slot: 'long', durationMinutes: 60 })).protected).toBe(true);
    expect(buildDraftEventDistanceWorkout(input({ role: 'easy', slot: 'easy', durationMinutes: 30 })).protected).toBe(false);
  });

  it('uncalibrated prescription means effort-only easy pacing', () => {
    const workout = buildDraftEventDistanceWorkout(input({ role: 'easy', slot: 'easy', durationMinutes: 30, pacePrescription: uncalibratedPrescription() }));
    expect(workout.steps[0]!.paceRange).toBeUndefined();
    expect(workout.steps[0]!.effort).not.toBeNull();
  });

  it('calibrated without an easy range means effort-only easy pacing', () => {
    const workout = buildDraftEventDistanceWorkout(input({ role: 'long', slot: 'long', durationMinutes: 60, pacePrescription: prescription({ paceRanges: [STEADY_RANGE, THRESHOLD_RANGE] }) }));
    expect(workout.steps[0]!.paceRange).toBeUndefined();
  });

  it('uses lower-confidence estimated aggregate ranges for training steps', () => {
    const estimated = prescription({
      state: 'estimated',
      calibration: { ...prescription().calibration, state: 'estimated', source: 'onboarding_aggregate', confidence: 'estimated' },
    });
    const easy = buildDraftEventDistanceWorkout(input({ role: 'easy', slot: 'easy', durationMinutes: 30, pacePrescription: estimated }));
    const long = buildDraftEventDistanceWorkout(input({ role: 'long', slot: 'long', durationMinutes: 45, pacePrescription: estimated }));
    expect(easy.steps[0]!.paceRange).toEqual(EASY_RANGE);
    expect(long.steps[0]!.paceRange).toEqual(EASY_RANGE);
  });
});

describe('buildDraftEventDistanceWorkout - quality types', () => {
  it('controlled steady maps the steady range', () => {
    const workout = buildDraftEventDistanceWorkout(input({ qualityType: 'controlled_steady', durationMinutes: 40 }));
    expect(workout.steps[0]!.paceRange).toEqual(STEADY_RANGE);
    expect(workout.steps[0]!.paceRange?.label).toBe('steady');
    expect(workout.target).toEqual({ kind: 'duration_seconds', value: 40 * 60 });
    expect(workout.protected).toBe(false);
  });

  it('controlled quality maps the threshold range', () => {
    const workout = buildDraftEventDistanceWorkout(input({ qualityType: 'controlled_quality', durationMinutes: 50 }));
    expect(workout.steps[0]!.paceRange).toEqual(THRESHOLD_RANGE);
    expect(workout.steps[0]!.paceRange?.label).toBe('threshold');
  });

  it('controlled steady/quality uncalibrated means effort-only', () => {
    for (const qualityType of ['controlled_steady', 'controlled_quality'] as const) {
      const workout = buildDraftEventDistanceWorkout(input({ qualityType, pacePrescription: uncalibratedPrescription() }));
      expect(workout.steps[0]!.paceRange).toBeUndefined();
      expect(workout.steps[0]!.effort).not.toBeNull();
    }
  });

  it('role quality with qualityType none throws', () => {
    expect(() => buildDraftEventDistanceWorkout(input({ qualityType: 'none' }))).toThrow();
  });

  describe('norwegian_4x4', () => {
    it('maps exact buildNorwegian4x4 steps and pace ranges; exact 2700 seconds; 4 work / 3 recovery', () => {
      const pacePrescription = prescription();
      const source = buildNorwegian4x4(pacePrescription);
      const workout = buildDraftEventDistanceWorkout(input({ qualityType: 'norwegian_4x4', durationMinutes: null, pacePrescription }));

      // Exact 2700 seconds.
      expect(workout.target).toEqual({ kind: 'duration_seconds', value: 2700 });
      expect(source.totalSeconds).toBe(2700);
      expect(durationSeconds(workout.steps)).toBe(2700);
      const total = workout.steps.reduce((sum, s) => sum + (s.target.kind === 'duration_seconds' ? s.target.value * s.repeats : 0), 0);
      expect(total).toBe(2700);

      // Exact step sequence: kinds, durations, order.
      expect(workout.steps.map((s) => s.kind)).toEqual(['warmup', 'work', 'recovery', 'work', 'recovery', 'work', 'recovery', 'work', 'cooldown']);
      expect(workout.steps.map((s) => s.target.kind === 'duration_seconds' ? s.target.value : null)).toEqual([600, 240, 180, 240, 180, 240, 180, 240, 600]);
      expect(workout.steps.every((s) => s.repeats === 1)).toBe(true);

      // 4 work / 3 recovery.
      expect(workout.steps.filter((s) => s.kind === 'work')).toHaveLength(4);
      expect(workout.steps.filter((s) => s.kind === 'recovery')).toHaveLength(3);
      expect(workout.steps.filter((s) => s.kind === 'work').every((s) => s.target.kind === 'duration_seconds' && s.target.value === 240)).toBe(true);
      expect(workout.steps.filter((s) => s.kind === 'recovery').every((s) => s.target.kind === 'duration_seconds' && s.target.value === 180)).toBe(true);

      // Exact mapping against buildNorwegian4x4 source output.
      expect(workout.steps.length).toBe(source.steps.length);
      for (const [index, sourceStep] of source.steps.entries()) {
        const mapped = workout.steps[index]!;
        expect(mapped.kind).toBe(sourceStep.kind);
        expect(mapped.instruction).toBe(sourceStep.label);
        expect(mapped.effort).toBe(sourceStep.effortCue);
        expect(mapped.repeats).toBe(sourceStep.repeats);
        expect(mapped.target).toEqual({ kind: 'duration_seconds', value: sourceStep.durationSeconds });
        expect(mapped.paceRange ?? null).toEqual(sourceStep.paceRange);
      }

      // Pace mappings: work = interval range, recovery = easy range, warmup/cooldown none.
      const workSteps = workout.steps.filter((s) => s.kind === 'work');
      const recoverySteps = workout.steps.filter((s) => s.kind === 'recovery');
      expect(workSteps.every((s) => JSON.stringify(s.paceRange) === JSON.stringify(INTERVAL_RANGE))).toBe(true);
      expect(recoverySteps.every((s) => JSON.stringify(s.paceRange) === JSON.stringify(EASY_RANGE))).toBe(true);
      expect(workout.steps.filter((s) => s.kind === 'warmup' || s.kind === 'cooldown').every((s) => s.paceRange === undefined)).toBe(true);
    });

    it('exact pace mappings match buildNorwegian4x4 paceRanges labels', () => {
      const pacePrescription = prescription();
      const source = buildNorwegian4x4(pacePrescription);
      const workout = buildDraftEventDistanceWorkout(input({ qualityType: 'norwegian_4x4', durationMinutes: null, pacePrescription }));
      const sourceWork = source.steps.filter((s) => s.kind === 'work');
      const sourceRecovery = source.steps.filter((s) => s.kind === 'recovery');
      expect(sourceWork.every((s) => s.paceRange?.label === 'interval')).toBe(true);
      expect(sourceRecovery.every((s) => s.paceRange?.label === 'easy')).toBe(true);
      expect(workout.steps.filter((s) => s.kind === 'work').every((s) => s.paceRange?.label === 'interval')).toBe(true);
      expect(workout.steps.filter((s) => s.kind === 'recovery').every((s) => s.paceRange?.label === 'easy')).toBe(true);
    });

    it('uncalibrated Norwegian is effort-only but keeps exact structure', () => {
      const pacePrescription = uncalibratedPrescription();
      const source = buildNorwegian4x4(pacePrescription);
      const workout = buildDraftEventDistanceWorkout(input({ qualityType: 'norwegian_4x4', durationMinutes: null, pacePrescription }));
      expect(workout.target).toEqual({ kind: 'duration_seconds', value: 2700 });
      expect(workout.steps.filter((s) => s.kind === 'work')).toHaveLength(4);
      expect(workout.steps.filter((s) => s.kind === 'recovery')).toHaveLength(3);
      expect(workout.steps.every((s) => s.paceRange === undefined)).toBe(true);
      expect(workout.steps.every((s) => s.effort !== null)).toBe(true);
      expect(workout.steps.map((s) => s.effort)).toEqual(source.steps.map((s) => s.effortCue));
    });
  });
});

describe('buildDraftEventDistanceWorkout - requirement', () => {
  it('passes requirement through', () => {
    expect(buildDraftEventDistanceWorkout(input({ requirement: 'required' })).requirement).toBe('required');
    expect(buildDraftEventDistanceWorkout(input({ requirement: 'recommended' })).requirement).toBe('recommended');
    expect(buildDraftEventDistanceWorkout(eventInput({ requirement: 'recommended' })).requirement).toBe('recommended');
    expect(buildDraftEventDistanceWorkout(input({ qualityType: 'norwegian_4x4', durationMinutes: null, requirement: 'recommended' })).requirement).toBe('recommended');
  });

  it('throws on invalid requirement', () => {
    expect(() => buildDraftEventDistanceWorkout(input({ requirement: 'optional' as never }))).toThrow();
    expect(() => buildDraftEventDistanceWorkout(input({ requirement: '' as never }))).toThrow();
    expect(() => buildDraftEventDistanceWorkout(input({ requirement: null as never }))).toThrow();
  });
});

describe('buildDraftEventDistanceWorkout - passthrough fields', () => {
  it('preserves slot, role, phase, purpose', () => {
    const workout = buildDraftEventDistanceWorkout(input({ slot: 'q1', role: 'quality', phase: 'peak', purpose: 'Sharpen' }));
    expect(workout.slot).toBe('q1');
    expect(workout.role).toBe('quality');
    expect(workout.phase).toBe('peak');
    expect(workout.purpose).toBe('Sharpen');
  });
});

describe('buildDraftEventDistanceWorkout - invalid input throws', () => {
  const bad = (overrides: Partial<DraftEventDistanceWorkoutInput>) => () => buildDraftEventDistanceWorkout(input(overrides));

  it('throws on invalid role', () => {
    expect(bad({ role: 'recovery' as never })).toThrow();
    expect(bad({ role: '' as never })).toThrow();
    expect(bad({ role: null as never })).toThrow();
    expect(bad({ role: undefined as never })).toThrow();
  });

  it('throws on invalid qualityType', () => {
    expect(bad({ qualityType: 'tempo' as never })).toThrow();
    expect(bad({ qualityType: '' as never })).toThrow();
    expect(bad({ qualityType: null as never })).toThrow();
  });

  it('throws on non-positive / non-finite durationMinutes', () => {
    for (const durationMinutes of [0, -1, -30, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(bad({ durationMinutes })).toThrow();
      expect(bad({ role: 'easy', slot: 'easy', durationMinutes })).toThrow();
      expect(bad({ role: 'long', slot: 'long', durationMinutes })).toThrow();
      expect(bad({ qualityType: 'controlled_steady', durationMinutes })).toThrow();
      expect(bad({ qualityType: 'controlled_quality', durationMinutes })).toThrow();
    }
    expect(bad({ durationMinutes: '60' as never })).toThrow();
  });

  it('throws on missing duration for timed roles', () => {
    expect(bad({ durationMinutes: null })).toThrow(); // quality non-norwegian
    expect(bad({ role: 'easy', slot: 'easy', durationMinutes: null })).toThrow();
    expect(bad({ role: 'long', slot: 'long', durationMinutes: null })).toThrow();
    expect(bad({ qualityType: 'controlled_steady', durationMinutes: null })).toThrow();
    expect(bad({ qualityType: 'controlled_quality', durationMinutes: null })).toThrow();
  });

  it('throws on non-positive / non-finite eventDistanceMeters', () => {
    for (const eventDistanceMeters of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => buildDraftEventDistanceWorkout(eventInput({ eventDistanceMeters }))).toThrow();
      expect(bad({ eventDistanceMeters })).toThrow(); // invalid even when not required
    }
    expect(() => buildDraftEventDistanceWorkout(eventInput({ eventDistanceMeters: '10000' as never }))).toThrow();
  });

  it('throws on event role without positive event distance', () => {
    expect(() => buildDraftEventDistanceWorkout(eventInput({ eventDistanceMeters: null }))).toThrow();
    expect(() => buildDraftEventDistanceWorkout(eventInput({ eventDistanceMeters: 0 }))).toThrow();
  });

  it('throws on empty slot / phase / purpose', () => {
    expect(bad({ slot: '' })).toThrow();
    expect(bad({ slot: '   ' })).toThrow();
    expect(bad({ phase: '' })).toThrow();
    expect(bad({ purpose: '' })).toThrow();
  });

  it('throws on invalid pacePrescription', () => {
    expect(bad({ pacePrescription: null as never })).toThrow();
    expect(bad({ pacePrescription: undefined as never })).toThrow();
    expect(bad({ pacePrescription: { ...prescription(), state: 'nope' } as never })).toThrow();
    expect(bad({ pacePrescription: { ...prescription(), paceRanges: null } as never })).toThrow();
  });

  it('throws on invalid pace range contents when a range would be attached', () => {
    const invalidRange = { label: 'easy', description: null, minSecondsPerKm: -1, maxSecondsPerKm: 300 } as PaceRange;
    expect(bad({ role: 'easy', slot: 'easy', durationMinutes: 30, pacePrescription: prescription({ paceRanges: [invalidRange] }) })).toThrow();
    const reversed = { label: 'easy', description: null, minSecondsPerKm: 400, maxSecondsPerKm: 300 } as PaceRange;
    expect(bad({ role: 'easy', slot: 'easy', durationMinutes: 30, pacePrescription: prescription({ paceRanges: [reversed] }) })).toThrow();
    expect(() => buildDraftEventDistanceWorkout(eventInput({ pacePrescription: prescription({ goalPaceRange: reversed }) }))).toThrow();
  });
});

describe('buildDraftEventDistanceWorkout - role / qualityType consistency', () => {
  it('role quality with qualityType none throws', () => {
    expect(() => buildDraftEventDistanceWorkout(input({ role: 'quality', qualityType: 'none' }))).toThrow();
  });

  it.each(['easy', 'long', 'event'] as const)('%s requires qualityType none', (role) => {
    for (const qualityType of ['norwegian_4x4', 'controlled_quality', 'controlled_steady'] as const) {
      const base: Partial<DraftEventDistanceWorkoutInput> = role === 'event'
        ? { role, slot: role, phase: 'event', purpose: 'Race day', durationMinutes: null, eventDistanceMeters: 10_000, qualityType }
        : { role, slot: role, durationMinutes: 30, qualityType };
      expect(() => buildDraftEventDistanceWorkout(input(base))).toThrow();
    }
  });

  it('norwegian_4x4 requires durationMinutes null', () => {
    expect(() => buildDraftEventDistanceWorkout(input({ qualityType: 'norwegian_4x4', durationMinutes: null }))).not.toThrow();
    for (const durationMinutes of [0.5, 1, 30, 45, 60]) {
      expect(() => buildDraftEventDistanceWorkout(input({ qualityType: 'norwegian_4x4', durationMinutes }))).toThrow();
    }
  });

  it.each(['controlled_quality', 'controlled_steady'] as const)('non-Norwegian quality %s requires positive duration', (qualityType) => {
    expect(() => buildDraftEventDistanceWorkout(input({ qualityType, durationMinutes: null }))).toThrow();
    expect(() => buildDraftEventDistanceWorkout(input({ qualityType, durationMinutes: 0 }))).toThrow();
    expect(() => buildDraftEventDistanceWorkout(input({ qualityType, durationMinutes: -5 }))).toThrow();
    expect(() => buildDraftEventDistanceWorkout(input({ qualityType, durationMinutes: 45 }))).not.toThrow();
  });
});

describe('buildDraftEventDistanceWorkout - self-consistency', () => {
  it('produces duration targets matching total step seconds for timed workouts', () => {
    const cases: DraftEventDistanceWorkoutInput[] = [
      input({ role: 'easy', slot: 'easy', durationMinutes: 25 }),
      input({ role: 'long', slot: 'long', durationMinutes: 90 }),
      input({ qualityType: 'controlled_steady', durationMinutes: 40 }),
      input({ qualityType: 'controlled_quality', durationMinutes: 55 }),
      input({ qualityType: 'norwegian_4x4', durationMinutes: null }),
    ];
    for (const testCase of cases) {
      const workout: PolicyWorkout = buildDraftEventDistanceWorkout(testCase);
      const total = durationSeconds(workout.steps);
      expect(total).not.toBeNull();
      expect(workout.target.kind).toBe('duration_seconds');
      expect(total).toBe(workout.target.kind === 'duration_seconds' ? workout.target.value : null);
    }
  });
});
