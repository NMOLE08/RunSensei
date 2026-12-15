import type { SqlDatabase, SqlValue } from '@/data/database';

export type SnapshotRow = Record<string, SqlValue>;
export type AccountSnapshot = { schemaVersion: 1; ownerId: string; tables: Record<string, SnapshotRow[]> };

// Every query is anchored to the authenticated account, including tables whose
// ownership is inherited from a profile, plan, revision, or tracking session.
const ownedTables = [
  'runner_profiles', 'plans', 'activity_logs', 'reminder_records',
  'ai_conversation_state', 'fitness_assessment_drafts', 'fitness_assessments',
  'tracking_sessions', 'research_foundation_blocks', 'research_foundation_outcomes',
  'research_foundation_decisions', 'research_pending_checkins', 'research_guided_progress',
  'guided_cue_preferences', 'guided_cue_events', 'research_weekly_evidence',
  'research_training_episodes', 'tracking_metric_edges', 'tracking_km_splits',
  'tracking_gps_state', 'tracking_gps_diagnostic_sessions', 'tracking_gps_diagnostic_events',
  'half_marathon_pathway_intents', 'prepared_plan_candidates', 'tracking_activity_deletions',
] as const;

const inheritedTables = [
  ['race_goals', 'profile_id IN (SELECT id FROM runner_profiles WHERE owner_id = ?)'],
  ['availability', 'profile_id IN (SELECT id FROM runner_profiles WHERE owner_id = ?)'],
  ['plan_revisions', 'plan_id IN (SELECT id FROM plans WHERE owner_id = ?)'],
  ['logical_sessions', 'plan_id IN (SELECT id FROM plans WHERE owner_id = ?)'],
  ['adjustment_proposals', 'plan_id IN (SELECT id FROM plans WHERE owner_id = ?)'],
  ['plan_review_state', 'plan_id IN (SELECT id FROM plans WHERE owner_id = ?)'],
  ['session_assignments', 'revision_id IN (SELECT r.id FROM plan_revisions r JOIN plans p ON p.id = r.plan_id WHERE p.owner_id = ?)'],
  ['session_resolutions', 'session_id IN (SELECT s.id FROM logical_sessions s JOIN plans p ON p.id = s.plan_id WHERE p.owner_id = ?)'],
  ['tracking_points', 'session_id IN (SELECT id FROM tracking_sessions WHERE owner_id = ?)'],
] as const;

export const snapshotTables = [...ownedTables, ...inheritedTables.map(([name]) => name), 'app_settings'] as const;
const tableSet = new Set<string>(snapshotTables);

export async function captureAccountSnapshot(db: SqlDatabase, ownerId: string): Promise<AccountSnapshot> {
  const tables: Record<string, SnapshotRow[]> = {};
  for (const table of ownedTables) tables[table] = await db.getAll<SnapshotRow>(`SELECT * FROM ${table} WHERE owner_id = ?`, [ownerId]);
  for (const [table, where] of inheritedTables) tables[table] = await db.getAll<SnapshotRow>(`SELECT * FROM ${table} WHERE ${where}`, [ownerId]);
  tables.app_settings = await db.getAll<SnapshotRow>('SELECT * FROM app_settings WHERE key IN (?, ?)', [`tracker:${ownerId}:units`, `reminders_enabled:${ownerId}`]);
  // Local account metadata can be restored from Supabase Auth. Device-only
  // notification IDs, active GPS bindings, model paths, and global settings
  // must not move to a different installation.
  tables.reminder_records = tables.reminder_records.map(({ native_notification_id: _native, ...row }) => ({ ...row, native_notification_id: null }));
  return { schemaVersion: 1, ownerId, tables };
}

export function snapshotHasTrainingData(snapshot: AccountSnapshot): boolean {
  return Object.entries(snapshot.tables).some(([table, rows]) => table !== 'app_settings' && rows.length > 0);
}

export function validateAccountSnapshot(value: unknown, ownerId: string): AccountSnapshot {
  if (!value || typeof value !== 'object') throw new Error('Invalid cloud backup');
  const snapshot = value as AccountSnapshot;
  if (snapshot.schemaVersion !== 1 || snapshot.ownerId !== ownerId || !snapshot.tables || typeof snapshot.tables !== 'object') throw new Error('Cloud backup belongs to another account or version');
  for (const [table, rows] of Object.entries(snapshot.tables)) {
    if (!tableSet.has(table) || !Array.isArray(rows)) throw new Error('Invalid cloud backup table');
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid cloud backup row');
      if ('owner_id' in row && row.owner_id !== ownerId) throw new Error('Cloud backup contains a different account');
    }
  }
  const ids = (table: string) => new Set((snapshot.tables[table] ?? []).map((row) => row.id));
  const profiles = ids('runner_profiles');
  const plans = ids('plans');
  const revisions = ids('plan_revisions');
  const sessions = ids('logical_sessions');
  const tracking = ids('tracking_sessions');
  const attached = (table: string, field: string, parents: Set<SqlValue>) => {
    if ((snapshot.tables[table] ?? []).some((row) => !parents.has(row[field]))) throw new Error(`Cloud backup has an unowned ${table} row`);
  };
  attached('race_goals', 'profile_id', profiles);
  attached('availability', 'profile_id', profiles);
  for (const table of ['plan_revisions', 'logical_sessions', 'adjustment_proposals', 'plan_review_state']) attached(table, 'plan_id', plans);
  attached('session_assignments', 'revision_id', revisions);
  attached('session_resolutions', 'session_id', sessions);
  attached('tracking_points', 'session_id', tracking);
  if ((snapshot.tables.app_settings ?? []).some((row) => ![`tracker:${ownerId}:units`, `reminders_enabled:${ownerId}`].includes(String(row.key)))) throw new Error('Cloud backup contains a different account setting');
  return snapshot;
}

