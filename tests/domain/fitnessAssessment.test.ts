import { assessFitness } from '@/domain/assessment/assessFitness';
import { assessmentEvidenceFingerprint, assessmentEvidenceProjection } from '@/domain/assessment/assessmentEvidence';
import { fingerprint } from '@/domain/context';
import { emptyFitnessAssessmentDraft } from '@/domain/assessment/types';
import { buildSystemAPlanningInput } from '@/application/systemAPlanningInput';
import { normalizeCoachingEvidence } from '@/domain/coaching/normalizeEvidence';
import { calculatePacePrescription } from '@/domain/coaching/paceCalculator';

const complete = () => ({ ...emptyFitnessAssessmentDraft('runner-1', 'Asia/Kolkata'), weeklyMinutes: '90', longestSessionMinutes: '30', longestSessionDate: '2026-11-01', comfortableRunMinutes: '25', interruption: 'none' as const, trainingDays: [0, 2, 5], minuteLimits: { 0: '45', 2: '45', 5: '60' } });

it('keeps missing evidence explicit', () => expect(assessFitness(emptyFitnessAssessmentDraft('runner-1', 'UTC'), '2026-11-03T00:00:00.000Z').code).toBe('insufficient_information'));
it('preserves health hold over normal classification', () => expect(assessFitness({ ...complete(), healthConcern: true }, '2026-11-03T00:00:00.000Z').code).toBe('health_hold'));
it('allows a long interruption to start from current or prescribed run/walk capacity', () => expect(assessFitness({ ...complete(), interruption: 'over_four_weeks' }, '2026-11-03T00:00:00.000Z').code).toBe('eligible_for_policy_selection'));
it('leaves duration compatibility of a future fixed event to the plan generator', () => expect(assessFitness({ ...complete(), goalDateFixed: true, goalDate: '2026-11-15' }, '2026-11-03T00:00:00.000Z').code).toBe('eligible_for_policy_selection'));
it('classifies complete evidence and leaves policy selection separate', () => { const result = assessFitness(complete(), '2026-11-03T00:00:00.000Z'); expect(result.code).toBe('eligible_for_policy_selection'); expect(result.classification).toBe('beginner'); });
it('assesses a true beginner 5K without invented established-running history', () => { const draft = { ...emptyFitnessAssessmentDraft('runner-1', 'Asia/Kolkata'), first5kExperience: 'none_or_limited' as const, adultAgeConfirmed: true, canWalk30MinutesComfortably: true, interruption: 'none' as const, trainingDays: [1, 3, 6], planStartDate: '2026-11-10' }; const result = assessFitness(draft, '2026-11-03T00:00:00.000Z'); expect(result.code).toBe('eligible_for_policy_selection'); expect(result.classification).toBe('beginner'); expect(result.missing).toEqual([]); });
it('changes classification when materially stronger evidence is supplied', () => expect(assessFitness({ ...complete(), weeklyMinutes: '180', comfortableRunMinutes: '35' }, '2026-11-03T00:00:00.000Z').classification).toBe('intermediate'));
it('only exposes eligible assessments to planning and excludes Strava provenance', () => { const draft = complete(); const input = buildSystemAPlanningInput(draft, assessFitness(draft, '2026-11-03T00:00:00.000Z')); expect(input.provenance.stravaExcluded).toBe(true); expect(() => buildSystemAPlanningInput(emptyFitnessAssessmentDraft('runner-1', 'UTC'), assessFitness(emptyFitnessAssessmentDraft('runner-1', 'UTC')))).toThrow('Planning is unavailable'); });

it('does not make an assessment stale when only technical record metadata changes', () => {
  const input = { ...complete(), updatedAt: '2026-11-03T10:00:00.000Z', ownerId: 'runner-a' };
  const reopened = { ...input, updatedAt: '2026-11-03T10:00:01.000Z', ownerId: 'runner-b', id: 'system-a' as const, schemaVersion: 6 as const };
  expect(assessmentEvidenceFingerprint(reopened)).toBe(assessmentEvidenceFingerprint(input));
  expect(assessmentEvidenceProjection(reopened)).not.toHaveProperty('updatedAt');
  expect(assessmentEvidenceProjection(reopened)).not.toHaveProperty('ownerId');
});

