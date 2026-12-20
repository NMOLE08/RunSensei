import { getTrackerOwnerId } from './trackerIdentity';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { activeSeconds, type RecordingSegment, type TrackingMetricVersion } from '@/domain/tracking/session';
import { experimental5kPreviewEnabled } from '@/config/experimental5kPreview';
import { currentResearchOutcomes, type ResearchOutcome } from '@/domain/planning/researchFoundation';
import { loadKmSplits } from '@/data/trackingMetricsRepository';
import type { CompletedKmSplit } from '@/domain/tracking/liveRunMetrics';
import { deleteArchivedActivity, deleteArchivedActivityLegacy, isArchiveDeleteRpcUnavailable, listArchivedActivities, readArchivedActivity, type ActivityArchiveMetadata } from '@/services/account/accountActivityArchive';
import { syncAccountData } from '@/services/account/accountCloudBackup';
import { deleteOwnedSavedActivity, listTrackingActivityDeletions, markActivityArchiveDeleted, markActivityDeletionSynced } from '@/data/trackingActivityDeletionRepository';

type SavedTrackerRow = {
  id: string;
  mode: 'run' | 'walk';
  started_at_ms: number;
  ended_at_ms: number;
  checkpoint_at_ms: number;
  segments_json: string;
  distance_meters: number | null;
  status_reason: string | null;
  metric_version: TrackingMetricVersion;
};

export interface TrackerHistoryItem {
  id: string;
  storage?: 'phone' | 'cloud';
  mode: 'run' | 'walk';
  startedAtMs: number;
  endedAtMs: number;
  activeSeconds: number;
  elapsedSeconds: number;
  distanceMeters: number | null;
  gps: boolean;
  metricVersion: TrackingMetricVersion;
  completedKmSplits: readonly CompletedKmSplit[] | null;
  researchFeedback?: { plannedDate: string; status: string; difficulty: string | null; rpe: number | null; fatigue: string | null; discomfort: string | null; note: string | null };
}
export type PendingResearchCheckin = { activityId: string; blockId: string; assignmentId: string; plannedDate: string };

async function database() { const db = await openAppDatabase(); await migrate(db, new Date().toISOString()); return db; }
const deletionCleanupByOwner = new Map<string, Promise<void>>();

function mapRow(row: SavedTrackerRow): TrackerHistoryItem {
  const segments = JSON.parse(row.segments_json) as RecordingSegment[];
  return {
    id: row.id,
    storage: 'phone',
    mode: row.mode,
    startedAtMs: row.started_at_ms,
    endedAtMs: row.ended_at_ms,
    activeSeconds: activeSeconds(segments, row.ended_at_ms ?? row.checkpoint_at_ms),
    elapsedSeconds: Math.max(0, (row.ended_at_ms - row.started_at_ms) / 1000),
    distanceMeters: row.distance_meters,
    gps: row.status_reason !== 'timer_only',
    metricVersion: row.metric_version,
    completedKmSplits: null,
  };
}

function mapArchived(row: ActivityArchiveMetadata, ownerId: string): TrackerHistoryItem {
  const session = row.summary?.session;
  if (row.summary?.schemaVersion !== 1 || session?.id !== row.activity_id || session.owner_id !== ownerId || session.state !== 'saved') throw new Error('Cloud activity belongs to another account or is invalid');
  const mapped = mapRow(session as unknown as SavedTrackerRow);
  const splits = (row.summary.splits ?? []).map((split) => ({
    id: String(split.id), kilometre: Number(split.kilometre), crossingActiveMs: Number(split.crossing_active_ms),
    durationMs: Number(split.duration_ms), paceSecPerKm: Number(split.pace_sec_per_km),
    gpsCoverage: split.gps_coverage as CompletedKmSplit['gpsCoverage'], metricVersion: Number(split.metric_version) as CompletedKmSplit['metricVersion'], splitVersion: 1 as const,
  }));
  return { ...mapped, storage: 'cloud', completedKmSplits: mapped.metricVersion >= 2 ? splits : null };
}

async function cloudHistory(ownerId: string): Promise<TrackerHistoryItem[]> {
  const result: TrackerHistoryItem[] = [];
  for (let offset = 0; ; offset += 100) {
    const page = await listArchivedActivities(ownerId, offset, 100);
    result.push(...page.map((row) => mapArchived(row, ownerId)));
    if (page.length < 100) break;
  }
  return result;
}

