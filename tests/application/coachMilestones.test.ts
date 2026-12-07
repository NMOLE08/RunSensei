import { claimCoachMilestone } from '@/application/coachMilestones';
import type { SqlDatabase } from '@/data/database';
jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: jest.fn() }));
jest.mock('@/data/migrations', () => ({ migrate: jest.fn() }));
it('persists an atomic account-scoped seen marker and suppresses repeated awards', async () => {
  const seen = new Set<string>();
  const run = jest.fn(async (_sql, params) => {
    const key = params[0] as string;
    const changes = seen.has(key) ? 0 : 1;
    seen.add(key);
    return { changes, lastInsertRowId: 0 };
  });
  const db = { run } as unknown as SqlDatabase;
  expect(await claimCoachMilestone('a', 'first-5k:run', db)).toBe(true);
  expect(await claimCoachMilestone('a', 'first-5k:run', db)).toBe(false);
  expect(await claimCoachMilestone('b', 'first-5k:run', db)).toBe(true);
  expect(run).toHaveBeenCalledWith('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)', ['coach_milestone:a:first-5k:run', 'seen']);
});
it('suppresses presentation when persistence fails', async () => {
  const db = { run: jest.fn(async () => { throw new Error('disk unavailable'); }) } as unknown as SqlDatabase;
  await expect(claimCoachMilestone('a', 'week:p:1', db)).rejects.toThrow('disk unavailable');
});
