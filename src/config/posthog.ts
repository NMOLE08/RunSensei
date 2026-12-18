import PostHog from 'posthog-react-native';
import Constants from 'expo-constants';

// Read the project token optionally from app.config.js extras and never construct PostHog
// with a placeholder token when POSTHOG_PROJECT_TOKEN is unset.
const rawProjectToken = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const token = rawProjectToken?.trim() || undefined;
const rawHost = Constants.expoConfig?.extra?.posthogHost as string | undefined;
const host = rawHost?.trim() || undefined;

if (!token && __DEV__) {
  console.error(
    'POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured',
  );
}

/** PostHog client for the app. `null` when POSTHOG_PROJECT_TOKEN is unset; call sites use `posthog?.…`. */
export const posthog: PostHog | null = token
  ? new PostHog(token, {
      ...(host ? { host } : {}),
      captureAppLifecycleEvents: true,
      // Structured log capture: only lines written through `posthogLogger` below are exported.
      logs: {
        serviceName: 'runsensei-mobile',
        environment: __DEV__ ? 'development' : 'production',
        serviceVersion: Constants.expoConfig?.version,
      },
      // Global error handler: uncaught exceptions, unhandled promise rejections and console errors/warnings.
      errorTracking: {
        autocapture: {
          uncaughtExceptions: true,
          unhandledRejections: true,
          console: ['error', 'warn'],
        },
      },
    })
  : null;

/**
 * Dedicated logger for PostHog Logs. `null` when PostHog is not configured; use `posthogLogger?.info(...)`.
 * The app's own console output is not routed here. Never log tokens, request bodies or user data.
 */
export const posthogLogger = posthog?.logger ?? null;

if (posthog && __DEV__) {
  posthog.debug(true);
}
