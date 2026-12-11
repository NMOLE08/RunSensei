import * as SQLite from 'expo-sqlite';
import type { SqlDatabase, SqlResult, SqlValue } from './database';
import { noteLocalMutation } from './localMutationVersion';

export class ExpoSqliteDatabase implements SqlDatabase {
  public constructor(private readonly database: SQLite.SQLiteDatabase) {}
  run(sql: string, params: SqlValue[] = []): Promise<SqlResult> { return this.database.runAsync(sql, ...params).then((result) => { if (result.changes > 0 && /^\s*(INSERT|UPDATE|DELETE|REPLACE)/i.test(sql)) noteLocalMutation(); return { changes: result.changes, lastInsertRowId: result.lastInsertRowId }; }); }
  getFirst<T>(sql: string, params: SqlValue[] = []): Promise<T | null> { return this.database.getFirstAsync<T>(sql, ...params); }
  getAll<T>(sql: string, params: SqlValue[] = []): Promise<T[]> { return this.database.getAllAsync<T>(sql, ...params); }
  async exclusiveTransaction<T>(operation: (database: SqlDatabase) => Promise<T>, mode: 'deferred' | 'immediate' = 'deferred'): Promise<T> {
    if (mode === 'immediate') {
      const path = this.database.databasePath;
      const separator = path.lastIndexOf('/');
      const connection = await SQLite.openDatabaseAsync(path.slice(separator + 1), { ...this.database.options, useNewConnection: true }, separator < 0 ? undefined : path.slice(0, separator));
      let began = false;
      let committed = false;
      try {
        await connection.execAsync('PRAGMA busy_timeout = 5000');
        // Reserve the writer before reads so a later upgrade cannot deadlock.
        await connection.execAsync('BEGIN IMMEDIATE');
        began = true;
        const result = await operation(new ExpoSqliteDatabase(connection));
        await connection.execAsync('COMMIT');
        committed = true;
        return result;
      } catch (error) {
        if (began) { try { await connection.execAsync('ROLLBACK'); } catch { /* Preserve the original failure. */ } }
        throw error;
      } finally {
        try { await connection.closeAsync(); } catch (error) { if (committed) throw error; }
      }
    }
    let result!: T;
    await this.database.withExclusiveTransactionAsync(async transaction => {
      // Native SQLite waits for another connection's writer without a JS retry loop.
      await transaction.execAsync('PRAGMA busy_timeout = 5000');
      result = await operation(new ExpoSqliteDatabase(transaction));
    });
    return result;
  }
  async transaction<T>(operation: () => Promise<T>): Promise<T> {
    // A transaction callback is allowed to return void. In particular, repository
    // write operations deliberately return no value after completing their writes.
    // Track whether the callback ran instead of using `undefined` as an error signal.
    let completed = false;
    let result!: T;
    await this.database.withTransactionAsync(async () => {
      result = await operation();
      completed = true;
    });
    if (!completed) throw new Error('Transaction did not run');
    return result;
  }
}

export async function openAppDatabase(name = 'aisensei.db'): Promise<ExpoSqliteDatabase> {
  const database = await SQLite.openDatabaseAsync(name);
  // Foreground checkpoints share the writer lock with GPS's exclusive connection.
  await database.execAsync('PRAGMA busy_timeout = 5000');
  return new ExpoSqliteDatabase(database);
}
