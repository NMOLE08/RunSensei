import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { localMutationVersion } from '@/data/localMutationVersion';
import { migrate } from '@/data/migrations';
import { supabase } from '@/services/auth/supabase';
import { captureAccountSnapshot, restoreAccountSnapshot, snapshotHasTrainingData, snapshotTables, type AccountSnapshot, type SnapshotRow } from './accountDataSnapshot';

type BackupManifest = { backup_id: string; generation: number; chunk_count: number; schema_version: number };
type BackupItem = { table: string; row: SnapshotRow };
type BackupChunk = { schemaVersion: 1; ownerId: string; items: BackupItem[] };

const CHUNK_MAX_ROWS = 500;
const CHUNK_MAX_CHARS = 160_000;
const inFlight = new Map<string, Promise<void>>();
const lastUploadedMutation = new Map<string, number>();

class CloudBackupConflictError extends Error {
  constructor() {
    super('Cloud backup differs from this phone. Backup is paused and both copies were kept.');
    this.name = 'CloudBackupConflictError';
  }
}

/** Restore a fresh account when possible. A conflict leaves the phone usable. */
export async function initializeAccountBackup(ownerId: string): Promise<string | null> {
  if (await hasLocalBackupMarker(ownerId)) return null;
  try {
    await syncAccountData(ownerId);
    return null;
  } catch (error) {
    if (error instanceof CloudBackupConflictError) return error.message;
    throw error;
  }
}

export async function hasLocalBackupMarker(ownerId: string): Promise<boolean> {
  const db = await openAppDatabase();
  await migrate(db, new Date().toISOString());
  const row = await db.getFirst<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [`cloud_backup_id:${ownerId}`]);
  return !!row?.value;
}

function chunksFor(snapshot: AccountSnapshot): BackupChunk[] {
  const chunks: BackupChunk[] = [];
  let current: BackupItem[] = [];
  let chars = 0;
  for (const [table, rows] of Object.entries(snapshot.tables)) for (const row of rows) {
    const item = { table, row };
    const size = JSON.stringify(item).length;
    if (current.length && (current.length >= CHUNK_MAX_ROWS || chars + size > CHUNK_MAX_CHARS)) {
      chunks.push({ schemaVersion: 1, ownerId: snapshot.ownerId, items: current }); current = []; chars = 0;
    }
    current.push(item); chars += size;
  }
  chunks.push({ schemaVersion: 1, ownerId: snapshot.ownerId, items: current });
  return chunks;
}

async function manifestFor(ownerId: string): Promise<BackupManifest | null> {
  const { data, error } = await supabase.from('account_backup_manifests').select('backup_id,generation,chunk_count,schema_version').eq('user_id', ownerId).maybeSingle();
  if (error) throw error;
  return data as BackupManifest | null;
}

async function download(ownerId: string, manifest: BackupManifest): Promise<AccountSnapshot> {
  if (manifest.schema_version !== 1 || manifest.chunk_count < 1) throw new Error('Cloud backup version is unsupported');
  const tables: Record<string, SnapshotRow[]> = Object.create(null);
  for (let offset = 0; offset < manifest.chunk_count; offset += 100) {
    const { data, error } = await supabase.from('account_backup_chunks').select('chunk_index,payload').eq('user_id', ownerId).eq('backup_id', manifest.backup_id).order('chunk_index').range(offset, Math.min(offset + 99, manifest.chunk_count - 1));
    if (error) throw error;
    if (!data || data.length !== Math.min(100, manifest.chunk_count - offset)) throw new Error('Cloud backup is incomplete');
    let expectedIndex = offset;
    for (const entry of data) {
      if (entry.chunk_index !== expectedIndex++) throw new Error('Cloud backup chunks are out of order');
      const chunk = entry.payload as BackupChunk;
      if (chunk.schemaVersion !== 1 || chunk.ownerId !== ownerId || !Array.isArray(chunk.items)) throw new Error('Cloud backup chunk belongs to another account');
      for (const item of chunk.items) {
        if (!snapshotTables.includes(item.table as typeof snapshotTables[number]) || !item.row || typeof item.row !== 'object') throw new Error('Cloud backup contains an invalid row');
        (tables[item.table] ??= []).push(item.row);
      }
    }
  }
  // Activity archive tombstones live outside the account-backup generation.
  // Merge them before restore so an old backup cannot resurrect a cloud-only
  // activity or any local evidence associated with it.
  const deletionRows: { activity_id: string; deleted_at: string }[] = [];
  let deletionError: { code?: string; message?: string } | null = null;
  for (let offset = 0; ; offset += 500) {
    const result = await supabase.from('account_activity_archive_deletions')
      .select('activity_id,deleted_at').eq('user_id', ownerId)
      .order('activity_id', { ascending: true }).range(offset, offset + 499);
    if (result.error) { deletionError = result.error; break; }
    deletionRows.push(...(result.data ?? []));
    if (!result.data || result.data.length < 500) break;
  }
  // A project that has not deployed the archive-tombstone migration yet can
  // still restore safely from account-backup tombstones. Unknown/network errors
  // fail closed instead of restoring a snapshot without deletion filtering.
  const missingDeletionTable = deletionError && ['PGRST205', '42P01'].includes(deletionError.code ?? '');
  if (deletionError && !missingDeletionTable) throw deletionError;
  const localDeletions = tables.tracking_activity_deletions ??= [];
  const known = new Set(localDeletions.map(row => String(row.activity_id)));
  for (const row of deletionRows) if (!known.has(String(row.activity_id))) {
    localDeletions.push({ owner_id: ownerId, activity_id: String(row.activity_id), deleted_at: String(row.deleted_at), backup_synced_at: null, archive_deleted_at: String(row.deleted_at) });
  }
  return { schemaVersion: 1, ownerId, tables };
}

