import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { supabase } from '@/services/auth/supabase';
import { captureAccountSnapshot, restoreAccountSnapshot } from '@/services/account/accountDataSnapshot';
import { initializeAccountBackup, syncAccountData } from '@/services/account/accountCloudBackup';

jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: jest.fn() }));
jest.mock('@/data/migrations', () => ({ migrate: jest.fn() }));
jest.mock('@/services/auth/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));
jest.mock('@/services/account/accountDataSnapshot', () => ({
  ...jest.requireActual('@/services/account/accountDataSnapshot'),
  captureAccountSnapshot: jest.fn(),
  restoreAccountSnapshot: jest.fn(),
}));

const ownerId = 'backup-test-owner';
const database = { getFirst: jest.fn(), run: jest.fn() };
const manifest = { backup_id: 'another-copy', generation: 2, chunk_count: 1, schema_version: 1 };
const maybeSingle = jest.fn();
const select = jest.fn(() => ({ eq: () => ({ maybeSingle }) }));

beforeEach(() => {
  jest.clearAllMocks();
  database.getFirst.mockResolvedValue(null);
  jest.mocked(openAppDatabase).mockResolvedValue(database as unknown as Awaited<ReturnType<typeof openAppDatabase>>);
  jest.mocked(supabase.from).mockReturnValue({ select } as unknown as ReturnType<typeof supabase.from>);
  maybeSingle.mockResolvedValue({ data: manifest, error: null });
  jest.mocked(captureAccountSnapshot).mockResolvedValue({
    schemaVersion: 1,
    ownerId,
    tables: { tracking_sessions: [{ id: 'local-workout', owner_id: ownerId }] },
  });
});

it('returns a startup warning for a divergent backup without modifying either copy', async () => {
  await expect(initializeAccountBackup(ownerId)).resolves.toContain('both copies were kept');
  expect(restoreAccountSnapshot).not.toHaveBeenCalled();
  expect(database.run).not.toHaveBeenCalled();
  expect(supabase.rpc).not.toHaveBeenCalled();
  expect(supabase.from).toHaveBeenCalledTimes(1);
  expect(supabase.from).toHaveBeenCalledWith('account_backup_manifests');

  await expect(syncAccountData(ownerId)).rejects.toThrow('Backup is paused');
});

it('still propagates genuine failures when the first backup cannot be checked', async () => {
  const connectionError = new Error('Network unavailable');
  maybeSingle.mockResolvedValue({ data: null, error: connectionError });
  await expect(initializeAccountBackup(ownerId)).rejects.toBe(connectionError);
});

it('keeps startup independent of backup refresh when the phone has a marker', async () => {
  database.getFirst.mockResolvedValue({ value: 'current-copy' });
  await expect(initializeAccountBackup(ownerId)).resolves.toBeNull();
  expect(supabase.from).not.toHaveBeenCalled();
});
