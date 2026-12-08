import type { CoachId } from './coachSelection';

export type CoachAnimationKind = 'opening' | 'waiting' | 'timer' | 'timerAlternate' | 'milestone' | 'recovery';
export type CoachMotionSpec = Readonly<{ artboard: string; stateMachine: string; durationMs: number; webpDurationMs: number; playOnce: boolean; approvalAfterMs?: number }>;

// Artboards, machines and frame durations inspected from all 11 Rive exports.
const specs: Record<CoachId, Record<CoachAnimationKind, CoachMotionSpec>> = {
  moss: {
    opening: { artboard: 'Moss stopwatch opening', stateMachine: 'Opening playback', durationMs: 4700, webpDurationMs: 4699, playOnce: true },
    waiting: { artboard: 'Moss | Waiting 45 Right', stateMachine: 'Moss waiting', durationMs: 15200, webpDurationMs: 15199, playOnce: false },
    timer: { artboard: 'Moss Wait Signal', stateMachine: 'Moss Timer', durationMs: 6000, webpDurationMs: 5999, approvalAfterMs: 4500, playOnce: true },
    timerAlternate: { artboard: 'Moss Wait Signal', stateMachine: 'Moss Timer', durationMs: 6000, webpDurationMs: 5999, approvalAfterMs: 4500, playOnce: true },
    milestone: { artboard: 'Moss Milestone', stateMachine: 'Milestone Completion', durationMs: 6000, webpDurationMs: 5999, playOnce: true },
    recovery: { artboard: 'Moss Recovery Sleep', stateMachine: 'Recovery Sleep Playback', durationMs: 6800, webpDurationMs: 6799, playOnce: false },
  },
  jett: {
    opening: { artboard: 'Jett opening', stateMachine: 'Opening playback', durationMs: 3000, webpDurationMs: 2999, playOnce: true },
    waiting: { artboard: 'Jett Waiting', stateMachine: 'Waiting', durationMs: 10000, webpDurationMs: 9999, playOnce: false },
    timer: { artboard: 'Jett Wait Signal', stateMachine: 'Jett Timer', durationMs: 574 / 60 * 1000, webpDurationMs: 9999, approvalAfterMs: 431 / 60 * 1000, playOnce: true },
    timerAlternate: { artboard: 'Jett Wait Signal', stateMachine: 'Jett Timer', durationMs: 574 / 60 * 1000, webpDurationMs: 9999, approvalAfterMs: 431 / 60 * 1000, playOnce: true },
    milestone: { artboard: 'Jett Milestone', stateMachine: 'Milestone Celebration', durationMs: 6000, webpDurationMs: 5999, playOnce: true },
    recovery: { artboard: 'Jett Sleepy Wall', stateMachine: 'Sleepy Wall Playback', durationMs: 6600, webpDurationMs: 6599, playOnce: false },
  },
};
export const coachMotionSpec = (coach: CoachId, kind: CoachAnimationKind): CoachMotionSpec => specs[coach][kind];
export const validCoach = (value: unknown): CoachId | null => value === 'moss' || value === 'jett' ? value : null;
export function selectedCoachForOwner(ownerId: string | null, answersCoach: unknown, fallback: { ownerId: string; coach: CoachId | null } | null): CoachId | null {
  if (!ownerId) return null;
  return validCoach(answersCoach) ?? (fallback?.ownerId === ownerId ? fallback.coach : null);
}
