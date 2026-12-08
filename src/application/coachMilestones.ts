import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import type { SqlDatabase } from '@/data/database';

/** Atomic insert prevents two mounted views from awarding the same owned event. */
export async function claimCoachMilestone(ownerId: string, milestoneId: string, db?: SqlDatabase): Promise<boolean> {
  const database = db ?? await openAppDatabase();
  if (!db) await migrate(database, new Date().toISOString());
  const result = await database.run('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)', [`coach_milestone:${ownerId}:${milestoneId}`, 'seen']);
  return result.changes === 1;
}
