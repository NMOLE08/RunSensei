const base = require('./app.json').expo;
const exportChatBackend = process.env.TORTO_CHAT_API_EXPORT === 'true';

module.exports = () => ({
  ...base,
  ...(exportChatBackend && {
    web: { ...base.web, output: 'server' },
    plugins: [['expo-router', { root: './src/server/chat/app' }]],
  }),
  extra: {
    ...base.extra,
    internalResearchBuild: process.env.TORTO_INTERNAL_RESEARCH_BUILD === 'true',
    // This is intentionally separate from the broader research build switch.
    // It only permits the opt-in GPS diagnostic controls in a specifically
    // produced internal APK.
    internalGpsDiagnosticBuild: process.env.TORTO_INTERNAL_GPS_DIAGNOSTIC_BUILD === 'true',
  },
});
