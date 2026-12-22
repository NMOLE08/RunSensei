#!/usr/bin/env bash
set -euo pipefail
fingerprint="$(node scripts/tester-android-native-hash.mjs)"
if [[ -z "${TORTO_TESTER_ANDROID_NATIVE_HASH:-}" ]]; then
  echo "::error::Register the native fingerprint of a verified tester APK in Expo preview."
  exit 1
fi
if [[ "$fingerprint" != "$TORTO_TESTER_ANDROID_NATIVE_HASH" ]]; then
  echo "::notice::Android build inputs changed. Register a verified tester APK before publishing."
  echo "can_publish=false" >> "$GITHUB_OUTPUT"
  exit 0
fi
for name in EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY EXPO_PUBLIC_COACH_LIVE_URL EXPO_PUBLIC_SENTRY_DSN EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN EXPO_PUBLIC_POSTHOG_HOST; do
  if [[ -z "${!name:-}" ]]; then
    echo "::error::Missing Expo preview variable $name."
    exit 1
  fi
done
echo "can_publish=true" >> "$GITHUB_OUTPUT"
