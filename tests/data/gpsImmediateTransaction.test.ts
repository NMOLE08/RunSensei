import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import * as SQLite from 'expo-sqlite';
import { ExpoSqliteDatabase } from '@/data/expoSqliteDatabase';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
function adapter(native: DatabaseSync, path: string) {
  return {
    databasePath: path, options: { enableChangeListener: true },
    execAsync: jest.fn(async (sql: string) => { native.exec(sql); }),
    runAsync: async (sql: string, ...params: number[]) => { const result = native.prepare(sql).run(...params); return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) }; },
    getFirstAsync: async <T>(sql: string) => native.prepare(sql).get() as T,
    closeAsync: jest.fn(async () => { native.close(); }),
    withExclusiveTransactionAsync: jest.fn(async (operation: (transaction: unknown) => Promise<void>) => { await operation(adapter(native, path)); }),
  };
}
let directory: string;
let path: string;
let native: DatabaseSync;
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'torto-immediate-'));
  path = join(directory, 'tracking.db');
  native = new DatabaseSync(path);
  native.exec('CREATE TABLE progress (distance INTEGER); INSERT INTO progress VALUES(0)');
  jest.mocked(SQLite.openDatabaseAsync).mockReset();
});
afterEach(() => { native.close(); rmSync(directory, { recursive: true, force: true }); });

test('two deferred read transactions cannot both upgrade even with busy timeout', () => {
  const other = new DatabaseSync(path);
  try {
    native.exec('PRAGMA busy_timeout=5000; BEGIN'); other.exec('PRAGMA busy_timeout=5000; BEGIN');
    native.prepare('SELECT * FROM progress').all(); other.prepare('SELECT * FROM progress').all();
    native.exec('UPDATE progress SET distance=1');
    expect(() => other.exec('UPDATE progress SET distance=2')).toThrow('database is locked');
    other.exec('ROLLBACK'); native.exec('COMMIT');
  } finally { other.close(); }
});

test('immediate mode waits for a worker writer before reading and then commits and closes its own connection', async () => {
  const isolated = adapter(new DatabaseSync(path), path);
  jest.mocked(SQLite.openDatabaseAsync).mockResolvedValueOnce(isolated as unknown as SQLite.SQLiteDatabase);
  const base = adapter(native, path);
  const writer = new Worker(`
    const { DatabaseSync } = require('node:sqlite');
    const { parentPort, workerData } = require('node:worker_threads');
    const db = new DatabaseSync(workerData);
    db.exec('BEGIN IMMEDIATE; UPDATE progress SET distance=10');
    parentPort.once('message', () => setTimeout(() => { db.exec('COMMIT'); db.close(); parentPort.close(); }, 100));
    parentPort.postMessage('locked');
  `, { eval: true, workerData: path });
  try {
    await new Promise<void>((resolve, reject) => { writer.once('message', () => resolve()); writer.once('error', reject); });
    writer.postMessage('release');
    const result = await new ExpoSqliteDatabase(base as unknown as SQLite.SQLiteDatabase).exclusiveTransaction(async scoped => {
      const previous = await scoped.getFirst<{ distance: number }>('SELECT distance FROM progress');
      await scoped.run('UPDATE progress SET distance=?', [previous!.distance + 1]);
      return previous!.distance;
    }, 'immediate');
    expect(result).toBe(10);
    expect(native.prepare('SELECT distance FROM progress').get()).toEqual({ distance: 11 });
    expect(SQLite.openDatabaseAsync).toHaveBeenCalledWith('tracking.db', { enableChangeListener: true, useNewConnection: true }, directory);
    expect(isolated.execAsync.mock.calls.map(([sql]) => sql)).toEqual(['PRAGMA busy_timeout = 5000', 'BEGIN IMMEDIATE', 'COMMIT']);
    expect(isolated.closeAsync).toHaveBeenCalledTimes(1);
    expect(base.withExclusiveTransactionAsync).not.toHaveBeenCalled();
  } finally { await writer.terminate(); if (!isolated.closeAsync.mock.calls.length) await isolated.closeAsync(); }
});

test('callback failure rolls back changes and closes while preserving the original error if rollback fails', async () => {
  const isolated = adapter(new DatabaseSync(path), path);
  const original = new Error('callback failed');
  jest.mocked(SQLite.openDatabaseAsync).mockResolvedValueOnce(isolated as unknown as SQLite.SQLiteDatabase);
  await expect(new ExpoSqliteDatabase(adapter(native, path) as unknown as SQLite.SQLiteDatabase).exclusiveTransaction(async scoped => {
    await scoped.run('UPDATE progress SET distance=99');
    throw original;
  }, 'immediate')).rejects.toBe(original);
  expect(native.prepare('SELECT distance FROM progress').get()).toEqual({ distance: 0 });
  expect(isolated.execAsync).toHaveBeenLastCalledWith('ROLLBACK');
  expect(isolated.closeAsync).toHaveBeenCalledTimes(1);

  const failedRollback = adapter(new DatabaseSync(path), path);
  const exec = failedRollback.execAsync.getMockImplementation()!;
  failedRollback.execAsync.mockImplementation(async sql => { if (sql === 'ROLLBACK') throw new Error('rollback failed'); await exec(sql); });
  jest.mocked(SQLite.openDatabaseAsync).mockResolvedValueOnce(failedRollback as unknown as SQLite.SQLiteDatabase);
  await expect(new ExpoSqliteDatabase(adapter(native, path) as unknown as SQLite.SQLiteDatabase).exclusiveTransaction(async () => { throw original; }, 'immediate')).rejects.toBe(original);
  expect(failedRollback.closeAsync).toHaveBeenCalledTimes(1);
});

test('begin failure closes without invoking the operation or rolling back an unstarted transaction', async () => {
  const isolated = adapter(new DatabaseSync(path), path);
  const original = new Error('begin failed');
  const exec = isolated.execAsync.getMockImplementation()!;
  isolated.execAsync.mockImplementation(async sql => { if (sql === 'BEGIN IMMEDIATE') throw original; await exec(sql); });
  jest.mocked(SQLite.openDatabaseAsync).mockResolvedValueOnce(isolated as unknown as SQLite.SQLiteDatabase);
  const operation = jest.fn();
  await expect(new ExpoSqliteDatabase(adapter(native, path) as unknown as SQLite.SQLiteDatabase).exclusiveTransaction(operation, 'immediate')).rejects.toBe(original);
  expect(operation).not.toHaveBeenCalled();
  expect(isolated.execAsync).not.toHaveBeenCalledWith('ROLLBACK');
  expect(isolated.closeAsync).toHaveBeenCalledTimes(1);
});

test('default deferred mode keeps using Expo exclusive transactions', async () => {
  const base = adapter(native, path);
  const result = await new ExpoSqliteDatabase(base as unknown as SQLite.SQLiteDatabase).exclusiveTransaction(async scoped => scoped.getFirst('SELECT distance FROM progress'));
  expect(result).toEqual({ distance: 0 });
  expect(base.withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
  expect(SQLite.openDatabaseAsync).not.toHaveBeenCalled();
});
