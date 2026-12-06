import { buildEventDistanceSuccessorPolicy } from '@/domain/coaching/eventDistanceSuccessorPolicy';
import { projectDistanceLongRuns } from '@/domain/coaching/distanceLongRunProjection';
import type { PacePrescription } from '@/domain/coaching/coachingEngineContracts';
import { selectWorkloadPlan, type WorkloadGoalFamily, type WorkloadObjective } from '@/domain/coaching/workloadEngine';
import { validateMultiDistancePolicy, type MultiDistanceTrainingPolicy } from '@/domain/planning/multiDistancePolicy';

const unavailablePace: PacePrescription = {
  state: 'unavailable', policyVersion: 'pace-test', reviewStatus: 'draft', releaseBlocked: true, draftOnly: true, notForProduction: true,
  benchmarkSecondsPerKm: null, paceRanges: [],
  calibration: { state: 'unavailable', reasonCodes: [], source: 'none', confidence: 'unavailable', performanceDate: null, ageDays: null, policyVersion: 'pace-test', reviewStatus: 'draft', releaseBlocked: true },
  goalPaceSecondsPerKm: null, reasonCodes: [], goalPaceRange: null,
};

const calibratedPace: PacePrescription = {
  ...unavailablePace,
  state: 'calibrated', benchmarkSecondsPerKm: 300,
  paceRanges: [
    { label: 'easy', description: null, minSecondsPerKm: 390, maxSecondsPerKm: 420 },
    { label: 'steady', description: null, minSecondsPerKm: 336, maxSecondsPerKm: 362 },
    { label: 'threshold', description: null, minSecondsPerKm: 315, maxSecondsPerKm: 339 },
    { label: 'interval', description: null, minSecondsPerKm: 291, maxSecondsPerKm: 313 },
  ],
  calibration: { state: 'calibrated', reasonCodes: [], source: 'performance', confidence: 'reliable', performanceDate: '2026-12-20', ageDays: 14, policyVersion: 'pace-test', reviewStatus: 'draft', releaseBlocked: true },
};

function workload(goalFamily: WorkloadGoalFamily, objective: WorkloadObjective = 'finish', preferredFrequency = 3) {
  const plan = selectWorkloadPlan({
    goalFamily, objective,
    availableDays: preferredFrequency === 2 ? [1, 6] : [1, 3, 6],
    preferredFrequency, runnerBand: 'established', startDate: '2027-01-04', fixedEventDate: null,
    healthHeld: false, reassessmentHeld: false, qualityEligible: true,
  });
  if (plan.kind !== 'plan') throw new Error(`Expected workload plan: ${plan.reasonCodes.join(',')}`);
  return plan;
}

function workoutMinutes(policy: MultiDistanceTrainingPolicy, week: number, role: string): number {
  const workout = policy.weeks[week - 1]?.workouts.find((item) => item.role === role);
  if (workout?.target.kind !== 'duration_seconds') throw new Error(`Expected ${role} duration in week ${week}`);
  return workout.target.value / 60;
}

