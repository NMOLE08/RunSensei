import type { FitnessAssessmentDraft } from '@/domain/assessment/types';
import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import { normalizeCoachingEvidence } from '@/domain/coaching/normalizeEvidence';
import { calculatePacePrescription } from '@/domain/coaching/paceCalculator';
import { buildNorwegian4x4 } from '@/domain/coaching/structuredQualityWorkouts';

const base = () => emptyFitnessAssessmentDraft('runner-a', 'UTC');

const calibratedDraft = (overrides: Partial<FitnessAssessmentDraft> = {}): FitnessAssessmentDraft => ({
  ...base(),
  weeklyMinutes: '90',
  performanceDistanceMeters: '5000',
  performanceSeconds: '1200',
  performanceDate: '2026-11-01',
  performanceKind: 'race' as const,
  performanceEffort: 'hard' as const,
  performanceQuality: 'reliable' as const,
  ...overrides,
});

describe('Stage 1 pace calibration gating', () => {
  it('calibrates only when all evidence gates pass', () => {
    const evidence = normalizeCoachingEvidence(calibratedDraft(), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    expect(prescription.state).toBe('calibrated');
    expect(prescription.benchmarkSecondsPerKm).toBe(240);
    expect(prescription.paceRanges.length).toBeGreaterThan(0);
  });

  it('does not calibrate when performance quality is not reliable', () => {
    const evidence = normalizeCoachingEvidence(calibratedDraft({ performanceQuality: 'approximate' }), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    expect(prescription.state).toBe('unavailable');
    expect(prescription.benchmarkSecondsPerKm).toBeNull();
    expect(prescription.paceRanges).toHaveLength(0);
  });

  it('does not calibrate for non-race/non-time-trial or non-hard effort', () => {
    const normal = normalizeCoachingEvidence(calibratedDraft({ performanceKind: 'normal_run' }), '2026-11-22');
    const easy = normalizeCoachingEvidence(calibratedDraft({ performanceEffort: 'easy' }), '2026-11-22');
    expect(calculatePacePrescription({ evidence: normal, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' }).state).toBe('unavailable');
    expect(calculatePacePrescription({ evidence: easy, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' }).state).toBe('unavailable');
  });

  it('rejects stale evidence older than 56 days', () => {
    const evidence = normalizeCoachingEvidence(calibratedDraft({ performanceDate: '2026-09-01' }), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    expect(prescription.state).toBe('unavailable');
    expect(prescription.benchmarkSecondsPerKm).toBeNull();
  });

  it('rejects future performance dates', () => {
    const evidence = normalizeCoachingEvidence(calibratedDraft({ performanceDate: '2026-12-01' }), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    expect(prescription.state).toBe('unavailable');
  });

  it('rejects zero or missing measurement values', () => {
    const zeroDistance = normalizeCoachingEvidence(calibratedDraft({ performanceDistanceMeters: '0' }), '2026-11-22');
    const zeroSeconds = normalizeCoachingEvidence(calibratedDraft({ performanceSeconds: '0' }), '2026-11-22');
    expect(calculatePacePrescription({ evidence: zeroDistance, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' }).state).toBe('unavailable');
    expect(calculatePacePrescription({ evidence: zeroSeconds, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' }).state).toBe('unavailable');
  });

  it('requires usable_for_research evaluation state', () => {
    const evidence = normalizeCoachingEvidence({ ...calibratedDraft(), healthConcern: true }, '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    expect(prescription.state).toBe('unavailable');
  });
});

describe('onboarding weekly aggregate fallback', () => {
  const aggregateDraft = (overrides: Partial<FitnessAssessmentDraft> = {}): FitnessAssessmentDraft => ({
    ...base(),
    weeklyMinutes: '60',
    weeklyDistance: '10',
    weeklyDistanceUnit: 'km',
    ...overrides,
  });

  it('estimates a lower-confidence baseline from weekly minutes and distance', () => {
    const evidence = normalizeCoachingEvidence(aggregateDraft(), '2026-11-22');
    const prescription = calculatePacePrescription({ evidence, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
    expect(prescription.state).toBe('estimated');
    expect(prescription.benchmarkSecondsPerKm).toBe(360);
    expect(prescription.calibration).toMatchObject({ state: 'estimated', source: 'onboarding_aggregate', confidence: 'estimated' });
    expect(prescription.calibration.reasonCodes).toContain('estimated_from_onboarding_weekly_aggregate');
    expect(prescription.paceRanges.find((range) => range.label === 'easy')).toEqual({ label: 'easy', description: null, minSecondsPerKm: 349, maxSecondsPerKm: 371 });
  });

  it('normalizes miles to the same metres-based baseline', () => {
    const miles = normalizeCoachingEvidence(aggregateDraft({ weeklyDistance: '6.21371', weeklyDistanceUnit: 'mi' }), '2026-11-22');
    const prescription = calculatePacePrescription({ evidence: miles, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
    expect(prescription.state).toBe('estimated');
    expect(prescription.benchmarkSecondsPerKm).toBeCloseTo(360, 0);
  });

  it('falls back to onboarding longest-session time and distance when the weekly distance is unavailable', () => {
    const evidence = normalizeCoachingEvidence(aggregateDraft({
      weeklyDistance: '',
      longestSessionMinutes: '42',
      longestSessionDistance: '6',
      longestSessionDistanceUnit: 'km',
    }), '2026-11-22');
    const prescription = calculatePacePrescription({ evidence, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
    expect(prescription.state).toBe('estimated');
    expect(prescription.benchmarkSecondsPerKm).toBe(420);
    expect(prescription.calibration).toMatchObject({ source: 'onboarding_longest_session', confidence: 'estimated' });
  });

  it('keeps reliable performance evidence as the higher-priority calibration', () => {
    const evidence = normalizeCoachingEvidence(aggregateDraft({
      performanceDistanceMeters: '5000', performanceSeconds: '1200', performanceDate: '2026-11-01',
      performanceKind: 'race', performanceEffort: 'hard', performanceQuality: 'reliable',
    }), '2026-11-22');
    const prescription = calculatePacePrescription({ evidence, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
    expect(prescription.state).toBe('calibrated');
    expect(prescription.benchmarkSecondsPerKm).toBe(240);
    expect(prescription.calibration).toMatchObject({ state: 'calibrated', source: 'performance', confidence: 'reliable' });
  });

  it('does not fabricate a pace from missing, zero, or invalid weekly values', () => {
    const cases: Partial<FitnessAssessmentDraft>[] = [
      { weeklyDistance: '' },
      { weeklyMinutes: '0' },
      { weeklyDistance: '0' },
      { weeklyDistanceUnit: 'yd' as never },
    ];
    for (const overrides of cases) {
      const evidence = normalizeCoachingEvidence(aggregateDraft(overrides), '2026-11-22');
      const prescription = calculatePacePrescription({ evidence, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
      expect(prescription.state).toBe('unavailable');
      expect(prescription.benchmarkSecondsPerKm).toBeNull();
      expect(prescription.paceRanges).toHaveLength(0);
    }
  });

  it('rejects implausible aggregate pace values instead of displaying misleading guidance', () => {
    for (const overrides of [
      { weeklyMinutes: '10', weeklyDistance: '100' },
      { weeklyMinutes: '600', weeklyDistance: '1' },
    ]) {
      const evidence = normalizeCoachingEvidence(aggregateDraft(overrides), '2026-11-22');
      const prescription = calculatePacePrescription({ evidence, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
      expect(prescription.state).toBe('unavailable');
      expect(prescription.paceRanges).toHaveLength(0);
    }
  });

  it('labels a run/walk aggregate as estimated and lower-confidence', () => {
    const evidence = normalizeCoachingEvidence(aggregateDraft({ runningStyle: 'run_walk' }), '2026-11-22');
    const prescription = calculatePacePrescription({ evidence, targetTimeSeconds: null, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
    expect(prescription.state).toBe('estimated');
    expect(prescription.calibration.reasonCodes).toContain('weekly_aggregate_includes_run_walk_or_mixed_evidence');
  });
});

describe('Stage 1 target-time separation', () => {
  it('calculates goal pace independently when target time and distance are positive', () => {
    const evidence = normalizeCoachingEvidence(base(), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: 1500,
      targetDistanceMeters: 5000,
      evaluationDate: '2026-11-22',
    });
    expect(prescription.goalPaceSecondsPerKm).toBe(300);
    expect(prescription.state).toBe('goal_pace_only');
    expect(prescription.benchmarkSecondsPerKm).toBeNull();
  });

  it('does not calculate goal pace for non-positive targets', () => {
    const evidence = normalizeCoachingEvidence(base(), '2026-11-22');
    const zeroTime = calculatePacePrescription({ evidence, targetTimeSeconds: 0, targetDistanceMeters: 5000, evaluationDate: '2026-11-22' });
    const nullDistance = calculatePacePrescription({ evidence, targetTimeSeconds: 1500, targetDistanceMeters: null, evaluationDate: '2026-11-22' });
    expect(zeroTime.goalPaceSecondsPerKm).toBeNull();
    expect(nullDistance.goalPaceSecondsPerKm).toBeNull();
  });

  it('does not let target time calibrate training pace', () => {
    const evidence = normalizeCoachingEvidence(base(), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: 1500,
      targetDistanceMeters: 5000,
      evaluationDate: '2026-11-22',
    });
    expect(prescription.benchmarkSecondsPerKm).toBeNull();
    expect(prescription.paceRanges).toHaveLength(0);
  });
});

describe('Stage 1 Norwegian 4x4 structure', () => {
  it('has exact step sequence, count, and durations', () => {
    const evidence = normalizeCoachingEvidence(calibratedDraft(), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    const workout = buildNorwegian4x4(prescription);
    expect(workout.totalSeconds).toBe(2700);
    expect(workout.steps.map((s) => s.durationSeconds)).toEqual([600, 240, 180, 240, 180, 240, 180, 240, 600]);
    const workSteps = workout.steps.filter((s) => s.kind === 'work');
    const recoverySteps = workout.steps.filter((s) => s.kind === 'recovery');
    expect(workSteps).toHaveLength(4);
    expect(recoverySteps).toHaveLength(3);
    expect(workSteps.every((s) => s.durationSeconds === 240)).toBe(true);
    expect(recoverySteps.every((s) => s.durationSeconds === 180)).toBe(true);
  });

  it('uses numerical pace only when available', () => {
    const evidence = normalizeCoachingEvidence(calibratedDraft(), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    const workout = buildNorwegian4x4(prescription);
    const workSteps = workout.steps.filter((s) => s.kind === 'work');
    expect(workSteps.every((s) => typeof s.paceSecondsPerKm === 'number')).toBe(true);
  });

  it('uses RPE/talk-test cues and no fabricated pace when unavailable', () => {
    const evidence = normalizeCoachingEvidence(base(), '2026-11-22');
    const prescription = calculatePacePrescription({
      evidence,
      targetTimeSeconds: null,
      targetDistanceMeters: null,
      evaluationDate: '2026-11-22',
    });
    const workout = buildNorwegian4x4(prescription);
    expect(workout.steps.every((s) => s.paceSecondsPerKm === null)).toBe(true);
    expect(workout.steps.every((s) => s.rpe !== null || s.talkTest !== null)).toBe(true);
  });
});
