import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import type { SqlDatabase } from '@/data/database';
import { archiveSavedActivity, captureSavedActivity } from './accountActivityArchive';

export const ACTIVITY_CACHE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export function activityCacheCutoff(nowMs: number): number { return nowMs - ACTIVITY_CACHE_DAYS * DAY_MS; }

type Candidate = { id: string; ended_at_ms: number };

/** Older saved activities leave SQLite only after a complete cloud readback. */
export async function archiveOldActivities(ownerId: string, limit = 5, nowMs = Date.now()): Promise<number> {
  if (!ownerId || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('Invalid activity archive request');
  const db = await openAppDatabase();
  await migrate(db, new Date(nowMs).toISOString());
  const cutoff = activityCacheCutoff(nowMs);
  const candidates = await db.getAll<Candidate>(`SELECT s.id, s.ended_at_ms FROM tracking_sessions s
    WHERE s.owner_id = ? AND s.state = 'saved' AND s.ended_at_ms < ?
      AND (s.planned_session_id IS NULL OR s.feedback_json IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM research_pending_checkins p WHERE p.owner_id = s.owner_id AND p.activity_id = s.id)
    ORDER BY s.ended_at_ms LIMIT ?`, [ownerId, cutoff, limit]);
  let removed = 0;
  for (const candidate of candidates) {
    const verified = await archiveSavedActivity(db, ownerId, candidate.id);
    const evict = async (writer: SqlDatabase) => {
      const current = await writer.getFirst<{ state: string; ended_at_ms: number; planned_session_id: string | null; feedback_json: string | null }>('SELECT state, ended_at_ms, planned_session_id, feedback_json FROM tracking_sessions WHERE id = ? AND owner_id = ?', [candidate.id, ownerId]);
      const pending = await writer.getFirst<{ activity_id: string }>('SELECT activity_id FROM research_pending_checkins WHERE owner_id = ? AND activity_id = ?', [ownerId, candidate.id]);
      if (!current || current.state !== 'saved' || current.ended_at_ms !== candidate.ended_at_ms || current.ended_at_ms >= cutoff || pending || (current.planned_session_id && current.feedback_json === null)) return false;
      const latest = await captureSavedActivity(writer, ownerId, candidate.id);
      if (JSON.stringify(latest) !== JSON.stringify(verified)) return false;
      await writer.run('DELETE FROM tracking_gps_diagnostic_events WHERE session_id = ? AND owner_id = ?', [candidate.id, ownerId]);
      await writer.run('DELETE FROM tracking_gps_diagnostic_sessions WHERE session_id = ? AND owner_id = ?', [candidate.id, ownerId]);
      await writer.run('DELETE FROM tracking_km_splits WHERE session_id = ? AND owner_id = ?', [candidate.id, ownerId]);
      await writer.run('DELETE FROM tracking_metric_edges WHERE session_id = ? AND owner_id = ?', [candidate.id, ownerId]);
      await writer.run('DELETE FROM tracking_gps_state WHERE session_id = ? AND owner_id = ?', [candidate.id, ownerId]);
      await writer.run('DELETE FROM tracking_points WHERE session_id = ?', [candidate.id]);
      await writer.run('DELETE FROM tracking_sessions WHERE id = ? AND owner_id = ?', [candidate.id, ownerId]);
      return true;
    };
    if (db.exclusiveTransaction ? await db.exclusiveTransaction(evict) : await db.transaction(() => evict(db))) removed++;
  }
  // SQLite does not shrink its main file merely because rows were deleted.
  // Maintenance waits until no recording owns the GPS pipeline, and retries on
  // a later sync if another connection keeps SQLite busy.
  const active = await db.getFirst<{ id: string }>("SELECT id FROM tracking_sessions WHERE state IN ('preparing','recording','paused','finishing') LIMIT 1");
  if (!active) {
    const pages = await db.getFirst<{ page_count: number }>('PRAGMA page_count');
    const free = await db.getFirst<{ freelist_count: number }>('PRAGMA freelist_count');
    if (pages && free && free.freelist_count > 100 && free.freelist_count / pages.page_count > 0.2) {
      await db.run('PRAGMA wal_checkpoint(TRUNCATE)').catch(() => undefined);
      await db.run('VACUUM').catch(() => undefined);
    }
  }
  return removed;
}
