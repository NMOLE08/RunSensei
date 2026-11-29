import type { PacePrescription } from '@/domain/coaching/coachingEngineContracts';
import { buildEventDistanceSuccessorPolicy } from '@/domain/coaching/eventDistanceSuccessorPolicy';
import { selectWorkloadPlan, type WorkloadGoalFamily, type WorkloadObjective } from '@/domain/coaching/workloadEngine';
import { durationSeconds, validateMultiDistancePolicy } from '@/domain/planning/multiDistancePolicy';

const unavailablePace: PacePrescription = {
  state: 'unavailable', policyVersion: 'test', reviewStatus: 'draft', releaseBlocked: true, draftOnly: true, notForProduction: true,
  benchmarkSecondsPerKm: null, paceRanges: [], calibration: { state: 'unavailable', reasonCodes: ['missing'], source: 'none', performanceDate: null, ageDays: null, policyVersion: 'test', reviewStatus: 'draft', releaseBlocked: true },
  goalPaceSecondsPerKm: null, reasonCodes: ['missing'], goalPaceRange: null,
};

const calibratedPace: PacePrescription = {
  ...unavailablePace,
  state: 'calibrated',
  benchmarkSecondsPerKm: 300,
  paceRanges: [
    { label: 'easy', description: null, minSecondsPerKm: 360, maxSecondsPerKm: 390 },
    { label: 'steady', description: null, minSecondsPerKm: 330, maxSecondsPerKm: 350 },
    { label: 'threshold', description: null, minSecondsPerKm: 305, maxSecondsPerKm: 320 },
    { label: 'interval', description: null, minSecondsPerKm: 285, maxSecondsPerKm: 300 },
  ],
  calibration: { ...unavailablePace.calibration, state: 'calibrated', source: 'performance' },
  reasonCodes: [],
};

const estimatedPace: PacePrescription = {
  ...calibratedPace,
  state: 'estimated',
  calibration: {
    ...calibratedPace.calibration,
    state: 'estimated',
    source: 'onboarding_aggregate',
    confidence: 'estimated',
    reasonCodes: ['estimated_from_onboarding_weekly_aggregate'],
  },
};

function workload(goalFamily: WorkloadGoalFamily, objective: WorkloadObjective, preferredFrequency: number, fixedEventDate: string | null = null) {
  const result = selectWorkloadPlan({
    goalFamily,
    objective,
    availableDays: preferredFrequency === 2 ? [1, 5] : [1, 3, 6],
    preferredFrequency,
    runnerBand: 'established',
    startDate: '2027-01-04',
    fixedEventDate,
    healthHeld: false,
    reassessmentHeld: false,
    qualityEligible: true,
  });
  if (result.kind !== 'plan') throw new Error(`Expected workload plan: ${result.reasonCodes.join(',')}`);
  return result;
}