/** Queue remote cleanup without making history reads wait on network calls. */
function scheduleActivityDeletionCleanup(ownerId: string, db: Awaited<ReturnType<typeof database>>): void {
  if (deletionCleanupByOwner.has(ownerId)) return;
  const task = (async () => {
    const pending = await listTrackingActivityDeletions(db, ownerId);
    let backupSynced = pending.every(item => item.backup_synced_at !== null);
    if (pending.some(item => item.backup_synced_at === null)) {
      try {
        await syncAccountData(ownerId, true);
        backupSynced = true;
        const syncedAt = new Date().toISOString();
        for (const item of pending) if (item.backup_synced_at === null) await markActivityDeletionSynced(db, ownerId, item.activity_id, syncedAt);
      } catch { /* Keep these operations pending for the next foreground retry. */ }
    }
    for (const item of pending) {
      if (item.archive_deleted_at === null && backupSynced) {
        try {
          try { await deleteArchivedActivity(ownerId, item.activity_id); }
          catch (error) {
            // Older deployed projects may not have the atomic RPC yet. The
            // backup tombstone is already published, and these owner filters
            // retain the previous authenticated-user RLS boundary.
            if (!isArchiveDeleteRpcUnavailable(error)) throw error;
            await deleteArchivedActivityLegacy(ownerId, item.activity_id);
          }
          await markActivityArchiveDeleted(db, ownerId, item.activity_id, new Date().toISOString());
        } catch { /* Keep this operation pending for the next foreground retry. */ }
      }
    }
  })().finally(() => { if (deletionCleanupByOwner.get(ownerId) === task) deletionCleanupByOwner.delete(ownerId); });
  deletionCleanupByOwner.set(ownerId, task);
  void task.catch(() => undefined);
}

export async function openTrackerHistory(includeCloud = true): Promise<TrackerHistoryItem[]> {
  const ownerId = await getTrackerOwnerId(); const db = await database();
  scheduleActivityDeletionCleanup(ownerId, db);
  const deletionIds = new Set((await listTrackingActivityDeletions(db, ownerId)).map(item => item.activity_id));
  const rows = await db.getAll<SavedTrackerRow>("SELECT id, mode, started_at_ms, ended_at_ms, checkpoint_at_ms, segments_json, distance_meters, status_reason, metric_version FROM tracking_sessions WHERE owner_id = ? AND state = 'saved' ORDER BY started_at_ms DESC", [ownerId]);
  const recent = await Promise.all(rows.filter(row => !deletionIds.has(row.id)).map(async row => ({ ...mapRow(row), completedKmSplits: row.metric_version >= 2 ? await loadKmSplits(db, ownerId, row.id) : null })));
  const archived = includeCloud ? (await cloudHistory(ownerId)).filter(item => !deletionIds.has(item.id)) : [];
  const ids = new Set(recent.map((item) => item.id));
  const items = [...recent, ...archived.filter((item) => !ids.has(item.id))].sort((a, b) => b.startedAtMs - a.startedAtMs);
  if (!experimental5kPreviewEnabled) return items;
  try {
    const [outcomeRows, blockRows] = await Promise.all([
      db.getAll<{ activity_id: string | null; payload_json: string }>('SELECT activity_id, payload_json FROM research_foundation_outcomes WHERE owner_id = ?', [ownerId]),
      db.getAll<{ payload_json: string }>('SELECT payload_json FROM research_foundation_blocks WHERE owner_id = ?', [ownerId]),
    ]);
    const outcomes = currentResearchOutcomes(outcomeRows.map(row => JSON.parse(row.payload_json) as ResearchOutcome));
    const blocks = blockRows.map(row => JSON.parse(row.payload_json) as { id: string; assignments: { assignmentId: string; plannedDate: string }[] });
    return items.map(item => {
      const outcome = outcomes.find(value => value.associatedActivityId === `tracking:${item.id}`);
      if (!outcome) return item;
      const assignment = blocks.find(block => block.id === outcome.blockId)?.assignments.find(value => value.assignmentId === outcome.assignmentId);
      return assignment ? { ...item, researchFeedback: { plannedDate: assignment.plannedDate, status: outcome.record.status, difficulty: outcome.record.difficulty, rpe: outcome.record.rpe, fatigue: outcome.record.fatigue, discomfort: outcome.record.discomfort, note: outcome.record.note } } : item;
    });
  } catch {
    // Keep GPS history readable even if an experimental feedback record is malformed.
    return items;
  }
}

export async function openTrackerHistoryItem(id: string): Promise<TrackerHistoryItem | null> {
  if (experimental5kPreviewEnabled) return (await openTrackerHistory()).find((item) => item.id === id) ?? null;
  const ownerId = await getTrackerOwnerId();
  const db = await database();
  if (await db.getFirst('SELECT activity_id FROM tracking_activity_deletions WHERE owner_id = ? AND activity_id = ?', [ownerId, id])) return null;
  const local = await db.getFirst<SavedTrackerRow>("SELECT id, mode, started_at_ms, ended_at_ms, checkpoint_at_ms, segments_json, distance_meters, status_reason, metric_version FROM tracking_sessions WHERE id = ? AND owner_id = ? AND state = 'saved'", [id, ownerId]);
  if (local) return { ...mapRow(local), completedKmSplits: local.metric_version >= 2 ? await loadKmSplits(db, ownerId, id) : null };
  const archived = await readArchivedActivity(ownerId, id);
  return archived ? mapArchived(archived.metadata, ownerId) : null;
}

