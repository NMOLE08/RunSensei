import { trackerUnitsSettingKey } from '@/application/trackerPreferences';

describe('tracker unit preference identity', () => {
  it('uses an account-scoped setting key', () => {
    expect(trackerUnitsSettingKey('account-a')).toBe('tracker:account-a:units');
    expect(trackerUnitsSettingKey('account-b')).not.toBe(trackerUnitsSettingKey('account-a'));
  });
});
