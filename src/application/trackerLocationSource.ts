import { Platform } from 'react-native';

export function isAndroidEmulator(): boolean {
  if (Platform.OS !== 'android') return false;
  const { Fingerprint = '', Model = '' } = Platform.constants;
  return /\/(?:sdk_gphone|sdk_google|google_sdk|sdk\/|emu\d)/i.test(Fingerprint)
    || /^(?:Android SDK built for|sdk_gphone)/i.test(Model);
}

export const physicalGpsRequired = 'Live GPS requires a physical device.';
