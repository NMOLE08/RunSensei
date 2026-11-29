import type { PacePrescription } from '@/domain/coaching/coachingEngineContracts';
import { buildEventDistanceSuccessorPolicy } from '@/domain/coaching/eventDistanceSuccessorPolicy';
import { selectWorkloadPlan, type WorkloadGoalFamily, type WorkloadObjective } from '@/domain/coaching/workloadEngine';
import { simulateFirst5kDraft } from '@/domain/planning/first5kPolicyPack';
import { generateCurrentFoundationProgram } from '@/domain/planning/foundationProgram';
import { simulateHalfMarathonDraft } from '@/domain/planning/halfMarathonDraft';
import { calendarDaysForPlan, presentBeginner5kPlan, presentPolicyResearchPlan, presentPolicyWorkout, programmeSelectionIdentity } from '@/features/execution/researchPlanPresentation';

const estimatedPace: PacePrescription = {
  state: 'estimated', policyVersion: 'test', reviewStatus: 'draft', releaseBlocked: true, draftOnly: true, notForProduction: true,
  benchmarkSecondsPerKm: 390,
  paceRanges: [
    { label: 'easy', description: null, minSecondsPerKm: 390, maxSecondsPerKm: 420 },
    { label: 'steady', description: null, minSecondsPerKm: 336, maxSecondsPerKm: 362 },
    { label: 'threshold', description: null, minSecondsPerKm: 315, maxSecondsPerKm: 339 },
    { label: 'interval', description: null, minSecondsPerKm: 291, maxSecondsPerKm: 313 },
  ],
  calibration: { state: 'estimated', reasonCodes: ['estimated_from_onboarding_weekly_aggregate'], source: 'onboarding_aggregate', confidence: 'estimated', performanceDate: null, ageDays: null, policyVersion: 'test', reviewStatus: 'draft', releaseBlocked: true },
  goalPaceSecondsPerKm: null, reasonCodes: [], goalPaceRange: null,
};

function workload(goalFamily: WorkloadGoalFamily, objective: WorkloadObjective, preferredFrequency: number) {
  const result = selectWorkloadPlan({
    goalFamily, objective, availableDays: preferredFrequency === 2 ? [1, 5] : [1, 3, 6], preferredFrequency,
    runnerBand: 'established', startDate: '2027-01-04', fixedEventDate: null,
    healthHeld: false, reassessmentHeld: false, qualityEligible: true,
  });
  if (result.kind !== 'plan') throw new Error(`Expected workload plan: ${result.reasonCodes.join(',')}`);
  return result;
}