// Parents come before descendants. Restore is used only for a newly empty
// account database; INSERT OR IGNORE keeps a concurrent local write intact.
const restoreOrder = [
  'runner_profiles', 'race_goals', 'availability', 'plans', 'plan_revisions',
  'logical_sessions', 'session_assignments', 'session_resolutions',
  'adjustment_proposals', 'plan_review_state', 'activity_logs', 'reminder_records',
  'fitness_assessment_drafts', 'fitness_assessments', 'ai_conversation_state',
  'tracking_sessions', 'tracking_points', 'tracking_metric_edges', 'tracking_km_splits',
  'tracking_gps_state', 'tracking_gps_diagnostic_sessions', 'tracking_gps_diagnostic_events',
  'research_foundation_blocks', 'research_foundation_outcomes', 'research_foundation_decisions',
  'research_pending_checkins', 'research_guided_progress', 'guided_cue_preferences',
  'guided_cue_events', 'research_weekly_evidence', 'research_training_episodes',
  'half_marathon_pathway_intents', 'prepared_plan_candidates', 'tracking_activity_deletions', 'app_settings',
] as const;

export async function restoreAccountSnapshot(db: SqlDatabase, value: unknown, ownerId: string): Promise<void> {
  const snapshot = validateAccountSnapshot(value, ownerId);
  // Apply deletion intent before restoring any row. The cloud may contain a
  // backup created before the deletion, but it must never resurrect that
  // activity or its linked history/evidence once the tombstone is present.
  const deleted = new Set((snapshot.tables.tracking_activity_deletions ?? []).map(row => String(row.activity_id)));
  if (deleted.size) {
    const withoutDeletedActivities: Record<string, SnapshotRow[]> = { ...snapshot.tables };
    const activityRows: Record<string, (row: SnapshotRow) => boolean> = {
      tracking_sessions: row => deleted.has(String(row.id)),
      tracking_points: row => deleted.has(String(row.session_id)),
      tracking_metric_edges: row => deleted.has(String(row.session_id)),
      tracking_km_splits: row => deleted.has(String(row.session_id)),
      tracking_gps_state: row => deleted.has(String(row.session_id)),
      tracking_gps_diagnostic_sessions: row => deleted.has(String(row.session_id)),
      tracking_gps_diagnostic_events: row => deleted.has(String(row.session_id)),
      activity_logs: row => deleted.has(String(row.session_id)),
      research_pending_checkins: row => deleted.has(String(row.activity_id)),
      research_foundation_outcomes: row => deleted.has(String(row.activity_id).replace(/^tracking:/, '')),
      research_guided_progress: row => deleted.has(String(row.tracking_session_id)),
      guided_cue_events: row => deleted.has(String(row.session_id)),
    };
    for (const [table, isDeleted] of Object.entries(activityRows)) {
      withoutDeletedActivities[table] = (withoutDeletedActivities[table] ?? []).filter(row => !isDeleted(row));
    }
    snapshot.tables = withoutDeletedActivities;
  }
  const restore = async (writer: SqlDatabase) => {
    for (const table of restoreOrder) {
      const columns = await writer.getAll<{ name: string }>(`PRAGMA table_info(${table})`);
      const allowed = new Set(columns.map(({ name }) => name));
      for (const raw of snapshot.tables[table] ?? []) {
        const row = { ...raw };
        if (table === 'tracking_sessions' && ['preparing', 'recording', 'paused', 'finishing'].includes(String(row.state))) {
          row.state = 'interrupted'; row.status_reason = 'restored_on_new_device';
        }
        const names = Object.keys(row);
        if (!names.length || names.some((name) => !allowed.has(name))) throw new Error('Cloud backup has unknown columns');
        await writer.run(`INSERT OR IGNORE INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`, names.map((name) => row[name]));
      }
    }
  };
  if (db.exclusiveTransaction) await db.exclusiveTransaction(restore);
  else await db.transaction(() => restore(db));
}
