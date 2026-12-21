import { execFileSync } from 'node:child_process';
import { refreshLocalAccount, saveLocalAccount } from '@/application/localAccount';

const mockRun = jest.fn();
jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: async () => ({ run: mockRun }) }));
jest.mock('@/data/migrations', () => ({ migrate: jest.fn() }));
jest.mock('@/services/reminders/nativeBridge', () => ({}));

test('sign-in refresh keeps edits, updates email and isolates accounts', async () => {
  const identity = { id: 'a', email: 'old@example.com', displayName: 'Original' };
  await refreshLocalAccount(identity);
  await saveLocalAccount({ ...identity, displayName: 'Edited', phone: '555', dateOfBirth: '1990-03-15' });
  await refreshLocalAccount({ ...identity, email: 'new@example.com' });
  await refreshLocalAccount({ ...identity, id: 'b' });
  const result = execFileSync(process.execPath, ['-e', `
    const db = new (require('node:sqlite').DatabaseSync)(':memory:');
    db.exec('CREATE TABLE local_accounts(id TEXT PRIMARY KEY, email TEXT, display_name TEXT, phone TEXT, date_of_birth TEXT, created_at TEXT)');
    for (const [sql, params] of JSON.parse(process.argv[1])) {
      if (sql.includes('local_accounts')) db.prepare(sql).run(...params);
    }
    console.log(JSON.stringify(db.prepare('SELECT * FROM local_accounts ORDER BY id').all()));
  `, JSON.stringify(mockRun.mock.calls)], { encoding: 'utf8', stdio: 'pipe' });
  expect(JSON.parse(result)).toMatchObject([
    { id: 'a', email: 'new@example.com', display_name: 'Edited', phone: '555', date_of_birth: '1990-03-15' },
    { id: 'b', display_name: 'Original', phone: null, date_of_birth: null },
  ]);
});
