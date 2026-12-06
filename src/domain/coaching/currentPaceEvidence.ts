import type { FitnessAssessmentDraft } from '@/domain/assessment/types';

/** Historical measurements do not calibrate a new starting plan until a returning runner confirms current capacity. */
export function paceEvidenceDraftForDynamicPlan(draft: FitnessAssessmentDraft): FitnessAssessmentDraft {
  if (draft.currentTrainingStatus === 'currently_training' || (draft.currentTrainingStatus === 'returning_after_break' && draft.currentCapabilityConfirmedAt)) return draft;
  return {
    ...draft,
    weeklyMinutes: '', weeklyDistance: '', longestSessionMinutes: '', longestSessionDistance: '',
    performanceDistanceMeters: '', performanceSeconds: '', performanceDate: '',
    performanceKind: 'unknown', performanceEffort: 'unknown', performanceQuality: 'unknown',
  };
}