describe('research plan presentation', () => {
  it('retains all authored beginner 5K sessions and their ordered targets', () => {
    const simulation = simulateFirst5kDraft('2026-11-02', [0, 3, 5]);
    if (simulation.kind !== 'draft_simulation') throw new Error('Expected draft simulation');
    const plan = presentBeginner5kPlan({ inputFingerprint: 'fingerprint', pathway: { id: 'true_beginner_fixed_12_week_run_walk', version: '1' }, scheduleAnchor: '2026-11-02', sessions: simulation.sessions, feasibility: { selectedWeekdays: [0, 3, 5] } });
    expect(plan.workouts).toHaveLength(simulation.sessions.length);
    expect(plan.workouts[0]?.timeline.flatMap((section) => section.rows)).toHaveLength(simulation.sessions[0]?.steps.length ?? 0);
    expect(calendarDaysForPlan(plan.workouts, 1)).toHaveLength(7);
  });

  it('uses the actual foundation schedule without adding sessions or replacing its steps', () => {
    const result = generateCurrentFoundationProgram({ context: 'currently_training', currentWeeklyRunningSeconds: 3000, currentContinuousRunningSeconds: 2700, currentEvidenceConfirmed: true, comfortableWalkingConfirmed: true, demonstratedAfterBreak: false, healthConcern: false, healthRelatedInterruption: false, requestedFrequency: 3 }, { ownerId: 'synthetic', goalFamily: 'half_marathon', startDate: '2027-01-04', availableDays: [1, 3, 6].map((weekday) => ({ weekday, maxMinutes: 45, confirmedByRunner: true })), unavailableDates: [], preferredLongRunDay: null, fixedGoalDate: null });
    if (result.kind !== 'foundation_program') throw new Error('Expected foundation programme');
    const plan = presentPolicyResearchPlan({ id: 'foundation', kind: 'foundation', goal: result.goalFamily, title: 'Foundation preparation — 4 weeks', purpose: 'test', policyReference: result.policyReference, weeks: result.weeks.length, trainingFrequency: 2, transition: null, workouts: result.workouts });
    expect(plan.workouts).toHaveLength(result.workouts.length);
    expect(plan.workouts[0]?.timeline.flatMap((section) => section.rows)).toHaveLength(result.workouts[0]?.steps.length ?? 0);
  });

  it('keeps programme selection distinct when policy or schedule identity changes', () => {
    const current = programmeSelectionIdentity('account:context', { kind: 'half_marathon', policyReference: 'policy@1', id: '2026-11-02' });
    const replacement = programmeSelectionIdentity('account:context', { kind: 'half_marathon', policyReference: 'policy@2', id: '2026-11-02' });
    expect(current).not.toBe(replacement);
  });

  it('adapts every authored workout in the supported ten-week half-marathon simulation', () => {
    const result = simulateHalfMarathonDraft({ ownerId: 'fixture', weeklyMinutes: 110, longestSessionMinutes: 45, comfortableRunMinutes: 40, weeklyEvidenceObservedAt: '2027-01-02', longestSessionDate: '2027-01-02', asOfDate: '2027-01-04', interruption: 'none', healthConcern: false, availableDays: [{ weekday: 1, maxMinutes: 75, confirmedByRunner: true }, { weekday: 3, maxMinutes: 75, confirmedByRunner: true }, { weekday: 6, maxMinutes: 100, confirmedByRunner: true }], unavailableDates: [], preferredLongRunDay: 6, startDate: '2027-01-04', fixedGoalDate: null });
    if (result.kind !== 'simulation') throw new Error('Expected half-marathon simulation');
    const plan = presentPolicyResearchPlan({ id: 'half', kind: 'half_marathon', goal: 'half_marathon', title: 'Half marathon', purpose: 'test', policyReference: `${result.policy.id}@${result.policy.version}`, weeks: result.weeks.length, trainingFrequency: result.weeks[0]?.workouts.length ?? null, transition: null, workouts: result.weeks.flatMap((week) => week.workouts) });
    expect(plan.weeks).toBe(10);
    expect(plan.workouts).toHaveLength(result.weeks.flatMap((week) => week.workouts).length);
    expect(plan.workouts.at(-1)?.target).toContain('km');
  });

  it('presents quality, tempo and event roles with meaningful labels', () => {
    const base = { week: 1, date: '2027-01-05' as const, phase: 'training', purpose: 'Session', protected: false, policyReferences: ['test@1'] };
    const timed = { kind: 'work' as const, instruction: 'Run', purpose: 'quality', effort: 'controlled', target: { kind: 'duration_seconds' as const, value: 1800 }, repeats: 1 };
    expect(presentPolicyWorkout({ ...base, slot: 'quality', role: 'quality', target: timed.target, steps: [timed] }).title).toBe('Speed session');
    expect(presentPolicyWorkout({ ...base, slot: 'tempo', role: 'tempo', target: timed.target, steps: [timed] }).title).toBe('Tempo run');
    const event = presentPolicyWorkout({ ...base, slot: 'event', role: 'event', phase: 'event', target: { kind: 'distance_meters', value: 10_000 }, steps: [{ kind: 'event', instruction: '10K', purpose: 'event', effort: null, target: { kind: 'distance_meters', value: 10_000 }, repeats: 1 }] });
    expect(event.timeline[0]?.rows[0]?.indicator).toBe('EVENT');
  });

  it('formats pace per step, marks recommended workouts, and keeps legacy workouts required', () => {
    const base = { week: 1, date: '2027-01-05' as const, phase: 'training', purpose: 'Session', protected: false, policyReferences: ['test@1'] };
    const paceRange = { label: 'Easy', description: null, minSecondsPerKm: 330, maxSecondsPerKm: 360 };
    const workout = presentPolicyWorkout({
      ...base, slot: 'easy', role: 'easy', requirement: 'recommended',
      target: { kind: 'duration_seconds', value: 1800 },
      steps: [
        { kind: 'warmup', instruction: 'Warm up', purpose: 'prepare', effort: 'easy', target: { kind: 'duration_seconds', value: 300 }, repeats: 1 },
        { kind: 'work', instruction: 'Run steady', purpose: 'aerobic', effort: 'easy', target: { kind: 'duration_seconds', value: 1200 }, repeats: 1, paceRange },
        { kind: 'cooldown', instruction: 'Cool down', purpose: 'recover', effort: 'easy', target: { kind: 'duration_seconds', value: 300 }, repeats: 1 },
      ],
    });
    expect(workout.title).toContain('Recommended');
    expect(workout.requirement).toBe('recommended');
    const rows = workout.timeline.flatMap((section) => section.rows);
    expect(rows[1]?.secondary).toContain('5:30-6:00 min/km (10.0-10.9 km/h)');
    expect(rows[0]?.secondary ?? '').not.toContain('min/km');
    expect(rows[0]?.secondary ?? '').not.toContain('0:00');

    const legacy = presentPolicyWorkout({
      ...base, slot: 'easy2', role: 'easy', target: { kind: 'duration_seconds', value: 1800 },
      steps: [{ kind: 'work', instruction: 'Run', purpose: 'aerobic', effort: 'easy', target: { kind: 'duration_seconds', value: 1800 }, repeats: 1 }],
    });
    expect(legacy.title).toBe('Easy run');
    expect(legacy.requirement).toBe('required');
    expect(legacy.title).not.toContain('Recommended');
  });

  it('keeps a long-run duration authoritative while adding expected distance and pace guidance', () => {
    const base = { week: 1, date: '2027-01-05' as const, phase: 'training', purpose: 'Long conversational run.', protected: true, policyReferences: ['test@1'] };
    const easyRange = { label: 'easy', description: null, minSecondsPerKm: 390, maxSecondsPerKm: 420 };
    const workout = presentPolicyWorkout({
      ...base, slot: 'long', role: 'long',
      target: { kind: 'duration_seconds', value: 2700 },
      steps: [{ kind: 'work', instruction: 'Long conversational run.', purpose: 'long', effort: 'easy', target: { kind: 'duration_seconds', value: 2700 }, repeats: 1, paceRange: easyRange }],
    });
    expect(workout.target).toBe('45 min');
    expect(workout.expectedDistanceKm?.minKm).toBeCloseTo(6.43, 1);
    expect(workout.expectedDistanceKm?.maxKm).toBeCloseTo(6.92, 1);
    expect(workout.paceGuidance).toContain('45 min');
    expect(workout.paceGuidance).toContain('6:30-7:00 min/km (8.6-9.2 km/h)');
    expect(workout.timeline.flatMap((section) => section.rows)[0]?.secondary).toContain('Expected');
  });

  it('presents min/km and km/h guidance for every generated goal family', () => {
    const cases = [
      { goalFamily: '5k' as const, frequency: 2 },
      { goalFamily: '10k' as const, frequency: 2 },
      { goalFamily: 'half_marathon' as const, frequency: 3 },
      { goalFamily: 'marathon' as const, frequency: 3 },
    ];
    for (const item of cases) {
      const policy = buildEventDistanceSuccessorPolicy({
        goalFamily: item.goalFamily,
        workloadPlan: workload(item.goalFamily, 'finish', item.frequency),
        pacePrescription: estimatedPace,
      });
      const easy = policy.weeks[0]!.workouts.find((workout) => workout.role === 'easy')!;
      const presented = presentPolicyWorkout({ ...easy, week: 1, date: '2027-01-04', policyReferences: ['test@1'] });
      expect(presented.paceGuidance).toContain('min/km');
      expect(presented.paceGuidance).toContain('km/h');
      expect(presented.timeline.flatMap((section) => section.rows)[0]?.secondary).toContain('km/h');
    }
  });

  it('presents additive beginner pace on runs while keeping walking recovery effort-only', () => {
    const simulation = simulateFirst5kDraft('2026-11-02', [0, 3, 5]);
    if (simulation.kind !== 'draft_simulation') throw new Error('Expected draft simulation');
    const plan = presentBeginner5kPlan({
      inputFingerprint: 'fingerprint',
      pathway: { id: 'true_beginner_fixed_12_week_run_walk', version: '1' },
      scheduleAnchor: '2026-11-02', sessions: simulation.sessions, feasibility: { selectedWeekdays: [0, 3, 5] },
      personalizedGuidance: {
        kind: 'personalized_pace_guidance', policyAuthorized: false, source: 'onboarding_aggregate', confidence: 'estimated',
        benchmarkSecondsPerKm: 450,
        ranges: [{ label: 'easy', description: null, minSecondsPerKm: 390, maxSecondsPerKm: 420 }],
        reasonCodes: ['estimated_from_onboarding_weekly_aggregate'],
      },
    });
    const session = plan.workouts[0]!;
    expect(session.paceGuidance).toContain('lower confidence');
    const rows = session.timeline.flatMap((section) => section.rows);
    expect(rows.find((row) => row.indicator === 'RUN')?.secondary).toContain('6:30-7:00 min/km (8.6-9.2 km/h)');
    expect(rows.find((row) => row.primary.includes('Walking recovery'))?.secondary ?? '').not.toContain('min/km');
    expect(plan.workouts.find((workout) => workout.target === '5K')?.paceGuidance).toBeNull();
  });
});