async function runSync(ownerId: string): Promise<void> {
  const db = await openAppDatabase();
  await migrate(db, new Date().toISOString());
  const remote = await manifestFor(ownerId);
  const localMarker = await db.getFirst<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [`cloud_backup_id:${ownerId}`]);
  if (remote && localMarker?.value === remote.backup_id && lastUploadedMutation.get(ownerId) === localMutationVersion()) return;
  // Record the mutation generation before reading the snapshot. A delete that
  // commits during capture must remain pending for the catch-up publication.
  const mutationAtCapture = localMutationVersion();
  const snapshot = await captureAccountSnapshot(db, ownerId);
  if (remote && localMarker?.value !== remote.backup_id) {
    if (snapshotHasTrainingData(snapshot)) throw new CloudBackupConflictError();
    await restoreAccountSnapshot(db, await download(ownerId, remote), ownerId);
    await db.run('INSERT OR REPLACE INTO app_settings (key,value) VALUES (?,?)', [`cloud_backup_id:${ownerId}`, remote.backup_id]);
    lastUploadedMutation.set(ownerId, localMutationVersion());
    return;
  }
  if (!snapshotHasTrainingData(snapshot)) return;
  if (remote && lastUploadedMutation.get(ownerId) === mutationAtCapture) return;
  const backupId = `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  const chunks = chunksFor(snapshot);
  for (let i = 0; i < chunks.length; i += 3) {
    const { error } = await supabase.from('account_backup_chunks').insert(chunks.slice(i, i + 3).map((payload, index) => ({ user_id: ownerId, backup_id: backupId, chunk_index: i + index, payload })));
    if (error) throw error;
  }
  const { error } = await supabase.rpc('publish_own_account_backup', { p_backup_id: backupId, p_expected_generation: remote?.generation ?? 0, p_chunk_count: chunks.length });
  if (error) throw error;
  const beforeMarker = localMutationVersion();
  await db.run('INSERT OR REPLACE INTO app_settings (key,value) VALUES (?,?)', [`cloud_backup_id:${ownerId}`, backupId]);
  lastUploadedMutation.set(ownerId, beforeMarker === mutationAtCapture ? localMutationVersion() : mutationAtCapture);
  // Publication is durable before cleanup. A failed cleanup can be retried by
  // the next backup and must not invalidate the newly published snapshot.
  const staleBefore = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  void supabase.from('account_backup_chunks').delete().eq('user_id', ownerId).neq('backup_id', backupId).lt('created_at', staleBefore).then(() => undefined, () => undefined);
}

export function syncAccountData(ownerId: string, catchUp = false): Promise<void> {
  const existing = inFlight.get(ownerId);
  // A recording can keep adding GPS points throughout an upload. Let the
  // next scheduled or explicit sync pick those up instead of recursing forever.
  if (existing) return catchUp ? existing.then(() => syncAccountData(ownerId)) : existing;
  const task = runSync(ownerId).finally(() => { if (inFlight.get(ownerId) === task) inFlight.delete(ownerId); });
  inFlight.set(ownerId, task);
  return task;
}
