import { formatPaceRange } from '@/features/execution/pacePresentation';
import { openingLongRunIssue } from '@/application/activeDistancePaceProposal';
import { isDateOnly } from '@/domain/calendar/dateOnly';
import { nextEligibleWorkoutId } from '@/features/execution/journeyWorkoutStatus';
import { getAuthenticatedAccountId } from '@/application/localAccount';
import { listArchivedActivities } from '@/services/account/accountActivityArchive';
import { getTrackerUnits } from '@/application/trackerPreferences';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { FitnessAssessmentRepository } from '@/data/fitnessAssessmentRepository';
import { TrainingRepository } from '@/data/repositories';
import { loadKmSplits } from '@/data/trackingMetricsRepository';
import { activeSeconds, type RecordingSegment } from '@/domain/tracking/session';
import { currentResearchOutcomes, type ResearchOutcome } from '@/domain/planning/researchFoundation';
import { buildChatEvidence, CHAT_LIMITS, localChatDate, validateActivity, type ChatActivity, type ChatContext, type ChatEvidence } from '../../../supabase/functions/_shared/coachChat';
import { ChatRepository } from './chatRepository';
import { localDateOnly, sessionsForDate } from '@/features/execution/viewModel';
import { displayStepName, presentAuthoredTimeline, presentAuthoredWorkout } from '@/features/execution/workoutPresentation';
import { buildSeededChatEvidence } from '../../../supabase/functions/_shared/coachChatSeed';

export const seededChatAnalytics = process.env.EXPO_PUBLIC_CHAT_SEEDED_ANALYTICS === 'true';

export async function openChatRepository(ownerId: string): Promise<ChatRepository> {
  if (await getAuthenticatedAccountId() !== ownerId) throw new Error('Your account changed. Reopen Chat.');
  const db = await openAppDatabase(); await migrate(db, new Date().toISOString());
  return new ChatRepository(db, ownerId);
}

export type ChatEvidenceBundle = { evidence: ChatEvidence; sourceRoutes: Record<string, string> };

