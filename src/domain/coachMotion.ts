import type { CoachId } from './coachSelection';

export type CoachAnimationKind = 'goalPeek' | 'onboardingNotes' | 'opening' | 'waiting' | 'takingNotes' | 'headShake' | 'timer' | 'timerAlternate' | 'milestone' | 'recovery';
export type CoachMotionSpec = Readonly<{ artboard: string; stateMachine: string; durationMs: number; webpDurationMs: number; playOnce: boolean; approvalAfterMs?: number }>;

// Artboards, state machines and playback durations for the coach clips.
const specs: Record<CoachId, Record<CoachAnimationKind, CoachMotionSpec>> = {
  moss: {
    goalPeek: { artboard: 'Moss-Goal-Peek', stateMachine: 'Goal Peek', durationMs: 6000, webpDurationMs: 6000, playOnce: false },
    onboardingNotes: { artboard: 'Moss-Onboarding-Notes', stateMachine: 'Onboarding Notes', durationMs: 6000, webpDurationMs: 6000, playOnce: false },
    takingNotes: { artboard: 'Moss-Taking-Notes', stateMachine: 'Taking Notes', durationMs: 5200, webpDurationMs: 5200, playOnce: false },
    headShake: { artboard: 'Moss-Head-Nod', stateMachine: 'Head Shake', durationMs: 3600, webpDurationMs: 3600, playOnce: false },
    opening: { artboard: 'Moss-Hi', stateMachine: 'Greeting', durationMs: 3800, webpDurationMs: 3800, playOnce: true },
    waiting: { artboard: 'Moss | Waiting 45 Right', stateMachine: 'Moss waiting', durationMs: 15200, webpDurationMs: 15199, playOnce: false },
    timer: { artboard: 'Moss Wait Signal', stateMachine: 'Moss Timer', durationMs: 6000, webpDurationMs: 5999, approvalAfterMs: 4500, playOnce: true },
    timerAlternate: { artboard: 'Moss Wait Signal', stateMachine: 'Moss Timer', durationMs: 6000, webpDurationMs: 5999, approvalAfterMs: 4500, playOnce: true },
    milestone: { artboard: 'Moss Milestone', stateMachine: 'Milestone Completion', durationMs: 6000, webpDurationMs: 5999, playOnce: true },
    recovery: { artboard: 'Moss-Sleep', stateMachine: 'Sleep', durationMs: 5000, webpDurationMs: 5000, playOnce: false },
  },
  jett: {
    goalPeek: { artboard: 'Jett-Goal-Peek', stateMachine: 'Goal Peek', durationMs: 5200, webpDurationMs: 5200, playOnce: false },
    onboardingNotes: { artboard: 'Jett-Onboarding-Notes', stateMachine: 'Onboarding Notes', durationMs: 5200, webpDurationMs: 5200, playOnce: false },
    takingNotes: { artboard: 'Jett-Taking-Notes', stateMachine: 'Taking Notes', durationMs: 4720, webpDurationMs: 4720, playOnce: false },
    headShake: { artboard: 'Jett-Head-Nod', stateMachine: 'Head Shake', durationMs: 3200, webpDurationMs: 3200, playOnce: false },
    opening: { artboard: 'Jett-Hi', stateMachine: 'Greeting', durationMs: 3200, webpDurationMs: 3200, playOnce: true },
    waiting: { artboard: 'Jett Waiting', stateMachine: 'Waiting', durationMs: 10000, webpDurationMs: 9999, playOnce: false },
    timer: { artboard: 'Jett Wait Signal', stateMachine: 'Jett Timer', durationMs: 574 / 60 * 1000, webpDurationMs: 9999, approvalAfterMs: 431 / 60 * 1000, playOnce: true },
    timerAlternate: { artboard: 'Jett Wait Signal', stateMachine: 'Jett Timer', durationMs: 574 / 60 * 1000, webpDurationMs: 9999, approvalAfterMs: 431 / 60 * 1000, playOnce: true },
    milestone: { artboard: 'Jett Milestone', stateMachine: 'Milestone Celebration', durationMs: 6000, webpDurationMs: 5999, playOnce: true },
    recovery: { artboard: 'Jett-Sleep', stateMachine: 'Sleep', durationMs: 4200, webpDurationMs: 4200, playOnce: false },
  },
};
export const coachMotionSpec = (coach: CoachId, kind: CoachAnimationKind): CoachMotionSpec => specs[coach][kind];
export const validCoach = (value: unknown): CoachId | null => value === 'moss' || value === 'jett' ? value : null;
export function selectedCoachForOwner(ownerId: string | null, answersCoach: unknown, fallback: { ownerId: string; coach: CoachId | null } | null): CoachId | null {
  if (!ownerId) return null;
  return validCoach(answersCoach) ?? (fallback?.ownerId === ownerId ? fallback.coach : null);
}