/** Pending feedback is recoverable only while its saved GPS activity and owned block still exist. */
export async function openPendingResearchCheckins(): Promise<PendingResearchCheckin[]> {
  if (!experimental5kPreviewEnabled) return [];
  const ownerId = await getTrackerOwnerId(); const db = await database();
  const pending = await db.getAll<{ activity_id: string; block_id: string; assignment_id: string }>('SELECT activity_id, block_id, assignment_id FROM research_pending_checkins WHERE owner_id = ?', [ownerId]);
  const result: PendingResearchCheckin[] = [];
  for (const item of pending) {
    const [activity, block, outcome] = await Promise.all([
      db.getFirst<{ id: string; state: string }>('SELECT id, state FROM tracking_sessions WHERE id = ? AND owner_id = ?', [item.activity_id, ownerId]),
      db.getFirst<{ payload_json: string }>('SELECT payload_json FROM research_foundation_blocks WHERE id = ? AND owner_id = ?', [item.block_id, ownerId]),
      db.getFirst<{ id: string }>('SELECT id FROM research_foundation_outcomes WHERE owner_id = ? AND activity_id = ?', [ownerId, `tracking:${item.activity_id}`]),
    ]);
    if (!activity || activity.state !== 'saved' || !block || outcome) continue;
    const payload = JSON.parse(block.payload_json) as { assignments?: { assignmentId: string; plannedDate: string }[] };
    const assignment = payload.assignments?.find(value => value.assignmentId === item.assignment_id);
    if (assignment) result.push({ activityId: `tracking:${item.activity_id}`, blockId: item.block_id, assignmentId: item.assignment_id, plannedDate: assignment.plannedDate });
  }
  return result;
}

export async function deleteTrackerHistoryItem(id: string): Promise<void> {
  const ownerId = await getTrackerOwnerId(); const db = await database();
  await deleteOwnedSavedActivity(db, ownerId, id, new Date().toISOString());
  // Local removal is complete. Remote publication/deletion proceeds in the
  // background and remains durably queued after any network failure.
  scheduleActivityDeletionCleanup(ownerId, db);
}

export async function exportGuestTrackerData(): Promise<string> {
  const ownerId = await getTrackerOwnerId(); const db = await database();
  const sessions = await db.getAll<Record<string, unknown>>('SELECT * FROM tracking_sessions WHERE owner_id = ? ORDER BY started_at_ms', [ownerId]);
  const ids = sessions.map((item) => String(item.id));
  const points = ids.length === 0 ? [] : (await Promise.all(ids.map((id) => db.getAll<Record<string, unknown>>('SELECT * FROM tracking_points WHERE session_id = ? ORDER BY timestamp_ms', [id])))).flat();
  const metricEdges = ids.length === 0 ? [] : (await Promise.all(ids.map(id => db.getAll<Record<string, unknown>>('SELECT * FROM tracking_metric_edges WHERE owner_id = ? AND session_id = ? ORDER BY observation_timestamp_ms', [ownerId, id])))).flat();
  const splits = ids.length === 0 ? [] : (await Promise.all(ids.map(id => db.getAll<Record<string, unknown>>('SELECT * FROM tracking_km_splits WHERE owner_id = ? AND session_id = ? ORDER BY kilometre', [ownerId, id])))).flat();
  return JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), mode: 'local-guest-tracker', sessions, points, metricEdges, splits }, null, 2);
}

export async function deleteAllGuestTrackerData(): Promise<void> {
  const ownerId = await getTrackerOwnerId(); const db = await database();
  await db.transaction(async () => {
    await db.run('DELETE FROM tracking_active_gps_binding WHERE owner_id = ?', [ownerId]);
    await db.run('DELETE FROM research_pending_checkins WHERE owner_id = ?', [ownerId]);
    const sessions = await db.getAll<{ id: string }>('SELECT id FROM tracking_sessions WHERE owner_id = ?', [ownerId]);
    for (const session of sessions) { await db.run('DELETE FROM tracking_gps_diagnostic_events WHERE session_id = ? AND owner_id = ?', [session.id, ownerId]); await db.run('DELETE FROM tracking_gps_diagnostic_sessions WHERE session_id = ? AND owner_id = ?', [session.id, ownerId]); await db.run('DELETE FROM tracking_km_splits WHERE session_id = ? AND owner_id = ?', [session.id, ownerId]); await db.run('DELETE FROM tracking_metric_edges WHERE session_id = ? AND owner_id = ?', [session.id, ownerId]); await db.run('DELETE FROM tracking_gps_state WHERE session_id = ? AND owner_id = ?', [session.id, ownerId]); await db.run('DELETE FROM tracking_points WHERE session_id = ?', [session.id]); }
    await db.run('DELETE FROM tracking_sessions WHERE owner_id = ?', [ownerId]);
  });
}
