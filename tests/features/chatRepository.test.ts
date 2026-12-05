import { DatabaseSync } from 'node:sqlite';
import type { SqlDatabase } from '@/data/database';
import { migrate } from '@/data/migrations';
import { ChatRepository } from '@/features/chat/chatRepository';

function database(): SqlDatabase {
  const db = new DatabaseSync(':memory:');
  return {
    run: async (sql, args = []) => { const r = db.prepare(sql).run(...args); return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) }; },
    getFirst: async <T>(sql: string, args: (string | number | null)[] = []) => (db.prepare(sql).get(...args) as T) ?? null,
    getAll: async <T>(sql: string, args: (string | number | null)[] = []) => db.prepare(sql).all(...args) as T[],
    transaction: async <T>(fn: () => Promise<T>) => { db.exec('BEGIN'); try { const r = await fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  };
}
test('real SQLite keeps conversation IDs and drafts isolated by owner', async () => {
  const db = database(); await migrate(db, '2026-12-05T00:00:00Z');
  const a = new ChatRepository(db, 'a'), b = new ChatRepository(db, 'b');
  const c = await a.create('same-id'); await a.saveDraft(c.id, 'My private draft');
  expect(await b.load(c.id)).toBeNull(); expect(await b.list()).toEqual([]);
  await b.create('same-id'); await b.saveDraft('same-id', 'Another runner');
  expect((await a.load(c.id))?.draft).toBe('My private draft');
  expect((await b.load(c.id))?.draft).toBe('Another runner');
});
test('revocation rejects stale message writes and does not remove earlier conversations', async () => {
  const db = database(); await migrate(db, 'now'); const r = new ChatRepository(db, 'a');
  const c = await r.create('chat-a'); const consent = await r.setConsent(true);
  expect(await r.saveMessages(c.id, [], consent.revision)).toBe(true);
  await r.setConsent(false);
  expect(await r.saveMessages(c.id, [{ id: 'late', role: 'user', text: 'late', createdAt: 'now', state: 'complete' }], consent.revision)).toBe(false);
  expect((await r.load(c.id))?.messages).toEqual([]);
  expect((await r.readConsent()).enabled).toBe(false);
});
test('deleted conversations cannot be resurrected by an old response and queue cloud cleanup', async () => {
  const db = database(); await migrate(db, 'now'); const r = new ChatRepository(db, 'a');
  await r.create('chat-a'); const consent = await r.setConsent(true);
  await r.remove('chat-a');
  expect(await r.saveMessages('chat-a', [], consent.revision)).toBe(false);
  expect(await r.pendingDeletes()).toEqual(['chat-a']);
  await r.acknowledgeDelete('chat-a'); expect(await r.pendingDeletes()).toEqual([]);
});