describe('event-distance calendar-only successor policy', () => {
  it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('builds an unauthorized draft successor for %s', (goalFamily) => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily, workloadPlan: workload(goalFamily), pacePrescription: unavailablePace });
    expect(policy).toMatchObject({
      goalFamily,
      lifecycle: 'under_review',
      releaseAuthorized: false,
      version: '3.0.0-draft',
      availabilityTimeRequirement: 'not_collected',
    });
    expect(policy.id).toContain(goalFamily);
    expect(policy.sourceReferences.length).toBeGreaterThan(0);
    expect(policy.requiredEvidence.length).toBeGreaterThan(0);
    expect(policy.requiredEvidence).not.toContain('confirmed_day_limits');
    expect(policy.missingCapabilities).toContain('personal_time_availability_not_assessed');
    expect(validateMultiDistancePolicy(policy)).toEqual([]);
  });

  it('emits one week per workload week with stable frequency and internal consistency', () => {
    const plan = workload('10k');
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: plan, pacePrescription: unavailablePace });
    expect(policy.weeks).toHaveLength(plan.weeks ?? 0);
    expect(policy.weeks.map((week) => week.week)).toEqual(Array.from({ length: plan.weeks ?? 0 }, (_, index) => index + 1));
    for (const week of policy.weeks) expect(policy.supportedFrequency).toContain(week.workouts.length);
    expect(validateMultiDistancePolicy(policy)).toEqual([]);
  });

  it('uses distinct, progressive long-run prescriptions for each event distance', () => {
    const plans = (['5k', '10k', 'half_marathon', 'marathon'] as const).map((goalFamily) =>
      buildEventDistanceSuccessorPolicy({ goalFamily, workloadPlan: workload(goalFamily), pacePrescription: unavailablePace }),
    );
    const longMinutes = plans.map((plan) => plan.weeks.map((week) => {
      const long = week.workouts.find((workout) => workout.role === 'long');
      return long?.target.kind === 'duration_seconds' ? long.target.value / 60 : null;
    }));
    expect(new Set(longMinutes.map((sequence) => JSON.stringify(sequence))).size).toBe(4);
    expect(longMinutes[0]?.[6]).toBeGreaterThan(longMinutes[0]?.[0] ?? 0);
    expect(longMinutes[1]?.[4]).toBeGreaterThan(longMinutes[1]?.[0] ?? 0);
    expect(longMinutes[2]?.[13]).toBeGreaterThan(longMinutes[2]?.[0] ?? 0);
    expect(longMinutes[3]?.[14]).toBeGreaterThan(longMinutes[3]?.[0] ?? 0);
    expect(longMinutes[2]?.[3]).toBeLessThan(longMinutes[2]?.[2] ?? 0);
    expect(longMinutes[2]?.[11]).toBeLessThan(longMinutes[2]?.[10] ?? 0);
    expect(longMinutes[3]?.[15]).toBeLessThan(longMinutes[3]?.[14] ?? 0);
    for (const plan of plans) expect(validateMultiDistancePolicy(plan)).toEqual([]);
  });

  it('keeps the approved v4.1 linear easy progression by default', () => {
    const plan = workload('5k');
    const projection = projectDistanceLongRuns({
      goalDistanceMeters: 5_000,
      observedLongestRunMinutes: 30,
      easyPaceSecondsPerKm: 480,
      scheduledWeeks: plan.weeks ?? 0,
    });
    const policy = buildEventDistanceSuccessorPolicy({
      goalFamily: '5k',
      workloadPlan: plan,
      pacePrescription: calibratedPace,
      baseline: { weeklyMinutes: 90, longestSessionMinutes: 30 },
      distanceProjection: projection,
    });
    expect(policy.version).toBe('4.1.0-draft');

    const easyStart = 30; // bounded from 90 weekly minutes / 3
    const linear = (week: number) => {
      const progress = Math.min(1, (week - 1) / Math.max(1, projection.targetReachedWeek - 1));
      const phase = projection.weeks[week - 1]!.phase;
      const factor = phase === 'recovery' ? 0.8 : phase === 'taper' ? 0.75 : phase === 'event' ? 0.6 : 1;
      return Math.round((easyStart + 10 * progress) * factor);
    };
    for (const week of [1, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      expect(workoutMinutes(policy, week, 'easy')).toBe(linear(week));
    }
    expect(workoutMinutes(policy, 6, 'easy')).not.toBe(Math.round(easyStart * 1.08));
  });

  it('opts into 8% compounding easy build only under v4.2 and keeps the pace easy', () => {
    const plan = workload('5k');
    const projection = projectDistanceLongRuns({
      goalDistanceMeters: 5_000,
      observedLongestRunMinutes: 30,
      easyPaceSecondsPerKm: 480,
      scheduledWeeks: plan.weeks ?? 0,
    });
    expect(projection.weeks.map((week) => week.phase)).toEqual([
      'maintenance', 'maintenance', 'maintenance', 'recovery', 'build', 'build',
      'build', 'recovery', 'build', 'build', 'taper', 'event',
    ]);
    const policy = buildEventDistanceSuccessorPolicy({
      goalFamily: '5k',
      workloadPlan: plan,
      pacePrescription: calibratedPace,
      baseline: { weeklyMinutes: 90, longestSessionMinutes: 30 },
      distanceProjection: projection,
      easyBuildProgression: 'eight_percent',
    });
    expect(policy.version).toBe('4.2.0-draft');
    expect(validateMultiDistancePolicy(policy)).toEqual([]);

    const easyStart = 30; // bounded from 90 weekly minutes / 3
    const peak = (builds: number) => easyStart * 1.08 ** builds;
    expect(workoutMinutes(policy, 1, 'easy')).toBe(easyStart);
    expect(workoutMinutes(policy, 5, 'easy')).toBe(Math.round(peak(0)));
    expect(workoutMinutes(policy, 6, 'easy')).toBe(Math.round(peak(1)));
    expect(workoutMinutes(policy, 7, 'easy')).toBe(Math.round(peak(2)));
    expect(workoutMinutes(policy, 9, 'easy')).toBe(Math.round(peak(3)));
    expect(workoutMinutes(policy, 10, 'easy')).toBe(Math.round(peak(4)));
    expect(workoutMinutes(policy, 4, 'easy')).toBe(Math.round(easyStart * 0.8));
    expect(workoutMinutes(policy, 8, 'easy')).toBe(Math.round(peak(2) * 0.8));
    expect(workoutMinutes(policy, 11, 'easy')).toBe(Math.round(peak(4) * 0.75));
    expect(workoutMinutes(policy, 12, 'easy')).toBe(Math.round(peak(4) * 0.6));

    const easyWorkouts = policy.weeks.flatMap((week) => week.workouts.filter((workout) => workout.role === 'easy'));
    expect(easyWorkouts.length).toBeGreaterThan(0);
    for (const easy of easyWorkouts) {
      expect(easy.steps).not.toHaveLength(0);
      for (const step of easy.steps) {
        expect(step).toMatchObject({ effort: 'easy', paceRange: { label: 'easy', minSecondsPerKm: 390, maxSecondsPerKm: 420 } });
      }
    }
    expect(workoutMinutes(policy, 1, 'long')).toBe(projection.weeks[0]!.longRunMinutes);
    expect(workoutMinutes(policy, 10, 'long')).toBe(projection.weeks[9]!.longRunMinutes);
  });

  it('uses current runner evidence to adjust starting durations without changing the shared calendar', () => {
    const plan = workload('half_marathon');
    const lower = buildEventDistanceSuccessorPolicy({ goalFamily: 'half_marathon', workloadPlan: plan, pacePrescription: unavailablePace, baseline: { weeklyMinutes: 90, longestSessionMinutes: 40 } });
    const higher = buildEventDistanceSuccessorPolicy({ goalFamily: 'half_marathon', workloadPlan: plan, pacePrescription: unavailablePace, baseline: { weeklyMinutes: 150, longestSessionMinutes: 55 } });
    const duration = (policy: typeof lower, role: string) => {
      const workout = policy.weeks[0]?.workouts.find((item) => item.role === role);
      return workout?.target.kind === 'duration_seconds' ? workout.target.value / 60 : null;
    };
    expect(duration(higher, 'long')).toBeGreaterThan(duration(lower, 'long') ?? 0);
    // The easy session has a short-duration cap; stronger baseline evidence
    // must never shorten it, even when both profiles reach that cap.
    expect(duration(higher, 'easy')).toBeGreaterThanOrEqual(duration(lower, 'easy') ?? 0);
    expect(higher.weeks.map((week) => week.workouts.map((workout) => workout.role))).toEqual(lower.weeks.map((week) => week.workouts.map((workout) => workout.role)));
  });

  it('preserves required vs recommended session semantics from the workload plan', () => {
    const plan = workload('10k', 'finish', 3); // finish + recommended quality when 3 days are available
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: plan, pacePrescription: unavailablePace });
    const all = policy.weeks.flatMap((week) => week.workouts);
    expect(all.some((workout) => workout.requirement === 'recommended' && workout.role === 'quality')).toBe(true);
    expect(all.some((workout) => (workout.requirement ?? 'required') === 'required')).toBe(true);
  });

  it.each([
    ['5k', 5_000],
    ['10k', 10_000],
    ['half_marathon', 21_097.5],
    ['marathon', 42_195],
  ] as const)('replaces the final long run with exactly one %s event at distance %s', (goalFamily, meters) => {
    const plan = workload(goalFamily);
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily, workloadPlan: plan, pacePrescription: unavailablePace });
    const finalWeek = policy.weeks.at(-1)!;
    const events = policy.weeks.flatMap((week) => week.workouts).filter((workout) => workout.role === 'event');
    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(finalWeek.workouts.at(-1)).toBe(event); // last so a fixed goal date can place it
    expect(event).toMatchObject({ role: 'event', protected: true, requirement: 'required', target: { kind: 'distance_meters', value: meters } });
    expect(event.steps).toHaveLength(1);
    expect(event.steps[0]).toMatchObject({ kind: 'event', repeats: 1, target: { kind: 'distance_meters', value: meters } });
    // Final-week frequency is unchanged by the event replacing the long run.
    expect(finalWeek.workouts.length).toBe(plan.sessions.filter((s) => s.weekNumber === finalWeek.week).length);
  });

  it('never invents personal time limits or confirmed-day evidence', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: 'marathon', workloadPlan: workload('marathon'), pacePrescription: unavailablePace });
    expect(policy.availabilityTimeRequirement).toBe('not_collected');
    expect(JSON.stringify(policy)).not.toContain('maxMinutes');
    expect(JSON.stringify(policy)).not.toContain('confirmedByRunner');
    expect(policy.requiredEvidence).not.toContain('confirmed_day_limits');
  });

  it('attaches training pace only from calibrated or estimated prescriptions; events keep only optional goal pace', () => {
    const calibrated = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k'), pacePrescription: calibratedPace });
    const easy = calibrated.weeks[0]!.workouts.find((workout) => workout.role === 'easy')!;
    expect(easy.steps[0]?.paceRange?.label).toBe('easy');
    // No goal pace range on events when no goal pace is known; calibrated training ranges never leak onto events.
    const event = calibrated.weeks.at(-1)!.workouts.at(-1)!;
    expect(event.steps[0]?.paceRange).toBeUndefined();

    const unpaced = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k'), pacePrescription: unavailablePace });
    expect(unpaced.weeks.flatMap((week) => week.workouts).flatMap((workout) => workout.steps).every((step) => step.paceRange === undefined)).toBe(true);
  });

  it('keeps goal pace isolated to the event in goal-pace-only mode', () => {
    const goalOnly: PacePrescription = { ...unavailablePace, state: 'goal_pace_only', goalPaceSecondsPerKm: 300, goalPaceRange: { label: 'goal', description: null, minSecondsPerKm: 291, maxSecondsPerKm: 309 } };
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k'), pacePrescription: goalOnly });
    const steps = policy.weeks.flatMap((week) => week.workouts).flatMap((workout) => workout.steps);
    const nonEvent = steps.filter((step) => step.kind !== 'event');
    const eventSteps = steps.filter((step) => step.kind === 'event');
    expect(nonEvent.every((step) => step.paceRange === undefined)).toBe(true);
    expect(eventSteps[0]?.paceRange?.label).toBe('goal');
  });

  it('uses exact Norwegian 4x4 structure only outside recovery and taper weeks', () => {
    const plan = workload('10k', 'improve_performance', 3);
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: plan, pacePrescription: unavailablePace });
    const norwegianWeeks = policy.weeks.filter((week) => week.workouts.some((workout) => workout.steps.filter((step) => step.kind === 'work').length === 4));
    expect(norwegianWeeks.length).toBeGreaterThan(0);
    expect(norwegianWeeks.every((week) => !week.recoveryWeek && !week.taper)).toBe(true);
    // Norwegian workouts are internally consistent fixed 2700s structures.
    for (const week of norwegianWeeks) for (const workout of week.workouts.filter((w) => w.steps.filter((s) => s.kind === 'work').length === 4)) {
      expect(workout.target).toEqual({ kind: 'duration_seconds', value: 2_700 });
    }
  });

  it('is deterministic and does not mutate inputs', () => {
    const plan = workload('10k');
    const snapshot = JSON.parse(JSON.stringify(plan)) as typeof plan;
    const a = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: plan, pacePrescription: calibratedPace });
    const b = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: plan, pacePrescription: calibratedPace });
    expect(a).toEqual(b);
    expect(plan).toEqual(snapshot);
  });

  it('rejects invalid inputs instead of inventing structure', () => {
    const plan = workload('10k');
    expect(() => buildEventDistanceSuccessorPolicy({ goalFamily: '5k' as never, workloadPlan: plan, pacePrescription: unavailablePace })).not.toThrow();
    expect(() => buildEventDistanceSuccessorPolicy({ goalFamily: 'nope' as never, workloadPlan: plan, pacePrescription: unavailablePace })).toThrow();
    expect(() => buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: { ...plan, kind: 'blocked' }, pacePrescription: unavailablePace })).toThrow();
    expect(() => buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: { ...plan, weeks: 0 }, pacePrescription: unavailablePace })).toThrow();
    expect(() => buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: null as never, pacePrescription: unavailablePace })).toThrow();
    expect(() => buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: plan, pacePrescription: null as never })).toThrow();
  });
});
