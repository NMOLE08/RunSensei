import type { SqlDatabase, SqlValue } from '@/data/database';
import { captureAccountSnapshot, restoreAccountSnapshot, validateAccountSnapshot } from '@/services/account/accountDataSnapshot';

const owner = 'account-a';
function fakeDatabase(rows: Record<string, Record<string, SqlValue>[]> = {}) {
  const reads: { sql: string; params: SqlValue[] }[] = [];
  const writes: { sql: string; params: SqlValue[] }[] = [];
  const db: SqlDatabase = {
    run: async (sql, params = []) => { writes.push({ sql, params }); return { changes: 1, lastInsertRowId: 0 }; },
    getFirst: async () => null,
    getAll: async <T>(sql: string, params: SqlValue[] = []) => {
      reads.push({ sql, params });
      if (sql.startsWith('PRAGMA table_info(')) return Object.keys(rows[sql.slice(18, -1)]?.[0] ?? {}).map((name) => ({ name })) as T[];
      const table = sql.match(/^SELECT \* FROM ([a-z_]+)/)?.[1] ?? '';
      return (rows[table] ?? []) as T[];
    },
    transaction: async <T>(operation: () => Promise<T>) => operation(),
  };
  return { db, reads, writes };
}

it('scopes every exported table to the selected account and includes raw GPS points', async () => {
  const { db, reads } = fakeDatabase({ tracking_sessions: [{ id: 'run-a', owner_id: owner, state: 'saved' }], tracking_points: [{ id: 'point-a', session_id: 'run-a', latitude: 1, longitude: 2 }] });
  const snapshot = await captureAccountSnapshot(db, owner);
  expect(snapshot.tables.tracking_points).toHaveLength(1);
  expect(snapshot.tables.tracking_sessions).toHaveLength(1);
  expect(reads.every(({ params }) => params.includes(owner) || params.some((value) => typeof value === 'string' && value.includes(owner)))).toBe(true);
});

it('rejects another account and unowned GPS points before any restore write', async () => {
  const other = { schemaVersion: 1, ownerId: owner, tables: { tracking_sessions: [{ id: 'run-b', owner_id: 'account-b' }] } };
  expect(() => validateAccountSnapshot(other, owner)).toThrow('different account');
  const unownedPoint = { schemaVersion: 1, ownerId: owner, tables: { tracking_points: [{ id: 'point-b', session_id: 'run-b' }] } };
  const { db, writes } = fakeDatabase();
  await expect(restoreAccountSnapshot(db, unownedPoint, owner)).rejects.toThrow('unowned tracking_points');
  expect(writes).toHaveLength(0);
});

it('restores an unfinished recording as interrupted on a new phone', async () => {
  const snapshot = { schemaVersion: 1, ownerId: owner, tables: { tracking_sessions: [{ id: 'run-a', owner_id: owner, state: 'recording', status_reason: null }] } };
  const { db, writes } = fakeDatabase({ tracking_sessions: snapshot.tables.tracking_sessions });
  await restoreAccountSnapshot(db, snapshot, owner);
  expect(writes.find(({ sql }) => sql.includes('tracking_sessions'))?.params).toContain('interrupted');
});
