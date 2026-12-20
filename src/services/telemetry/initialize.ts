import * as Sentry from '@sentry/react-native';
import { channel, isEmbeddedLaunch, updateId } from 'expo-updates';
import PostHog from 'posthog-react-native';
import { configureTelemetry } from './events';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
const token = process.env.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
const postHogHost = process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim();
export const sentryEnabled = !__DEV__ && Boolean(dsn);

if (sentryEnabled) {
  Sentry.init({
    dsn,
    environment: channel ?? 'standalone',
    sendDefaultPii: false,
    enableLogs: false,
    maxBreadcrumbs: 0,
    beforeSend(event) {
      delete event.user;
      delete event.request;
      delete event.extra;
      delete event.breadcrumbs;
      delete event.logentry;
      delete event.message;
      delete event.transaction;
      for (const exception of event.exception?.values ?? []) {
        exception.value = 'See stack trace and operation tag';
        for (const frame of exception.stacktrace?.frames ?? []) {
          delete frame.vars;
        }
      }
      return event;
    },
  });
  if (!isEmbeddedLaunch && updateId) Sentry.setTag('expo_update_id', updateId);
}

let postHog: PostHog | undefined;
if (!__DEV__ && token?.startsWith('phc_') && postHogHost && /^https:\/\/(us|eu)\.i\.posthog\.com$/.test(postHogHost)) {
  try {
    postHog = new PostHog(token, {
      host: postHogHost,
      captureAppLifecycleEvents: false,
      disableGeoip: true,
      disableSurveys: true,
      disableRemoteFeatureFlags: true,
      enableSessionReplay: false,
      personProfiles: 'never',
    });
  } catch {
    // Invalid analytics configuration must not block launch.
  }
}

configureTelemetry({
  capture: postHog ? (event, properties) => postHog?.capture(event, { ...properties, app_channel: channel ?? 'standalone' }) : undefined,
  report: sentryEnabled ? (operation, error) => {
    Sentry.withScope(scope => {
      scope.setTag('operation', operation);
      scope.setFingerprint(['{{ default }}', operation]);
      Sentry.captureException(error instanceof Error ? error : new Error(operation));
    });
  } : undefined,
});
