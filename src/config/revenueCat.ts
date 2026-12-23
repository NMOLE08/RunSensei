export type RevenueCatPlatform = 'ios' | 'android' | string;

export type RevenueCatPublicKeys = {
  ios?: string;
  android?: string;
  shared?: string;
};

function cleanKey(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

export function readRevenueCatPublicKeys(): RevenueCatPublicKeys {
  return {
    ios: cleanKey(process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY),
    android: cleanKey(process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY),
    shared: cleanKey(process.env.EXPO_PUBLIC_REVENUECAT_API_KEY),
  };
}

export function resolveRevenueCatApiKey(
  platform: RevenueCatPlatform,
  keys: RevenueCatPublicKeys | null = readRevenueCatPublicKeys(),
): string | null {
  const ios = cleanKey(keys?.ios);
  const android = cleanKey(keys?.android);
  const shared = cleanKey(keys?.shared);
  if (platform === 'ios') return ios || shared || null;
  if (platform === 'android') return android || shared || null;
  return shared || null;
}
