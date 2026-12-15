import type { SqlDatabase } from '@/data/database';
import { supabase } from '@/services/auth/supabase';
import type { SnapshotRow } from './accountDataSnapshot';

const detailTables = [
  'tracking_points', 'tracking_metric_edges', 'tracking_km_splits',
  'tracking_gps_state', 'tracking_gps_diagnostic_sessions',
  'tracking_gps_diagnostic_events',
] as const;
type DetailTable = typeof detailTables[number];
type ArchiveItem = { table: 'tracking_sessions' | DetailTable; row: SnapshotRow };
export type ActivityArchivePart = { schemaVersion: 1; ownerId: string; activityId: string; items: ArchiveItem[] };
export type ActivityArchiveSummary = { schemaVersion: 1; session: SnapshotRow; splits: SnapshotRow[] };
export type ActivityArchiveMetadata = { activity_id: string; ended_at_ms: number; summary: ActivityArchiveSummary; part_count: number };

const MAX_ITEMS = 200;
const MAX_CHARS = 120_000;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  return JSON.stringify(value);
}

function makeParts(ownerId: string, activityId: string, items: ArchiveItem[]): ActivityArchivePart[] {
  const parts: ActivityArchivePart[] = [];
  let current: ArchiveItem[] = [];
  for (const item of items) {
    const candidate = { schemaVersion: 1, ownerId, activityId, items: [...current, item] } as ActivityArchivePart;
    if (current.length && (candidate.items.length > MAX_ITEMS || JSON.stringify(candidate).length > MAX_CHARS)) {
      parts.push({ schemaVersion: 1, ownerId, activityId, items: current });
      current = [item];
    } else current.push(item);
    if (JSON.stringify({ schemaVersion: 1, ownerId, activityId, items: current }).length > MAX_CHARS) throw new Error('One activity row exceeds the cloud part limit');
  }
  parts.push({ schemaVersion: 1, ownerId, activityId, items: current });
  return parts;
}

export async function captureSavedActivity(db: SqlDatabase, ownerId: string, activityId: string): Promise<{ summary: ActivityArchiveSummary; parts: ActivityArchivePart[] }> {
  const session = await db.getFirst<SnapshotRow>("SELECT * FROM tracking_sessions WHERE id = ? AND owner_id = ? AND state = 'saved'", [activityId, ownerId]);
  if (!session || session.id !== activityId || session.owner_id !== ownerId || session.state !== 'saved' || typeof session.ended_at_ms !== 'number') throw new Error('Saved activity is unavailable for this account');
  const items: ArchiveItem[] = [{ table: 'tracking_sessions', row: session }];
  const rowsByTable: Partial<Record<DetailTable, SnapshotRow[]>> = {};
  for (const table of detailTables) {
    const rows = await db.getAll<SnapshotRow>(`SELECT * FROM ${table} WHERE session_id = ?${table === 'tracking_points' ? '' : ' AND owner_id = ?'} ORDER BY ${table === 'tracking_points' ? 'timestamp_ms' : table === 'tracking_metric_edges' ? 'observation_timestamp_ms' : table === 'tracking_km_splits' ? 'kilometre' : table === 'tracking_gps_diagnostic_events' ? 'sequence' : 'session_id'}`, table === 'tracking_points' ? [activityId] : [activityId, ownerId]);
    for (const row of rows) {
      if (row.session_id !== activityId || ('owner_id' in row && row.owner_id !== ownerId)) throw new Error('Activity contains another account’s evidence');
      items.push({ table, row });
    }
    rowsByTable[table] = rows;
  }
  return { summary: { schemaVersion: 1, session, splits: rowsByTable.tracking_km_splits ?? [] }, parts: makeParts(ownerId, activityId, items) };
}

async function archiveMetadata(ownerId: string, activityId: string): Promise<ActivityArchiveMetadata | null> {
  const { data, error } = await supabase.from('account_activity_archives').select('activity_id,ended_at_ms,summary,part_count').eq('user_id', ownerId).eq('activity_id', activityId).maybeSingle();
  if (error) throw error;
  return data as ActivityArchiveMetadata | null;
}

async function readParts(ownerId: string, activityId: string): Promise<{ part_index: number; payload: ActivityArchivePart }[]> {
  const result: { part_index: number; payload: ActivityArchivePart }[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabase.from('account_activity_archive_parts').select('part_index,payload').eq('user_id', ownerId).eq('activity_id', activityId).order('part_index').range(offset, offset + 99);
    if (error) throw error;
    result.push(...(data ?? []) as { part_index: number; payload: ActivityArchivePart }[]);
    if (!data || data.length < 100) break;
  }
  return result;
}

function verifyParts(expected: ActivityArchivePart[], actual: { part_index: number; payload: ActivityArchivePart }[]): void {
  if (actual.length !== expected.length) throw new Error('Cloud activity archive is incomplete');
  for (let i = 0; i < expected.length; i++) {
    if (actual[i].part_index !== i || canonical(actual[i].payload) !== canonical(expected[i])) throw new Error('Cloud activity archive differs from this phone');
  }
}

