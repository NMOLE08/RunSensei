import type { SqlDatabase } from '@/data/database';
import type { ChatAnswer, ChatEvidence } from '../../../supabase/functions/_shared/coachChat';

export type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string; createdAt: string; state: 'sending' | 'complete' | 'failed' | 'cancelled'; answer?: ChatAnswer; evidence?: ChatEvidence; sourceRoutes?: Record<string, string>; requestId?: string; error?: string; freshAttemptRequired?: boolean };
export type ChatConversation = { id: string; title: string; draft: string; messages: ChatMessage[]; createdAt: string; updatedAt: string };
type Row = { id: string; title: string; draft: string; created_at: string; updated_at: string };
const decode = (row: Row): ChatConversation => ({ id: row.id, title: row.title, draft: row.draft, messages: [], createdAt: row.created_at, updatedAt: row.updated_at });
export const newChatId = () => `chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}_${Math.random().toString(36).slice(2, 8)}`;

/** Every operation binds its owner explicitly, including IDs shared by two accounts. */
export class ChatRepository {
  constructor(private readonly db: SqlDatabase, readonly ownerId: string) { if (!ownerId) throw new Error('A signed-in account is required for Chat.'); }
  async list(limit = 30, offset = 0): Promise<ChatConversation[]> { return (await this.db.getAll<Row>('SELECT id,title,draft,created_at,updated_at FROM chat_conversations WHERE owner_id = ? ORDER BY updated_at DESC,id LIMIT ? OFFSET ?', [this.ownerId, Math.min(100, limit), offset])).map(decode); }
  async load(id: string): Promise<ChatConversation | null> {
    const row = await this.db.getFirst<Row>('SELECT id,title,draft,created_at,updated_at FROM chat_conversations WHERE owner_id = ? AND id = ?', [this.ownerId, id]); if (!row) return null;
    const [messages, snapshots] = await Promise.all([
      this.db.getAll<{ payload_json: string; snapshot_id: string | null }>('SELECT payload_json,snapshot_id FROM chat_messages WHERE owner_id = ? AND conversation_id = ? ORDER BY position LIMIT 100', [this.ownerId, id]),
      this.db.getAll<{ id: string; payload_json: string }>('SELECT id,payload_json FROM chat_snapshots WHERE owner_id = ? AND conversation_id = ?', [this.ownerId, id]),
    ]);
    const lookup = new Map(snapshots.map(s => [s.id, JSON.parse(s.payload_json) as { evidence: ChatEvidence; sourceRoutes?: Record<string, string> }]));
    return { ...decode(row), messages: messages.map(m => ({ ...JSON.parse(m.payload_json), ...(m.snapshot_id ? lookup.get(m.snapshot_id) : {}) })) };
  }
  async create(id = newChatId()): Promise<ChatConversation> {
    const now = new Date().toISOString();
    await this.db.run("INSERT INTO chat_conversations (id,owner_id,title,draft,created_at,updated_at) VALUES (?,?,'New conversation','',?,?)", [id, this.ownerId, now, now]);
    return (await this.load(id))!;
  }
  async saveDraft(id: string, draft: string): Promise<void> { await this.db.run('UPDATE chat_conversations SET draft = ? WHERE owner_id = ? AND id = ?', [draft.slice(0, 3000), this.ownerId, id]); }
  async saveMessages(id: string, messages: ChatMessage[], consentRevision: number): Promise<boolean> {
    if (messages.length > 100) throw new Error('This conversation is full. Start a new conversation.');
    const title = messages.find(m => m.role === 'user')?.text.trim().slice(0, 70) || 'New conversation';
    return this.db.transaction(async () => {
      const result = await this.db.run('UPDATE chat_conversations SET title = ?, updated_at = ? WHERE owner_id = ? AND id = ? AND EXISTS (SELECT 1 FROM chat_preferences WHERE owner_id = ? AND cloud_enabled = 1 AND revision = ?)', [title, new Date().toISOString(), this.ownerId, id, this.ownerId, consentRevision]);
      if (!result.changes) return false;
      const seen = new Set<string>();
      for (const [position, message] of messages.entries()) {
        const { evidence, sourceRoutes, ...payload } = message; const snapshotId = evidence ? message.requestId ?? message.id : null;
        if (snapshotId && !seen.has(snapshotId)) { seen.add(snapshotId); await this.db.run('INSERT OR IGNORE INTO chat_snapshots(owner_id,conversation_id,id,payload_json) VALUES (?,?,?,?)', [this.ownerId, id, snapshotId, JSON.stringify({ evidence, sourceRoutes })]); }
        await this.db.run('INSERT INTO chat_messages(owner_id,conversation_id,id,position,snapshot_id,payload_json) VALUES (?,?,?,?,?,?) ON CONFLICT(owner_id,conversation_id,id) DO UPDATE SET position=excluded.position,snapshot_id=excluded.snapshot_id,payload_json=excluded.payload_json', [this.ownerId, id, message.id, position, snapshotId, JSON.stringify(payload)]);
      }
      return true;
    });
  }
  async remove(id: string): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.run('INSERT OR IGNORE INTO chat_pending_deletions (owner_id,conversation_id) VALUES (?,?)', [this.ownerId, id]);
      await this.db.run('DELETE FROM chat_conversations WHERE owner_id = ? AND id = ?', [this.ownerId, id]);
      await this.db.run('DELETE FROM chat_messages WHERE owner_id = ? AND conversation_id = ?', [this.ownerId, id]);
      await this.db.run('DELETE FROM chat_snapshots WHERE owner_id = ? AND conversation_id = ?', [this.ownerId, id]);
    });
  }
  async pendingDeletes(): Promise<string[]> { return (await this.db.getAll<{ conversation_id: string }>('SELECT conversation_id FROM chat_pending_deletions WHERE owner_id = ?', [this.ownerId])).map(r => r.conversation_id); }
  async acknowledgeDelete(id: string): Promise<void> { await this.db.run('DELETE FROM chat_pending_deletions WHERE owner_id = ? AND conversation_id = ?', [this.ownerId, id]); }
  async readConsent(): Promise<{ enabled: boolean; revision: number }> { const row = await this.db.getFirst<{ cloud_enabled: number; revision: number }>('SELECT cloud_enabled,revision FROM chat_preferences WHERE owner_id = ?', [this.ownerId]); return { enabled: row?.cloud_enabled === 1, revision: row?.revision ?? 0 }; }
  async setConsent(enabled: boolean): Promise<{ enabled: boolean; revision: number }> {
    await this.db.run('INSERT INTO chat_preferences (owner_id,cloud_enabled,revision) VALUES (?,?,1) ON CONFLICT(owner_id) DO UPDATE SET cloud_enabled = excluded.cloud_enabled, revision = chat_preferences.revision + 1', [this.ownerId, enabled ? 1 : 0]);
    return this.readConsent();
  }
}
