import { getAuthenticatedAccountId } from '@/application/localAccount';
import { getTrackerUnits } from '@/application/trackerPreferences';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { FitnessAssessmentRepository } from '@/data/fitnessAssessmentRepository';
import { TrainingRepository } from '@/data/repositories';
import { loadKmSplits } from '@/data/trackingMetricsRepository';
import { activeSeconds, type RecordingSegment } from '@/domain/tracking/session';
import { currentResearchOutcomes, type ResearchOutcome } from '@/domain/planning/researchFoundation';
import { buildChatEvidence, CHAT_LIMITS, localChatDate, type ChatActivity, type ChatContext, type ChatEvidence } from '../../../supabase/functions/_shared/coachChat';
import { ChatRepository } from './chatRepository';

export async function openChatRepository(ownerId: string): Promise<ChatRepository> {
  if (await getAuthenticatedAccountId() !== ownerId) throw new Error('Your account changed. Reopen Chat.');
  const db = await openAppDatabase(); await migrate(db, new Date().toISOString());
  return new ChatRepository(db, ownerId);
}

export async function loadChatEvidence(ownerId: string): Promise<ChatEvidence> {
  if (await getAuthenticatedAccountId() !== ownerId) throw new Error('Your account changed. Reopen Chat.');
  const db = await openAppDatabase(); const nowMs = Date.now(); await migrate(db, new Date(nowMs).toISOString());
  const [rows, draft, execution, outcomeRows, units] = await Promise.all([
    db.getAll<{ id: string; mode: 'run' | 'walk'; started_at_ms: number; ended_at_ms: number; segments_json: string; distance_meters: number | null }>("SELECT id,mode,started_at_ms,ended_at_ms,segments_json,distance_meters FROM tracking_sessions WHERE owner_id = ? AND state = 'saved' AND started_at_ms >= ? AND started_at_ms <= ? ORDER BY started_at_ms DESC LIMIT ?", [ownerId, nowMs - CHAT_LIMITS.historyDays * 86400000, nowMs, CHAT_LIMITS.activities]),
    new FitnessAssessmentRepository(db, ownerId).loadDraft(),
    new TrainingRepository(db, ownerId).getActiveExecution(),
    db.getAll<{ payload_json: string }>('SELECT payload_json FROM research_foundation_outcomes WHERE owner_id = ?', [ownerId]),
    getTrackerUnits(),
  ]);
  // Only linked feedback enriches a tracker record. Activity-log copies never add runs.
  const outcomes = currentResearchOutcomes(outcomeRows.flatMap(row => { try { return [JSON.parse(row.payload_json) as ResearchOutcome]; } catch { return []; } }));
  const activities: ChatActivity[] = await Promise.all(rows.map(async row => {
    const outcome = outcomes.find(item => item.associatedActivityId === `tracking:${row.id}`)?.record;
    const splits = rows.indexOf(row) < 8 ? await loadKmSplits(db, ownerId, row.id) : [];
    return { id: row.id, mode: row.mode, startedAtMs: row.started_at_ms, activeSeconds: activeSeconds(JSON.parse(row.segments_json) as RecordingSegment[], row.ended_at_ms), distanceMeters: row.distance_meters,
      splits: splits.map(s => ({ kilometre: s.kilometre, paceSecPerKm: s.paceSecPerKm, gpsCoverage: s.gpsCoverage })),
      feedback: outcome ? { rpe: outcome.rpe, difficulty: outcome.difficulty, fatigue: outcome.fatigue, discomfort: outcome.discomfort } : null };
  }));
  const timezone = draft?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const context: ChatContext = { coach: draft?.coachId ?? 'moss', units, timezone, goal: draft?.goal ?? null, goalDate: draft?.goalDate || null, targetTimeSeconds: draft?.targetTimeSeconds && Number(draft.targetTimeSeconds) > 0 ? Number(draft.targetTimeSeconds) : null, healthConcern: !!draft?.healthConcern || execution?.snapshot.plan.recommendationState === 'health_hold',
    plan: execution ? { title: `${execution.snapshot.plan.mode === 'demo' ? 'Demo' : 'Authored'} training plan`, state: execution.snapshot.plan.recommendationState, sessions: execution.snapshot.assignments.filter(a => a.plannedDate >= localChatDate(nowMs, timezone) && !execution.resolutions.some(r => r.sessionId === a.logicalSessionId)).slice(0, 14).map(a => {
      let prescription: { target?: { durationSeconds?: number }; purpose?: string; effortCue?: string } = {};
      try { prescription = JSON.parse(a.prescriptionJson); } catch { /* Missing authored details stay unknown. */ }
      const duration = prescription?.target?.durationSeconds;
      return { id: a.logicalSessionId, date: a.plannedDate, title: a.role, durationSeconds: typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? duration : null };
    }) } : null };
  if (await getAuthenticatedAccountId() !== ownerId) throw new Error('Your account changed. Reopen Chat.');
  return buildChatEvidence(activities, context, nowMs);
}
