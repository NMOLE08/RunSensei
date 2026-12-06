import { supabase } from '@/services/auth/supabase';
import { purgeCloudChat, localChatTest } from '@/features/chat/chatClient';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';

/** Server-authorized deletion. Requires the separately deployed delete-account Edge Function. */
export async function requestAccountDeletion(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const ownerId = data.session?.user.id;
  if (!ownerId) throw new Error('Sign in before deleting your account.');
  // The independent local-test database cannot receive hosted Auth's cascade.
  if (localChatTest) await purgeCloudChat(ownerId);
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  const db = await openAppDatabase(); await migrate(db, new Date().toISOString());
  await db.transaction(async () => { for (const table of ['chat_messages', 'chat_snapshots', 'chat_conversations', 'chat_preferences', 'chat_pending_deletions']) await db.run(`DELETE FROM ${table} WHERE owner_id = ?`, [ownerId]); });
}
