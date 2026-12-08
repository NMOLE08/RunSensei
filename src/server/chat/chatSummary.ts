import { localChatDate, type ChatAnswer, type ChatEvidence } from '../../../supabase/functions/_shared/coachChat';

const HISTORY_ROWS = 8;
const HISTORY_CHARS = 450;

function truncate(value: string, max = HISTORY_CHARS): string {
  return value.length > max ? value.slice(0, max) : value;
}

export function summarizeEvidence(evidence: ChatEvidence) {
  const { context, window } = evidence;
  const dateOf = (activity: ChatEvidence['activities'][number]) =>
    activity.origin === 'manual' && activity.recordedDate
      ? activity.recordedDate
      : localChatDate(activity.startedAtMs, context.timezone);

  const lastSevenDays = evidence.activities
    .filter(activity => activity.mode === 'run')
    .map(activity => ({ activity, date: dateOf(activity) }))
    .filter(({ date }) => date >= window.from && date <= window.through)
    .sort((a, b) => b.activity.startedAtMs - a.activity.startedAtMs)
    .map(({ activity, date }) => ({
      date,
      startedAt: new Date(activity.startedAtMs).toISOString(),
      distanceMeters: activity.distanceMeters,
      activeSeconds: activity.activeSeconds,
    }));

  const latest = evidence.latestRun;
  const nextSession = context.plan?.sessions[0] ?? null;

  return {
    coach: context.coach,
    timezone: context.timezone,
    units: context.units,
    goal: context.goal,
    healthConcern: context.healthConcern,
    plan: context.plan ? { title: context.plan.title, state: context.plan.state } : null,
    nextSession: nextSession
      ? {
          date: nextSession.date,
          title: nextSession.title,
          durationSeconds: nextSession.durationSeconds,
          distanceMeters: nextSession.distanceMeters ?? null,
          guidance: nextSession.guidance ?? null,
        }
      : null,
    latestRun: latest
      ? {
          date: dateOf(latest),
          startedAt: new Date(latest.startedAtMs).toISOString(),
          distanceMeters: latest.distanceMeters,
          activeSeconds: latest.activeSeconds,
          splitRangeSeconds: latest.splitRangeSeconds,
        }
      : null,
    lastSevenDays,
    facts: evidence.facts.map(fact => ({ id: fact.id, value: fact.value, unit: fact.unit })),
    window,
    limitations: evidence.warnings,
  };
}

export function compactHistory(
  rows: { message: string; answer: ChatAnswer }[],
): { message: string; answer: ChatAnswer }[] {
  return rows.slice(-HISTORY_ROWS).map(row => ({
    message: truncate(row.message),
    answer: {
      paragraphs: [truncate(row.answer.paragraphs.join('\n\n'))],
      factIds: [],
      sourceIds: [],
      suggestedQuestions: [],
    },
  }));
}