it('does make an assessment stale when meaningful running evidence changes', () => {
  const input = complete();
  expect(assessmentEvidenceFingerprint({ ...input, weeklyMinutes: '120' })).not.toBe(assessmentEvidenceFingerprint(input));
  // Documents that legacy full-draft fingerprints remain deliberately distinct.
  expect(assessFitness(input).inputFingerprint).not.toBe(fingerprint(input));
});

it('includes the explicit foundation frequency in the saved evidence identity', () => {
  const input = { ...complete(), foundationEvidenceConfirmedAt: '2026-11-03', foundationFrequency: null };
  expect(assessmentEvidenceFingerprint({ ...input, foundationFrequency: 2 })).not.toBe(assessmentEvidenceFingerprint(input));
  expect(assessmentEvidenceProjection({ ...input, foundationFrequency: 3 }).foundationFrequency).toBe(3);
});

it('keeps an optional target time and the finish/improve objective separate from assessment eligibility', () => {
  const base = complete();
  const targetTime = { ...base, goalFocus: 'target_time' as const, targetTimeSeconds: '1200' };
  const plain = assessFitness(base, '2026-11-03T00:00:00.000Z');
  const paced = assessFitness(targetTime, '2026-11-03T00:00:00.000Z');
  expect(paced.code).toBe(plain.code);
  expect(paced.classification).toBe(plain.classification);
  expect(paced.missing).toEqual(plain.missing);
  // The optional goal pace can still change a dependent plan, so it remains in
  // the evidence identity without becoming an assessment requirement.
  expect(assessmentEvidenceFingerprint(targetTime)).not.toBe(assessmentEvidenceFingerprint(base));
});

it('keeps a health hold ahead of missing baseline evidence', () => {
  const draft = { ...emptyFitnessAssessmentDraft('runner-1', 'UTC'), healthConcern: true };
  expect(assessFitness(draft, '2026-11-03T00:00:00.000Z').code).toBe('health_hold');
});

it('does not invent training pace for a true beginner 5K without weekly evidence', () => {
  const draft = { ...emptyFitnessAssessmentDraft('runner-1', 'UTC'), goal: '5k' as const, first5kExperience: 'none_or_limited' as const, interruption: 'none' as const, trainingDays: [1, 3, 6], planStartDate: '2026-11-10' };
  const evidence = normalizeCoachingEvidence(draft, '2026-11-03');
  const withoutTarget = calculatePacePrescription({ evidence, targetTimeSeconds: null, targetDistanceMeters: 5_000, evaluationDate: '2026-11-03' });
  expect(withoutTarget.state).toBe('unavailable');
  expect(withoutTarget.benchmarkSecondsPerKm).toBeNull();
  expect(withoutTarget.paceRanges).toEqual([]);

  const goalOnly = calculatePacePrescription({ evidence, targetTimeSeconds: 1_500, targetDistanceMeters: 5_000, evaluationDate: '2026-11-03' });
  expect(goalOnly.state).toBe('goal_pace_only');
  expect(goalOnly.benchmarkSecondsPerKm).toBeNull();
  expect(goalOnly.paceRanges).toEqual([]);
  expect(goalOnly.goalPaceSecondsPerKm).toBe(300);
});

it('produces identical algorithm inputs for identical saved answers', () => {
  const input = complete();
  const first = assessFitness(input, '2026-11-03T00:00:00.000Z');
  const reopened = assessFitness({ ...input, updatedAt: '2026-11-04T00:00:00.000Z', ownerId: 'runner-2' }, '2026-11-03T00:00:00.000Z');
  expect(reopened).toEqual(first);
  expect(reopened.missing).toEqual([]);
});

it('keeps the coach presentation preference outside assessment evidence and eligibility', () => {
  const input = complete();
  expect(assessmentEvidenceFingerprint({ ...input, coachId: 'moss' })).toBe(assessmentEvidenceFingerprint(input));
  expect(assessmentEvidenceFingerprint({ ...input, coachId: 'jett' })).toBe(assessmentEvidenceFingerprint(input));
  expect(assessmentEvidenceFingerprint({ ...input, coachId: 'jett', coachIntroAcknowledged: true })).toBe(assessmentEvidenceFingerprint(input));
  expect(assessFitness({ ...input, coachId: 'moss' }).code).toBe(assessFitness({ ...input, coachId: 'jett' }).code);
});
