import type { FitnessAssessmentDraft, FitnessAssessmentResult, RunnerClassification } from './types';
import { assessmentEvidenceFingerprint } from './assessmentEvidence';

const positive = (value: string) => { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : null; };
const date = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Evidence assessment only. It does not prescribe workload or declare a medical clearance. */
export function assessFitness(draft: FitnessAssessmentDraft, now = new Date().toISOString()): FitnessAssessmentResult {
  const missing: string[] = [];
  const weeklyMinutes = positive(draft.weeklyMinutes); const longest = positive(draft.longestSessionMinutes); const comfortable = positive(draft.comfortableRunMinutes);
  const trueBeginner5k = draft.goal === '5k' && draft.first5kExperience === 'none_or_limited';
  if (draft.interruption === 'unknown') missing.push('recent interruption');
  if (!draft.goal) missing.push('goal');
  if (!draft.trainingDays.length) missing.push('available training days');
  const reasons: string[] = [];
  let code: FitnessAssessmentResult['code'] = 'eligible_for_policy_selection';
  if (draft.healthConcern || draft.interruption === 'health_related') { code = 'health_hold'; reasons.push('A health concern needs the separate review pathway.'); }
  else if (missing.length) { code = 'insufficient_information'; reasons.push('Some baseline facts are unknown, so readiness cannot be inferred.'); }
  else if (draft.goalDateFixed && (!date(draft.goalDate) || draft.goalDate <= now.slice(0, 10))) { code = 'goal_date_incompatible'; reasons.push('A fixed goal date must be after today.'); }
  else reasons.push('Your baseline facts can now be compared with available policy content. This is not automatic approval of a training plan.');
  const classification: RunnerClassification = missing.length ? 'insufficient_information' : trueBeginner5k || (comfortable ?? 0) < 30 || (weeklyMinutes ?? 0) < 90 ? 'beginner' : (weeklyMinutes ?? 0) < 240 ? 'intermediate' : 'advanced';
  const confidence = draft.performanceQuality === 'reliable' ? 'reliable' : weeklyMinutes && longest && comfortable ? 'approximate' : draft.performanceQuality === 'approximate' ? 'approximate' : 'unknown';
  const alternatives = code === 'goal_date_incompatible' ? ['Extend the goal date.', 'Choose a flexible goal.'] : code === 'insufficient_information' ? ['Add the missing setup information.'] : [];
  return { version: 'system-a-v2', code, classification, confidence, reasons, missing, alternatives, inputFingerprint: assessmentEvidenceFingerprint(draft), createdAt: now };
}
