import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { openAppDatabase } from '@/data/expoSqliteDatabase';

let mockNativeSqlite: { execAsync: (sql: string) => Promise<void>; runAsync: (sql: string, ...params: number[]) => Promise<{ changes: number; lastInsertRowId: number }> };
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(async () => mockNativeSqlite) }));

test('the normal app connection waits for a concurrent GPS writer before checkpointing', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'torto-gps-contention-'));
  const path = join(directory, 'tracking.db');
  const native = new DatabaseSync(path);
  native.exec('CREATE TABLE tracking_sessions (distance_meters REAL); INSERT INTO tracking_sessions VALUES (0)');
  mockNativeSqlite = {
    execAsync: async sql => { native.exec(sql); },
    runAsync: async (sql, ...params) => {
      const result = native.prepare(sql).run(...params);
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
  };
  // An independent thread can release the real SQLite writer lock while the
  // main connection is blocked inside SQLite's native busy handler.
  const writer = new Worker(`
    const { DatabaseSync } = require('node:sqlite');
    const { parentPort, workerData } = require('node:worker_threads');
    const database = new DatabaseSync(workerData);
    database.exec('BEGIN IMMEDIATE');
    parentPort.once('message', () => setTimeout(() => {
      database.exec('COMMIT');
      database.close();
      parentPort.close();
    }, 100));
    parentPort.postMessage('locked');
  `, { eval: true, workerData: path });
  try {
    await new Promise<void>((resolve, reject) => {
      writer.once('message', () => resolve());
      writer.once('error', reject);
    });
    // The same checkpoint fails without a configured connection busy timeout.
    expect(() => native.prepare('UPDATE tracking_sessions SET distance_meters = 11').run()).toThrow('database is locked');
    const database = await openAppDatabase(path);
    writer.postMessage('release');
    await expect(database.run('UPDATE tracking_sessions SET distance_meters = ?', [11])).resolves.toMatchObject({ changes: 1 });
    expect(native.prepare('SELECT distance_meters FROM tracking_sessions').get()).toEqual({ distance_meters: 11 });
    expect(native.prepare('PRAGMA busy_timeout').get()).toEqual({ timeout: 5000 });
  } finally {
    await writer.terminate();
    native.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
