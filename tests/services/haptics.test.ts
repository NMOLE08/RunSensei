jest.mock('react-native', () => ({ Platform: { OS: 'ios', Version: 34 }, AppState: { currentState: 'active' } }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  performAndroidHapticsAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  AndroidHaptics: {
    Segment_Tick: 'tick',
    Clock_Tick: 'clock',
    Gesture_Start: 'start',
    Gesture_End: 'pause',
    Confirm: 'confirm',
  },
}));

async function setup(saved: string | null = null) {
  jest.resetModules();
  const device = jest.requireMock('react-native');
  const storage = jest.requireMock('expo-secure-store');
  const native = jest.requireMock('expo-haptics');
  storage.getItemAsync.mockResolvedValue(saved);
  storage.setItemAsync.mockResolvedValue(undefined);
  const service = jest.requireActual<typeof import('@/services/haptics')>('@/services/haptics');
  await service.loadHaptics();
  return { ...service, device, storage, native };
}

it('coalesces rapid selections without suppressing workout confirmations', async () => {
  const { haptic, native } = await setup();
  haptic('selection');
  haptic('selection');
  haptic('start');
  haptic('pause');
  haptic('success');
  expect(native.selectionAsync).toHaveBeenCalledTimes(1);
  expect(native.impactAsync.mock.calls).toEqual([['medium'], ['light']]);
  expect(native.notificationAsync).toHaveBeenCalledWith('success');
});

it('uses Android view feedback supported by the OS version', async () => {
  const { haptic, native, device } = await setup();
  device.Platform.OS = 'android';
  haptic('selection');
  haptic('start');
  haptic('pause');
  haptic('success');
  device.Platform.Version = 29;
  haptic('pause');
  expect(native.performAndroidHapticsAsync.mock.calls).toEqual([
    ['tick'],
    ['start'],
    ['pause'],
    ['confirm'],
    ['clock'],
  ]);
  expect(native.impactAsync).not.toHaveBeenCalled();
});

it('respects the saved preference, and writes changes independently from audio', async () => {
  const { haptic, native, storage, setHapticsEnabled } = await setup('off');
  haptic('success');
  expect(native.notificationAsync).not.toHaveBeenCalled();
  await setHapticsEnabled(true);
  expect(native.selectionAsync).toHaveBeenCalledTimes(1);
  await setHapticsEnabled(false);
  haptic('success');
  expect(storage.setItemAsync.mock.calls).toEqual([
    ['torto.hapticsEnabled', 'on'],
    ['torto.hapticsEnabled', 'off'],
  ]);
  expect(native.notificationAsync).not.toHaveBeenCalled();
});

it('restores the previous preference if saving fails', async () => {
  const { haptic, native, storage, setHapticsEnabled } = await setup('off');
  storage.setItemAsync.mockRejectedValueOnce(new Error('unavailable'));
  await setHapticsEnabled(true);
  haptic('success');
  expect(native.notificationAsync).not.toHaveBeenCalled();
});

it('stays silent in background and tolerates unavailable hardware', async () => {
  const { haptic, native, device } = await setup();
  device.AppState.currentState = 'background';
  haptic('start');
  expect(native.impactAsync).not.toHaveBeenCalled();
  device.AppState.currentState = 'active';
  native.impactAsync.mockRejectedValueOnce(new Error('unavailable'));
  expect(() => haptic('start')).not.toThrow();
});