/** Upload and read back a saved recording before any caller may evict it locally. */
export async function archiveSavedActivity(db: SqlDatabase, ownerId: string, activityId: string): Promise<{ summary: ActivityArchiveSummary; parts: ActivityArchivePart[] }> {
  const deleted = await db.getFirst<{ activity_id: string }>('SELECT activity_id FROM tracking_activity_deletions WHERE owner_id = ? AND activity_id = ?', [ownerId, activityId]);
  if (deleted) throw new Error('Deleted activity cannot be archived again');
  const local = await captureSavedActivity(db, ownerId, activityId);
  const existing = await archiveMetadata(ownerId, activityId);
  if (!existing) {
    let uploaded = await readParts(ownerId, activityId);
    if (uploaded.some((item) => item.part_index >= local.parts.length || canonical(item.payload) !== canonical(local.parts[item.part_index]))) {
      // A previous upload may have stopped before late diagnostics or feedback
      // were saved. Unpublished parts can be replaced; published ones cannot.
      const { error } = await supabase.from('account_activity_archive_parts').delete().eq('user_id', ownerId).eq('activity_id', activityId);
      if (error) throw error;
      uploaded = [];
    }
    const known = new Set(uploaded.map(({ part_index }) => part_index));
    for (let i = 0; i < local.parts.length; i++) if (!known.has(i)) {
      const { error } = await supabase.from('account_activity_archive_parts').insert({ user_id: ownerId, activity_id: activityId, part_index: i, payload: local.parts[i] });
      if (error) throw error;
    }
    const { error } = await supabase.rpc('publish_own_activity_archive', { p_activity_id: activityId, p_ended_at_ms: local.summary.session.ended_at_ms, p_summary: local.summary, p_part_count: local.parts.length });
    if (error) throw error;
  }
  const published = await archiveMetadata(ownerId, activityId);
  if (!published || published.part_count !== local.parts.length || published.ended_at_ms !== local.summary.session.ended_at_ms || canonical(published.summary) !== canonical(local.summary)) throw new Error('Published cloud activity differs from this phone');
  verifyParts(local.parts, await readParts(ownerId, activityId));
  const current = await captureSavedActivity(db, ownerId, activityId);
  if (canonical(current.summary) !== canonical(local.summary) || canonical(current.parts) !== canonical(local.parts)) throw new Error('Activity changed during cloud upload; retry before removing local data');
  return current;
}

export async function listArchivedActivities(ownerId: string, offset = 0, pageSize = 50): Promise<ActivityArchiveMetadata[]> {
  if (offset < 0 || pageSize < 1 || pageSize > 100) throw new Error('Invalid archive page');
  const { data, error } = await supabase.from('account_activity_archives').select('activity_id,ended_at_ms,summary,part_count').eq('user_id', ownerId).order('ended_at_ms', { ascending: false }).order('activity_id').range(offset, offset + pageSize - 1);
  if (error) throw error;
  return data as ActivityArchiveMetadata[];
}

export async function readArchivedActivity(ownerId: string, activityId: string): Promise<{ metadata: ActivityArchiveMetadata; parts: ActivityArchivePart[] } | null> {
  const metadata = await archiveMetadata(ownerId, activityId);
  if (!metadata) return null;
  const rows = await readParts(ownerId, activityId);
  if (rows.length !== metadata.part_count || rows.some((row, index) => row.part_index !== index || row.payload.ownerId !== ownerId || row.payload.activityId !== activityId || row.payload.schemaVersion !== 1)) throw new Error('Cloud activity archive is incomplete');
  return { metadata, parts: rows.map((row) => row.payload) };
}

/** Remove the published marker first so the owner's part-delete policy opens. */
export async function deleteArchivedActivity(ownerId: string, activityId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_own_activity_archive', { p_expected_owner: ownerId, p_activity_id: activityId });
  if (error) throw error;
}

/** Used only after the deletion tombstone is durably published to the account backup. */
export async function deleteArchivedActivityLegacy(ownerId: string, activityId: string): Promise<void> {
  const initial = await supabase.auth.getUser();
  if (initial.error || initial.data.user?.id !== ownerId) throw new Error('Authenticated account changed before archive deletion');
  const existing = await archiveMetadata(ownerId, activityId);
  const { error: metadataError } = await supabase.from('account_activity_archives').delete().eq('user_id', ownerId).eq('activity_id', activityId);
  if (metadataError) throw metadataError;
  const { error: partsError } = await supabase.from('account_activity_archive_parts').delete().eq('user_id', ownerId).eq('activity_id', activityId);
  if (partsError) throw partsError;
  const current = await supabase.auth.getUser();
  if (current.error || current.data.user?.id !== ownerId) throw new Error('Authenticated account changed during archive deletion');
  const remaining = await archiveMetadata(ownerId, activityId);
  if (remaining) throw new Error('Archive metadata remains after deletion');
  if (existing && !remaining) return;
  const parts = await readParts(ownerId, activityId);
  if (parts.length) throw new Error('Archive parts remain after deletion');
}

export function isArchiveDeleteRpcUnavailable(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'PGRST202';
}
