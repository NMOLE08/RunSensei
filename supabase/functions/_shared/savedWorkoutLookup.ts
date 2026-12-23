import type { ChatAnswer, ChatEvidence } from './coachChat.ts';

/** Keep interpretation and any question containing extra context on the model path. */
export function savedWorkoutLookup(message: string, evidence: ChatEvidence): ChatAnswer | null {
  if (!/^(?:what(?:'s| is) my next workout|show (?:me )?my next workout|next workout)[?.!]?$/i.test(message.trim().replace(/’/g, "'"))) return null;
  const { context } = evidence;
  const say = (text: string) => context.dataMode === 'synthetic' ? `In this demo, ${text}` : text[0].toUpperCase() + text.slice(1);
  if (context.healthConcern) return { paragraphs: [say('your saved context flags a health concern. Review Plan before starting another workout.')], factIds: [], sourceIds: ['context'], suggestedQuestions: [] };
  if (/hold|blocked|paused/i.test(context.plan?.state ?? '')) return { paragraphs: [say('your plan is on hold. Open Plan to review it before starting another workout.')], factIds: [], sourceIds: ['context'], suggestedQuestions: [] };
  const next = context.plan?.sessions[0];
  if (!next) return { paragraphs: [say('there is no next workout in the supplied saved plan. Open Plan to check your schedule.')], factIds: [], sourceIds: ['context'], suggestedQuestions: [] };
  return { paragraphs: [say(context.coach === 'moss'
    ? 'here’s the session in the notebook. Open Plan for the details.'
    : 'here’s what you have coming up. Open Plan and we can talk through any part of it.')], factIds: evidence.facts.filter(f => ['next_duration', 'next_distance'].includes(f.id) && f.value !== null).map(f => f.id), sourceIds: [`workout:${next.id}`], suggestedQuestions: ['How should I approach that workout?'] };
}
