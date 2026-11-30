import { buildEventDistanceSuccessorPolicy } from '@/domain/coaching/eventDistanceSuccessorPolicy';
import type { PacePrescription } from '@/domain/coaching/coachingEngineContracts';
import { selectWorkloadPlan, type WorkloadGoalFamily, type WorkloadObjective } from '@/domain/coaching/workloadEngine';
import { validateMultiDistancePolicy } from '@/domain/planning/multiDistancePolicy';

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

describe('event-distance calendar-only successor policy', () => {
  it.each(['5k', '10k', 'half_marathon', 'marathon'] as const)('builds an unauthorized draft successor for %s', (goalFamily) => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily, workloadPlan: workload(goalFamily), pacePrescription: unavailablePace });
    expect(policy).toMatchObject({
      goalFamily,
      lifecycle: 'under_review',
      releaseAuthorized: false,
      version: '2.0.0-draft',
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
