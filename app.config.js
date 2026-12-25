const base = require('./app.json').expo;
const fs = require('node:fs');
const exportChatBackend = process.env.TORTO_CHAT_API_EXPORT === 'true';
const playAndroid = process.env.TORTO_ANDROID_PLAY_BUILD === 'true';
const localPropertiesPath = `${__dirname}/android/local.properties`;
const localMapsApiKey = fs.existsSync(localPropertiesPath)
  ? fs.readFileSync(localPropertiesPath, 'utf8').match(/^tortoAndroidMapsApiKey=(.+)$/m)?.[1]?.trim()
  : undefined;
const androidMapsApiKey = process.env.TORTO_ANDROID_MAPS_API_KEY || localMapsApiKey;

module.exports = () => ({
  ...base,
  scheme: playAndroid ? 'runtorto' : base.scheme,
  plugins: [
    ...base.plugins,
    ['@sentry/react-native/expo', {
      ...(process.env.SENTRY_ORG ? { organization: process.env.SENTRY_ORG } : {}),
      ...(process.env.SENTRY_PROJECT ? { project: process.env.SENTRY_PROJECT } : {}),
    }],
  ],
  android: {
    ...base.android,
    ...(playAndroid ? { package: 'app.runtorto.android', runtimeVersion: 'torto-android-play-2' } : {}),
    config: {
      ...base.android?.config,
      googleMaps: {
        ...base.android?.config?.googleMaps,
        ...(androidMapsApiKey ? { apiKey: androidMapsApiKey } : {}),
      },
    },
  },
  ...(exportChatBackend && {
    web: { ...base.web, output: 'server' },
    plugins: [['expo-router', { root: './src/server/chat/app' }]],
  }),
  extra: {
    ...base.extra,
    androidMapsConfigured: Boolean(androidMapsApiKey),
    internalResearchBuild: process.env.TORTO_INTERNAL_RESEARCH_BUILD === 'true',
    // This is intentionally separate from the broader research build switch.
    // It only permits the opt-in GPS diagnostic controls in a specifically
    // produced internal APK.
    internalGpsDiagnosticBuild: process.env.TORTO_INTERNAL_GPS_DIAGNOSTIC_BUILD === 'true',
  },
});