describe('event-distance successor policy', () => {
  it('builds established 5K finish and performance policies', () => {
    const finish = buildEventDistanceSuccessorPolicy({ goalFamily: '5k', workloadPlan: workload('5k', 'finish', 2), pacePrescription: unavailablePace });
    expect(finish.weeks).toHaveLength(12);
    expect(finish.weeks.flatMap((week) => week.workouts)).toHaveLength(24);
    const performance = buildEventDistanceSuccessorPolicy({ goalFamily: '5k', workloadPlan: workload('5k', 'improve_performance', 3), pacePrescription: calibratedPace });
    expect(performance.weeks.flatMap((week) => week.workouts)).toHaveLength(36);
    expect(performance.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 5_000)).toBe(true);
    expect(validateMultiDistancePolicy(performance)).toEqual([]);
  });
  it('builds a two-required-session 10K finish policy', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k', 'finish', 2), pacePrescription: unavailablePace });
    const workouts = policy.weeks.flatMap((week) => week.workouts);
    expect(policy.supportedFrequency).toEqual([2]);
    expect(workouts).toHaveLength(24);
    expect(workouts.every((workout) => workout.requirement === 'required')).toBe(true);
    expect(workouts.some((workout) => workout.role === 'quality')).toBe(false);
    expect(policy.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 10_000)).toBe(true);
    expect(validateMultiDistancePolicy(policy)).toEqual([]);
  });

  it('adds twelve recommended quality sessions for a three-day 10K finish plan', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k', 'finish', 3), pacePrescription: unavailablePace });
    const workouts = policy.weeks.flatMap((week) => week.workouts);
    expect(workouts).toHaveLength(36);
    expect(workouts.filter((workout) => workout.requirement === 'required')).toHaveLength(24);
    expect(workouts.filter((workout) => workout.requirement === 'recommended' && workout.role === 'quality')).toHaveLength(12);
    expect(validateMultiDistancePolicy(policy)).toEqual([]);
  });

  it('makes all three 10K performance sessions required', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k', 'improve_performance', 3), pacePrescription: unavailablePace });
    const workouts = policy.weeks.flatMap((week) => week.workouts);
    expect(workouts).toHaveLength(36);
    expect(workouts.every((workout) => workout.requirement === 'required')).toBe(true);
  });

  it('builds an eighteen-week three-required-session marathon policy', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: 'marathon', workloadPlan: workload('marathon', 'finish', 3), pacePrescription: unavailablePace });
    const workouts = policy.weeks.flatMap((week) => week.workouts);
    expect(workouts).toHaveLength(54);
    expect(workouts.every((workout) => workout.requirement === 'required')).toBe(true);
    expect(policy.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 42_195)).toBe(true);
    expect(validateMultiDistancePolicy(policy)).toEqual([]);
  });

  it('builds a separate sixteen-week marathon policy', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: 'marathon', workloadPlan: workload('marathon', 'finish', 3, '2027-04-26'), pacePrescription: unavailablePace });
    expect(policy.weeks).toHaveLength(16);
    expect(policy.weeks.flatMap((week) => week.workouts)).toHaveLength(48);
    expect(policy.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 42_195)).toBe(true);
    expect(validateMultiDistancePolicy(policy)).toEqual([]);
  });

  it('builds distinct fourteen- and sixteen-week half-marathon finish policies', () => {
    const fourteen = buildEventDistanceSuccessorPolicy({ goalFamily: 'half_marathon', workloadPlan: workload('half_marathon', 'finish', 2, '2027-04-09'), pacePrescription: unavailablePace });
    const sixteen = buildEventDistanceSuccessorPolicy({ goalFamily: 'half_marathon', workloadPlan: workload('half_marathon', 'finish', 3), pacePrescription: unavailablePace });
    expect(fourteen.weeks).toHaveLength(14);
    expect(fourteen.weeks.flatMap((week) => week.workouts)).toHaveLength(28);
    expect(fourteen.supportedFrequency).toEqual([2]);
    expect(sixteen.weeks).toHaveLength(16);
    expect(sixteen.weeks.flatMap((week) => week.workouts).filter((workout) => workout.requirement === 'recommended')).toHaveLength(16);
    expect(sixteen.weeks.at(-1)?.workouts.some((workout) => workout.target.kind === 'distance_meters' && workout.target.value === 21_097.5)).toBe(true);
    expect(validateMultiDistancePolicy(fourteen)).toEqual([]);
    expect(validateMultiDistancePolicy(sixteen)).toEqual([]);
  });

  it('uses exact Norwegian structure only on ordinary quality weeks', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k', 'improve_performance', 3), pacePrescription: calibratedPace });
    const norwegian = policy.weeks.flatMap((week) => week.workouts).filter((workout) => workout.steps.filter((step) => step.kind === 'work').length === 4);
    expect(norwegian.length).toBeGreaterThan(0);
    for (const workout of norwegian) {
      expect(durationSeconds(workout.steps)).toBe(2700);
      expect(workout.steps.filter((step) => step.kind === 'recovery')).toHaveLength(3);
      const week = policy.weeks.find((item) => item.workouts.includes(workout));
      expect(week?.recoveryWeek || week?.taper).toBe(false);
    }
  });

  it('attaches calibrated role pace while keeping policies unauthorized', () => {
    const policy = buildEventDistanceSuccessorPolicy({ goalFamily: '10k', workloadPlan: workload('10k', 'improve_performance', 3), pacePrescription: calibratedPace });
    const first = policy.weeks[0]!;
    expect(first.workouts.find((workout) => workout.role === 'easy')?.steps[0]?.paceRange?.label).toBe('easy');
    expect(first.workouts.find((workout) => workout.role === 'long')?.steps[0]?.paceRange?.label).toBe('easy');
    expect(policy.releaseAuthorized).toBe(false);
    expect(policy.lifecycle).toBe('under_review');
    expect(policy.version).toBe('2.0.0-draft');
  });

  it('rejects a workload plan for the wrong goal duration', () => {
    expect(() => buildEventDistanceSuccessorPolicy({ goalFamily: 'marathon', workloadPlan: workload('10k', 'finish', 3), pacePrescription: unavailablePace })).toThrow(/16- or 18-week/);
  });

  it('attaches estimated onboarding pace across 5K, 10K, half marathon, and marathon', () => {
    const cases = [
      { goalFamily: '5k' as const, plan: workload('5k', 'finish', 2) },
      { goalFamily: '10k' as const, plan: workload('10k', 'finish', 2) },
      { goalFamily: 'half_marathon' as const, plan: workload('half_marathon', 'finish', 3) },
      { goalFamily: 'marathon' as const, plan: workload('marathon', 'finish', 3) },
    ];
    for (const item of cases) {
      const policy = buildEventDistanceSuccessorPolicy({ goalFamily: item.goalFamily, workloadPlan: item.plan, pacePrescription: estimatedPace });
      const easy = policy.weeks[0]!.workouts.find((workout) => workout.role === 'easy');
      const long = policy.weeks[0]!.workouts.find((workout) => workout.role === 'long');
      expect(easy?.steps[0]?.paceRange?.label).toBe('easy');
      expect(long?.steps[0]?.paceRange?.label).toBe('easy');
      expect(policy.releaseAuthorized).toBe(false);
    }
  });
});
