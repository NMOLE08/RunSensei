import { DatabaseSync } from 'node:sqlite';
import type { SqlDatabase } from '@/data/database';
import { migrate, migrations } from '@/data/migrations';
import { ChatRepository } from '@/features/chat/chatRepository';
import { TrainingRepository } from '@/data/repositories';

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
test('metadata listings do not load transcripts and snapshots are stored once per request', async () => {
  const db = database(); await migrate(db, 'now'); const r = new ChatRepository(db, 'a'); const c = await r.create('large-chat'); const consent = await r.setConsent(true);
  const evidence = { marker: 'x'.repeat(50000) } as never;
  await r.saveMessages(c.id, [{ id: 'u', requestId: 'req', role: 'user', text: 'Question', createdAt: 'now', state: 'complete', evidence }, { id: 'a', requestId: 'req', role: 'assistant', text: 'Reply', createdAt: 'now', state: 'complete', evidence }], consent.revision);
  expect((await r.list())[0].messages).toEqual([]);
  expect((await r.load(c.id))?.messages).toHaveLength(2);
  expect((await db.getFirst<{ n: number }>('SELECT count(*) AS n FROM chat_snapshots'))?.n).toBe(1);
});
test('conversation metadata paginates and local data clear retains pending server deletion', async () => {
  const db = database(); await migrate(db, 'now'); const a = new ChatRepository(db, 'a'), b = new ChatRepository(db, 'b');
  for (let i=0; i<31; i++) await a.create(`chat-${i}`);
  expect(await a.list()).toHaveLength(30); expect(await a.list(30,30)).toHaveLength(1);
  await a.remove('chat-0'); await b.create('other-owner');
  await new TrainingRepository(db,'a').deleteAllAppData();
  expect(await a.list()).toEqual([]); expect(await a.pendingDeletes()).toEqual(['chat-0']); expect(await b.list()).toHaveLength(1);
});
test('upgrades a legacy transcript and preserves its draft and messages', async () => {
  const db=database();
  for (const m of migrations.filter(m=>m.version<=29)) { for (const sql of m.statements) await db.run(sql); await db.run('INSERT INTO schema_migrations(version,applied_at) VALUES (?,?)',[m.version,'before-chat']); }
  await db.run("CREATE TABLE chat_conversations(id TEXT,owner_id TEXT,title TEXT,draft TEXT,messages_json TEXT,created_at TEXT,updated_at TEXT,PRIMARY KEY(owner_id,id))");
  await db.run('INSERT INTO chat_conversations VALUES (?,?,?,?,?,?,?)',['legacy','a','Saved question','Unsent draft',JSON.stringify([{id:'old-question',requestId:'old-request',role:'user',text:'My question',createdAt:'then',state:'complete',evidence:{marker:'preserved'}},{id:'old-answer',role:'assistant',text:'Saved reply',createdAt:'then',state:'complete',evidence:{marker:'preserved'}}]),'then','then']);
  await migrate(db,'upgrade'); const r=new ChatRepository(db,'a'); const c=await r.load('legacy');
  expect(c?.draft).toBe('Unsent draft'); expect(c?.messages.map(m=>m.text)).toEqual(['My question','Saved reply']);
  expect(c?.messages[1].evidence).toEqual({marker:'preserved'});
  expect((await db.getFirst<{messages_json:string}>('SELECT messages_json FROM chat_conversations'))?.messages_json).toBe('[]');
});
