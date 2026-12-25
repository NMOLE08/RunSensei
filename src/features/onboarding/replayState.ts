import { emptyFitnessAssessmentDraft, type FitnessAssessmentDraft, type CoachId } from '@/domain/assessment/types';
import { onboardingQuestionScreens, type OnboardingFlowMode, type OnboardingQuestionPart } from './questionFlow';

export interface ReplayState {
  draft: FitnessAssessmentDraft;
  mode: OnboardingFlowMode;
  phase: 'questions' | 'welcome' | 'tour';
  part: OnboardingQuestionPart;
  beforeEdit: FitnessAssessmentDraft | null;
}

export type ReplayAction =
  | { type: 'update'; change: Partial<FitnessAssessmentDraft> }
  | { type: 'edit'; part: OnboardingQuestionPart }
  | { type: 'next'; experimental: boolean }
  | { type: 'back'; experimental: boolean }
  | { type: 'coach'; coach: CoachId }
  | { type: 'profile' }
  | { type: 'tour' };

export function createReplay(timezone: string): ReplayState {
  return {
    draft: emptyFitnessAssessmentDraft('replay', timezone),
    mode: 'initial',
    phase: 'questions',
    part: 'goal-choice',
    beforeEdit: null,
  };
}

export function replayScreens(state: ReplayState, experimental: boolean) {
  return onboardingQuestionScreens(state.draft, state.mode, experimental);
}

export function replayReducer(state: ReplayState, action: ReplayAction): ReplayState {
  switch (action.type) {
    case 'update': {
      return { ...state, draft: { ...state.draft, ...action.change, ownerId: state.draft.ownerId } };
    }

    case 'edit':
      if (state.phase !== 'questions' || state.part !== 'assessment') return state;
      return { ...state, part: action.part, beforeEdit: state.draft };

    case 'coach':
      if (state.phase !== 'questions' || state.part !== 'coach') return state;
      return {
        ...state,
        part: 'assessment',
        beforeEdit: null,
        draft: { ...state.draft, coachId: action.coach, coachIntroAcknowledged: true },
      };

    case 'profile':
      return {
        ...state,
        mode: 'training_profile',
        phase: 'questions',
        part: 'running-history',
        beforeEdit: null,
      };

    case 'tour':
      return { ...state, phase: 'tour', beforeEdit: null };

    case 'next':
    case 'back': {
      if (state.phase !== 'questions') return state;

      // Reviewing a single answer: next keeps the change, back restores the snapshot.
      if (state.beforeEdit) {
        const draft = action.type === 'back' ? state.beforeEdit : state.draft;
        return { ...state, draft, beforeEdit: null, part: 'assessment' };
      }

      const screens = replayScreens(state, action.experimental);
      const index = screens.findIndex((screen) => screen.id === state.part);
      if (index < 0) return { ...state, part: screens[0]?.id ?? state.part };

      const step = screens[index + (action.type === 'next' ? 1 : -1)];
      if (step) return { ...state, part: step.id };
      if (state.mode === 'training_profile') return { ...state, phase: 'welcome' };
      if (action.type === 'next' && state.part === 'assessment' && state.draft.coachId && state.draft.coachIntroAcknowledged) {
        return { ...state, phase: 'welcome' };
      }
      return state;
    }
  }
}
