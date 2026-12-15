import type { SqlDatabase } from './database';

/** A durable queue item for an owner-scoped saved activity deletion. */
export type TrackingActivityDeletion = { activity_id: string; deleted_at: string; backup_synced_at: string | null; archive_deleted_at: string | null };

/**
 * Delete one saved activity and its evidence as one local transaction. The
 * tombstone is written first and is retained after remote cleanup so backups
 * and deferred cloud operations cannot restore the activity.
 */
export async function deleteOwnedSavedActivity(db: SqlDatabase, ownerId: string, activityId: string, deletedAt: string): Promise<boolean> {
  if (!ownerId || !activityId) throw new Error('Invalid activity deletion request');
  const remove = async (writer: SqlDatabase) => {
    const row = await writer.getFirst<{ state: string }>('SELECT state FROM tracking_sessions WHERE id = ? AND owner_id = ?', [activityId, ownerId]);
    if (row && row.state !== 'saved') throw new Error('An activity can only be deleted after it has been saved');
    const binding = await writer.getFirst<{ session_id: string }>('SELECT session_id FROM tracking_active_gps_binding WHERE owner_id = ? AND session_id = ?', [ownerId, activityId]);
    if (binding) throw new Error('An activity cannot be deleted while GPS recording is attached to it');
    if (!row) {
      // Cloud-only history items still need a local durable deletion request.
      await writer.run('INSERT OR IGNORE INTO tracking_activity_deletions(owner_id, activity_id, deleted_at) VALUES (?, ?, ?)', [ownerId, activityId, deletedAt]);
      return false;
    }

    await writer.run('INSERT INTO tracking_activity_deletions(owner_id, activity_id, deleted_at) VALUES (?, ?, ?) ON CONFLICT(owner_id, activity_id) DO UPDATE SET deleted_at = excluded.deleted_at', [ownerId, activityId, deletedAt]);
    await writer.run('DELETE FROM activity_logs WHERE owner_id = ? AND session_id = ?', [ownerId, activityId]);
    await writer.run('DELETE FROM research_pending_checkins WHERE owner_id = ? AND activity_id = ?', [ownerId, activityId]);
    await writer.run('DELETE FROM research_foundation_outcomes WHERE owner_id = ? AND activity_id = ?', [ownerId, `tracking:${activityId}`]);
    await writer.run('DELETE FROM research_guided_progress WHERE owner_id = ? AND tracking_session_id = ?', [ownerId, activityId]);
    await writer.run('DELETE FROM guided_cue_events WHERE owner_id = ? AND session_id = ?', [ownerId, activityId]);
    await writer.run('DELETE FROM tracking_km_splits WHERE session_id = ? AND owner_id = ?', [activityId, ownerId]);
    await writer.run('DELETE FROM tracking_metric_edges WHERE session_id = ? AND owner_id = ?', [activityId, ownerId]);
    await writer.run('DELETE FROM tracking_gps_state WHERE session_id = ? AND owner_id = ?', [activityId, ownerId]);
    await writer.run('DELETE FROM tracking_gps_diagnostic_events WHERE session_id = ? AND owner_id = ?', [activityId, ownerId]);
    await writer.run('DELETE FROM tracking_gps_diagnostic_sessions WHERE session_id = ? AND owner_id = ?', [activityId, ownerId]);
    // tracking_points has no owner column; ownership is proven by the exact
    // owner-scoped parent row read above and only this session's points go.
    await writer.run('DELETE FROM tracking_points WHERE session_id = ?', [activityId]);
    await writer.run('DELETE FROM tracking_sessions WHERE id = ? AND owner_id = ? AND state = \'saved\'', [activityId, ownerId]);
    return true;
  };
  if (db.exclusiveTransaction) return db.exclusiveTransaction(remove, 'immediate');
  let removed = false;
  await db.transaction(async () => { removed = await remove(db); });
  return removed;
}

export async function listTrackingActivityDeletions(db: SqlDatabase, ownerId: string): Promise<TrackingActivityDeletion[]> {
  return db.getAll<TrackingActivityDeletion>('SELECT activity_id, deleted_at, backup_synced_at, archive_deleted_at FROM tracking_activity_deletions WHERE owner_id = ? ORDER BY deleted_at, activity_id', [ownerId]);
}

export async function markActivityDeletionSynced(db: SqlDatabase, ownerId: string, activityId: string, at: string): Promise<void> {
  await db.run('UPDATE tracking_activity_deletions SET backup_synced_at = COALESCE(backup_synced_at, ?) WHERE owner_id = ? AND activity_id = ?', [at, ownerId, activityId]);
}

export async function markActivityArchiveDeleted(db: SqlDatabase, ownerId: string, activityId: string, at: string): Promise<void> {
  await db.run('UPDATE tracking_activity_deletions SET archive_deleted_at = COALESCE(archive_deleted_at, ?) WHERE owner_id = ? AND activity_id = ?', [at, ownerId, activityId]);
}