export async function loadChatEvidence(ownerId: string, { recordedOnly = false, coach }: { recordedOnly?: boolean; coach?: ChatContext['coach'] | null } = {}): Promise<ChatEvidenceBundle> {
  if (await getAuthenticatedAccountId() !== ownerId) throw new Error('Your account changed. Reopen Chat.');
  if (seededChatAnalytics && !recordedOnly) return { evidence: buildSeededChatEvidence(Date.now(), 'normal', coach ?? undefined), sourceRoutes: {} };
  const db = await openAppDatabase(); const nowMs = Date.now(); await migrate(db, new Date(nowMs).toISOString());
  const [rows, draft, execution, outcomeRows, units, manual] = await Promise.all([
    db.getAll<{ id: string; mode: 'run' | 'walk'; started_at_ms: number; ended_at_ms: number; segments_json: string; distance_meters: number | null; has_gaps: number; planned_session_id: string | null }>("SELECT t.id,t.mode,t.started_at_ms,t.ended_at_ms,t.segments_json,t.distance_meters,t.planned_session_id,EXISTS(SELECT 1 FROM tracking_metric_edges e WHERE e.owner_id=t.owner_id AND e.session_id=t.id AND e.edge_kind='gap') AS has_gaps FROM tracking_sessions t WHERE t.owner_id = ? AND t.state = 'saved' AND t.started_at_ms >= ? AND t.started_at_ms <= ? ORDER BY t.started_at_ms DESC LIMIT ?", [ownerId, nowMs - CHAT_LIMITS.historyDays * 86400000, nowMs, CHAT_LIMITS.activities]),
    new FitnessAssessmentRepository(db, ownerId).loadDraft(),
    new TrainingRepository(db, ownerId).getActiveExecution(),
    db.getAll<{ payload_json: string }>('SELECT payload_json FROM research_foundation_outcomes WHERE owner_id = ?', [ownerId]),
    getTrackerUnits(),
    db.getAll<{ id: string; session_id: string; actual_date: string; duration_seconds: number | null; distance_meters: number | null; outcome_kind: string | null }>("SELECT a.id,a.session_id,a.actual_date,a.duration_seconds,a.distance_meters,(SELECT r.kind FROM session_resolutions r JOIN plan_revisions pr ON pr.id=r.revision_id JOIN plans p ON p.id=pr.plan_id WHERE p.owner_id=a.owner_id AND r.session_id=a.session_id ORDER BY r.created_at DESC LIMIT 1) AS outcome_kind FROM activity_logs a WHERE a.owner_id=? AND a.source='manual' AND a.actual_date>=? AND NOT EXISTS(SELECT 1 FROM activity_logs n WHERE n.owner_id=a.owner_id AND n.previous_version_id=a.id) AND NOT EXISTS(SELECT 1 FROM tracking_sessions t WHERE t.owner_id=a.owner_id AND t.state='saved' AND t.planned_session_id=a.session_id) ORDER BY a.actual_date DESC,a.created_at DESC LIMIT 200", [ownerId, new Date(nowMs - 89 * 86400000).toISOString().slice(0, 10)]),
  ]);
  // Main keeps only seven days on the phone. Fetch bounded summary pages, never raw GPS.
  const archived: { row: typeof rows[number]; splits: ChatActivity['splits'] }[] = [];
  const nativeIds = new Set(rows.map(row => row.id));
  const nativePlanIds = new Set(rows.map(row => row.planned_session_id).filter(Boolean));
  for (let offset = 0; offset < CHAT_LIMITS.activities; offset += 100) {
    // The Planner and recent activities are local. A cloud history outage
    // should leave that evidence available to both coach transports.
    const page = await listArchivedActivities(ownerId, offset, 100).catch(() => null);
    if (!page) break;
    for (const item of page) {
      const row = item.summary?.session;
      if (row && row.owner_id !== ownerId) throw new Error('Cloud activity belongs to another account.');
      if (item.summary?.schemaVersion !== 1 || !row || row.id !== item.activity_id || row.state !== 'saved') continue;
      if (nativeIds.has(item.activity_id)) continue;
      if (typeof row.started_at_ms !== 'number' || typeof row.ended_at_ms !== 'number' || typeof row.segments_json !== 'string' || !['run', 'walk'].includes(String(row.mode))) continue;
      if (row.started_at_ms < nowMs - CHAT_LIMITS.historyDays * 86400000 || row.started_at_ms > nowMs) continue;
      if (typeof row.planned_session_id === 'string') nativePlanIds.add(row.planned_session_id);
      const splits = (Array.isArray(item.summary.splits) ? item.summary.splits : []).map(split => ({ kilometre: Number(split.kilometre), paceSecPerKm: Number(split.pace_sec_per_km), gpsCoverage: split.gps_coverage as 'continuous' | 'gaps' }));
      archived.push({ row: { id: item.activity_id, mode: row.mode as 'run' | 'walk', started_at_ms: row.started_at_ms, ended_at_ms: row.ended_at_ms, segments_json: row.segments_json, distance_meters: typeof row.distance_meters === 'number' ? row.distance_meters : null, has_gaps: splits.some(s => s.gpsCoverage === 'gaps') ? 1 : 0, planned_session_id: typeof row.planned_session_id === 'string' ? row.planned_session_id : null }, splits });
      nativeIds.add(item.activity_id);
    }
    if (page.length < 100) break;
  }
  const merged = [...rows.map(row => ({ row, archivedSplits: null as ChatActivity['splits'] | null })), ...archived.map(({ row, splits }) => ({ row, archivedSplits: splits }))].sort((a,b) => b.row.started_at_ms - a.row.started_at_ms).slice(0, CHAT_LIMITS.activities);
  const sourceRoutes: Record<string, string> = { context: '/profile' };
  const timezone = draft?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const outcomes = currentResearchOutcomes(outcomeRows.flatMap(row => { try { return [JSON.parse(row.payload_json) as ResearchOutcome]; } catch { return []; } }));
  const activityContext = await Promise.all(merged.map(async ({ row, archivedSplits }, index) => {
    const id = `native_${index}`;
    const outcome = outcomes.find(item => item.associatedActivityId === `tracking:${row.id}`)?.record;
    const splits = archivedSplits ?? (index < 8 ? await loadKmSplits(db, ownerId, row.id).catch(() => []) : []);
    const hasGaps = row.has_gaps || splits.some(split => split.gpsCoverage === 'gaps');
    let duration: number | null = null;
    try {
      duration = activeSeconds(JSON.parse(row.segments_json) as RecordingSegment[], row.ended_at_ms);
    } catch {
      // Older or incomplete recordings can still have a usable distance.
    }
    const summary: ChatActivity = {
      id, origin: 'native', mode: row.mode, startedAtMs: row.started_at_ms,
      activeSeconds: duration, distanceMeters: row.distance_meters,
      distanceQuality: row.distance_meters === null ? 'unknown' : hasGaps ? 'gaps' : archivedSplits !== null ? 'unknown' : 'reliable',
      splits: (index < 8 ? splits : []).map(split => ({ kilometre: split.kilometre, paceSecPerKm: split.paceSecPerKm, gpsCoverage: split.gpsCoverage })),
      feedback: outcome ? { rpe: outcome.rpe, difficulty: outcome.difficulty, fatigue: outcome.fatigue, discomfort: outcome.discomfort } : null,
    };
    const activity = usableActivity(summary, nowMs);
    if (activity) sourceRoutes[`run:${id}`] = `/activity/${encodeURIComponent(row.id)}`;
    return activity;
  }));
  const activities = activityContext.filter(activity => activity !== null);
  manual.forEach((row, index) => {
    if (nativePlanIds.has(row.session_id) || row.actual_date > localChatDate(nowMs, timezone)) return;
    if (!(row.duration_seconds && row.duration_seconds > 0) && !(row.distance_meters && row.distance_meters > 0)) return;
    const id = `manual_${index}`;
    const activity = usableActivity({ id, mode: row.outcome_kind === 'different_activity' ? 'other' : 'run', origin: 'manual', recordedDate: row.actual_date, startedAtMs: Math.min(nowMs, Date.parse(`${row.actual_date}T12:00:00Z`)), activeSeconds: row.duration_seconds, distanceMeters: row.distance_meters, distanceQuality: row.distance_meters === null ? 'unknown' : 'reported', splits: [], feedback: null }, nowMs);
    if (activity) {
      sourceRoutes[`run:${id}`] = '/history';
      activities.push(activity);
    }
  });
  const today = localDateOnly(new Date(nowMs));
  const adherence = { completed: 0, partial: 0, skipped: 0, unreported: 0, different: 0 };
  if (execution) for (const a of execution.snapshot.assignments) {
    const outcome = execution.resolutions.filter(r => r.sessionId === a.logicalSessionId).sort((a,b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (!outcome) {
      if (a.plannedDate < today) adherence.unreported++;
    } else if (outcome.kind === 'completed') adherence.completed++; else if (outcome.kind === 'skipped') adherence.skipped++; else if (outcome.kind === 'partial') adherence.partial++; else adherence.different++;
  }
  const planState = execution?.snapshot.plan.recommendationState;
  const healthConcern = !!draft?.healthConcern || planState === 'health_hold';
  const runnerToday = localChatDate(nowMs, timezone);
  const needsOpeningReview = execution && draft && execution.resolutions.length === 0 && isDateOnly(runnerToday)
    && openingLongRunIssue(execution.snapshot, draft, runnerToday);
  const sessions = execution && planState === 'active' && execution.snapshot.plan.mode === 'real' && !healthConcern && !needsOpeningReview
    ? execution.snapshot.assignments.flatMap(assignment => sessionsForDate([assignment], execution.resolutions, assignment.plannedDate, today))
    : [];
  const nextId = nextEligibleWorkoutId(
    sessions.map(({ assignment }) => ({ id: assignment.id, date: assignment.plannedDate })),
    Object.fromEntries(sessions.map(({ assignment, state }) => [assignment.id, state])),
    today,
  );
  // Match the Plan journey. Locked prescriptions must never reach either provider.
  const next = sessions.find(({ assignment }) => nextId === assignment.id
    && !execution?.resolutions.some(resolution => resolution.sessionId === assignment.logicalSessionId));

  const context: ChatContext = { coach: coach ?? draft?.coachId ?? 'moss', units, timezone, goal: draft?.goal ?? null, goalDate: draft?.goalDate || null, targetTimeSeconds: draft?.targetTimeSeconds && Number(draft.targetTimeSeconds) > 0 ? Number(draft.targetTimeSeconds) : null, healthConcern,
    plan: execution ? {
      title: `${execution.snapshot.plan.mode === 'demo' ? 'Demo' : 'Authored'} training plan`,
      state: execution.snapshot.plan.recommendationState,
      adherence,
      sessions: next ? [presentCoachWorkout(next, execution.units ?? units, sourceRoutes)] : [],
    } : null };
  if (await getAuthenticatedAccountId() !== ownerId) throw new Error('Your account changed. Reopen Chat.');
  const evidence = buildChatEvidence(activities.sort((a,b) => b.startedAtMs-a.startedAtMs).slice(0, CHAT_LIMITS.activities), context, nowMs);
  return { evidence, sourceRoutes };
}

function usableActivity(activity: ChatActivity, nowMs: number): ChatActivity | null {
  try {
    return validateActivity(activity, nowMs);
  } catch {
    try {
      return validateActivity({ ...activity, splits: [], feedback: null }, nowMs);
    } catch {
      return null;
    }
  }
}

function presentCoachWorkout(
  { assignment, prescription }: ReturnType<typeof sessionsForDate>[number],
  units: ChatContext['units'],
  sourceRoutes: Record<string, string>,
): NonNullable<ChatContext['plan']>['sessions'][number] {
  const id = 'session_0';
  sourceRoutes[`workout:${id}`] = `/workout/${encodeURIComponent(assignment.id)}`;
  const positive = (value: unknown, max: number): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= max ? value : null;
  const timeline = presentAuthoredTimeline(prescription.steps, units);
  const prescribedPaces = [...new Set(prescription.steps.flatMap(step =>
    step.paceRange ? [`${displayStepName(step)} ${formatPaceRange(step.paceRange)}`] : [],
  ))];
  const paceGuidance = prescribedPaces.length
    ? `Prescribed pace by step: ${prescribedPaces.join('; ')}`
    : 'No numeric pace is prescribed for this session.';
  const guidance = [paceGuidance, prescription.purpose, prescription.effortCue, ...timeline.flatMap(section =>
    section.rows.map(row => [row.primary, row.secondary].filter(Boolean).join(' · ')),
  )].filter(Boolean).join(' · ').slice(0, 800);
  return {
    id, date: assignment.plannedDate, title: presentAuthoredWorkout(prescription, assignment.role, units).title.slice(0, 120),
    durationSeconds: positive(prescription.target.durationSeconds, 86400),
    distanceMeters: positive(prescription.target.distanceMeters, 1000000),
    guidance,
  };
}
