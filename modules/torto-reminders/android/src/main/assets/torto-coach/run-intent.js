// Only a direct request can start GPS. Questions about training, negation, and hypotheticals stay conversational.
export function workoutIntent(text) {
  if (typeof text !== 'string' || text.length > 180 || /\b(?:not|don't|could|should|when|if|thinking|tomorrow|later|then|example|how)\b/i.test(text)) return null;
  const normalized = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!]/g, ' ').replace(/\s+/g, ' ').trim();
  const direct = /^(?:(?:hey (?:moss|jett)|okay|ok|please) )?(?:(?:let'?s|can we|i want to|i'm ready to|i am ready to) )?(?:start|begin|track|record) (?:tracking )?(?:(?:my|a|the|this) )?(run|walk)(?: (?:now|please|for me))?\??$/.exec(normalized);
  return direct?.[1] ?? null;
}
