import type { CoachId } from './coachSelection';

export type MentorPersona = Readonly<{
  id: CoachId;
  displayName: string;
  roleTitle: string;
  introductionDescription: string;
  recognitionStyle: string;
  toneConstraints: readonly string[];
  sensitiveContextFallback: string;
}>;

export const mentorPersonas: Readonly<Record<CoachId, MentorPersona>> = Object.freeze({
  moss: Object.freeze({
    id: 'moss', displayName: 'Moss', roleTitle: 'The Hard-to-Impress Mentor',
    introductionDescription: 'Moss spots the little deals you make with yourself. Expect a dry joke about the playlist and a quiet word when you let the group go.',
    recognitionStyle: 'Recognition is earned through genuine, supported progress; ordinary events receive steady guidance, not exaggerated praise.',
    toneConstraints: Object.freeze(['calm', 'direct', 'respectful', 'never generic praise']),
    sensitiveContextFallback: 'Take care of yourself first. Review what you can safely do today before deciding what comes next.',
  }),
  jett: Object.freeze({
    id: 'jett', displayName: 'Jett', roleTitle: 'The Quick-Witted Listener',
    introductionDescription: 'Jett wants to know what the watch missed. She listens for the detail that mattered and loves hearing you spot your own progress.',
    recognitionStyle: 'Name the change the runner noticed and let them own it. Share a joke when they welcome one.',
    toneConstraints: Object.freeze(['warm', 'curious', 'quick-witted', 'never humiliating', 'never shaming']),
    sensitiveContextFallback: 'Take care of yourself first. Review what you can safely do today before deciding what comes next.',
  }),
});

export const mentorIds = Object.freeze(['moss', 'jett'] as const);

export function mentorPersonaFor(coachId: CoachId): MentorPersona { return mentorPersonas[coachId]; }
