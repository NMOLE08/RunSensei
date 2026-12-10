import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { TrainingRepository } from '@/data/repositories';
import type { ActivityLog, ResolutionKind } from '@/domain/training/entities';
import { refreshActivePlanReminders } from '@/application/reminderRefresh';
import { requireActiveAccountId } from './localAccount';
import { syncAccountData } from '@/services/account/accountCloudBackup';
import { decodeWorkoutFeedback, encodeWorkoutFeedback } from '@/domain/training/feedback';
import { activeSeconds, validateRecordingTimeline, type RecordingSegment } from '@/domain/tracking/session';
import type { SqlDatabase } from '@/data/database';

export type OutcomeKind = 'as_planned' | 'partial' | 'different_workout' | 'did_not_run';
export interface RecordSessionOutcomeInput {
  planId: string;
  revisionId: string;
  logicalSessionId: string;
  actualDate: `${number}-${number}-${number}`;
  kind: OutcomeKind;
  durationSeconds: number | null;
  distanceMeters: number | null;
  intendedEffort: string | null;
  reportedEffort: string | null;
  source: 'manual' | 'gps' | 'timer_only';
  reasons: string[];
  reviewedConcernFlags: string[];
  previousLogId?: string | null;
  idempotencyKey: string;
  trackedRecordingId?: string | null;
}

