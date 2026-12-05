import { captureSavedActivity } from '@/services/account/accountActivityArchive';
import type { SqlDatabase } from '@/data/database';

jest.mock('@/services/auth/supabase', () => ({ supabase: {} }));

const owner = 'owner-a';
const activityId = 'run-a';

function fakeDb(state: 'saved' | 'recording' = 'saved', badOwner = false): SqlDatabase {
  const session = { id: activityId, owner_id: owner, state, ended_at_ms: 1000, segments_json: '[]' };
  const points = Array.from({ length: 455 }, (_, index) => ({ id: `point-${index}`, session_id: activityId, timestamp_ms: index, latitude: index / 100, longitude: index / 200, accuracy_meters: 5, segment: 1, ...(badOwner && index === 0 ? { owner_id: 'owner-b' } : {}) }));
  return {
    run: async () => ({ changes: 0, lastInsertRowId: 0 }),
    getFirst: async <T>() => session as T,
    getAll: async <T>(sql: string) => (sql.includes('FROM tracking_points') ? points : []) as T[],
    transaction: async <T>(operation: () => Promise<T>) => operation(),
  };
}

it('preserves all raw GPS points in bounded cloud parts', async () => {
  const { parts } = await captureSavedActivity(fakeDb(), owner, activityId);
  expect(parts.every((part) => part.items.length <= 200 && JSON.stringify(part).length <= 120_000)).toBe(true);
  const points = parts.flatMap((part) => part.items.filter((item) => item.table === 'tracking_points').map((item) => item.row));
  expect(points).toHaveLength(455);
  expect(points[454].latitude).toBe(4.54);
});

it('rejects an unfinished run and cross-account evidence', async () => {
  await expect(captureSavedActivity(fakeDb('recording'), owner, activityId)).rejects.toThrow('unavailable');
  await expect(captureSavedActivity(fakeDb('saved', true), owner, activityId)).rejects.toThrow('another account');
});
