import type { AssessmentGoal } from '@/domain/assessment/types';

export type CoachingRolloutEntry = Readonly<{
  goal: Extract<AssessmentGoal, '5k' | '10k' | 'half_marathon' | 'marathon'>;
  displayName: string;
  position: number;
  onboardingDescription: string;
}>;

/** Presentation-only goal help. Plan authorization remains in the publication flow. */
export const coachingRollout: readonly CoachingRolloutEntry[] = Object.freeze([
  { goal: '5k', displayName: '5K', position: 1, onboardingDescription: 'Your running history and available training days help Torto find a suitable 5K plan.' },
  { goal: '10k', displayName: '10K', position: 2, onboardingDescription: 'Your running history and available training days help Torto find a suitable 10K plan.' },
  { goal: 'half_marathon', displayName: 'Half marathon', position: 3, onboardingDescription: 'Your running history and available training days help Torto find a suitable half-marathon plan.' },
  { goal: 'marathon', displayName: 'Full marathon', position: 4, onboardingDescription: 'Your running history and available training days help Torto find a suitable marathon plan.' },
]);

export function coachingRolloutEntry(goal: AssessmentGoal): CoachingRolloutEntry | null {
  return coachingRollout.find((entry) => entry.goal === goal) ?? null;
}

export function coachingRolloutDescription(goal: AssessmentGoal): string | null {
  return coachingRolloutEntry(goal)?.onboardingDescription ?? null;
}