export interface OutcomeContext { now(): string; id(prefix: string): string; }
export const deviceOutcomeContext: OutcomeContext = { now: () => new Date().toISOString(), id: (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };

const resolutionByOutcome: Record<OutcomeKind, ResolutionKind> = { as_planned: 'completed', partial: 'partial', different_workout: 'different_activity', did_not_run: 'skipped' };

export async function recordSessionOutcome(repository: TrainingRepository, input: RecordSessionOutcomeInput, context: OutcomeContext = deviceOutcomeContext): Promise<{ saved: boolean; logId: string }> {
  if (input.durationSeconds !== null && input.durationSeconds < 0) throw new Error('Duration cannot be negative');
  if (input.distanceMeters !== null && input.distanceMeters < 0) throw new Error('Distance cannot be negative');
  if (input.kind === 'partial' && input.durationSeconds === null) throw new Error('Partial work requires its actual duration');
  if (input.kind === 'did_not_run' && (input.durationSeconds !== null || input.distanceMeters !== null)) throw new Error('Did not run cannot include fabricated activity values');
  const timestamp = context.now(); const logId = context.id('activity'); const eventId = input.previousLogId ? `correction:${input.previousLogId}:${input.idempotencyKey}` : `outcome:${input.logicalSessionId}:${input.idempotencyKey}`;
  const log: ActivityLog = { id: logId, previousVersionId: input.previousLogId ?? null, sessionId: input.logicalSessionId, actualDate: input.actualDate, durationSeconds: input.durationSeconds, distanceMeters: input.distanceMeters, intendedEffort: input.intendedEffort, reportedEffort: input.reportedEffort, source: input.source, reasonsJson: JSON.stringify(input.reasons), concernFlagsJson: JSON.stringify(input.reviewedConcernFlags), createdAt: timestamp };
  const saved = await repository.recordOutcome({ planId: input.planId, eventId, log, resolution: { id: context.id('resolution'), sessionId: input.logicalSessionId, revisionId: input.revisionId, kind: resolutionByOutcome[input.kind], reason: input.reasons.join('; ') || null, eventId, createdAt: timestamp }, audit: { id: context.id('audit'), actionType: input.previousLogId ? 'activity_corrected' : 'activity_recorded', relatedIdsJson: JSON.stringify([logId, input.logicalSessionId]), occurredAt: timestamp }, recommendationState: input.reviewedConcernFlags.length > 0 ? 'health_hold' : 'needs_review' });
  return { saved, logId };
}
type SavedRecording = {
  mode: 'run' | 'walk';
  status_reason: string | null;
  started_at_ms: number | null;
  ended_at_ms: number | null;
  segments_json: string;
  distance_meters: number | null;
  has_movement: number;
  has_gap: number;
};

async function withRecordingEvidence(database: SqlDatabase, ownerId: string, input: RecordSessionOutcomeInput): Promise<RecordSessionOutcomeInput> {
  const feedback = decodeWorkoutFeedback(input.reportedEffort);
  const cleanFeedback = feedback ? { ...feedback, continuousGps: undefined } : null;
  const sanitized = { ...input, reportedEffort: cleanFeedback ? encodeWorkoutFeedback(cleanFeedback) : input.reportedEffort };
  if (input.kind === 'did_not_run' || !input.trackedRecordingId) return sanitized;
  const row = await database.getFirst<SavedRecording>(
    `SELECT t.mode, t.status_reason, t.started_at_ms, t.ended_at_ms, t.segments_json, t.distance_meters,
      EXISTS (SELECT 1 FROM tracking_metric_edges e WHERE e.owner_id = t.owner_id AND e.session_id = t.id AND e.edge_kind = 'movement') AS has_movement,
      EXISTS (SELECT 1 FROM tracking_metric_edges e WHERE e.owner_id = t.owner_id AND e.session_id = t.id AND e.edge_kind = 'gap') AS has_gap
     FROM tracking_sessions t WHERE t.id = ? AND t.owner_id = ? AND t.planned_session_id = ? AND t.revision_id = ? AND t.state = 'saved'`,
    [input.trackedRecordingId, ownerId, input.logicalSessionId, input.revisionId],
  );
  if (!row || row.ended_at_ms === null) return sanitized;
  let segments: RecordingSegment[];
  try {
    const parsed: unknown = JSON.parse(row.segments_json);
    if (!Array.isArray(parsed) || !validateRecordingTimeline(parsed as RecordingSegment[]).valid) return sanitized;
    segments = parsed as RecordingSegment[];
  } catch {
    return sanitized;
  }
  const durationSeconds = Math.round(activeSeconds(segments, row.ended_at_ms));
  const distanceMeters = row.distance_meters !== null && Number.isFinite(row.distance_meters) ? Math.round(row.distance_meters) : null;
  const source = row.status_reason === 'gps' ? 'gps' : row.status_reason === 'timer_only' ? 'timer_only' : 'manual';
  if (cleanFeedback?.comfortableDistanceMeters && distanceMeters !== null && cleanFeedback.comfortableDistanceMeters > distanceMeters) {
    throw new Error('Comfortable distance cannot exceed the total distance.');
  }
  const continuousGps = source === 'gps' && row.mode === 'run' && segments.length === 1
    && segments[0]?.startedAtMs === row.started_at_ms && segments[0]?.endedAtMs === row.ended_at_ms
    && row.has_movement === 1 && row.has_gap === 0 && durationSeconds > 0 && (distanceMeters ?? 0) > 0;
  const trustedFeedback = continuousGps
    ? encodeWorkoutFeedback({ ...(cleanFeedback ?? { version: 1, comparison: null, exertion: null }), continuousGps: true })
    : sanitized.reportedEffort;
  return { ...sanitized, durationSeconds, distanceMeters, source, reportedEffort: trustedFeedback };
}

export async function recordSessionOutcomeOnDevice(input: RecordSessionOutcomeInput): Promise<{ saved: boolean; logId: string; reminderWarning: string | null }> {
  const ownerId = await requireActiveAccountId();
  const database = await openAppDatabase();
  await migrate(database, new Date().toISOString());
  const repository = new TrainingRepository(database, ownerId);
  const result = await recordSessionOutcome(repository, await withRecordingEvidence(database, ownerId, input));
  if (!result.saved) return { ...result, reminderWarning: null };
  let reminderWarning: string | null = null;
  try {
    await refreshActivePlanReminders(repository);
  } catch {
    reminderWarning = 'Your outcome was saved, but reminders could not be updated yet.';
  }
  try { await syncAccountData(ownerId, true); }
  catch { reminderWarning = `${reminderWarning ? `${reminderWarning} ` : ''}Cloud backup is pending. Your outcome is saved on this phone.`; }
  return { ...result, reminderWarning };
}
