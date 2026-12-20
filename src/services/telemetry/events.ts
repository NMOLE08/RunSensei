type Events = {
  main_tab_viewed: { tab: 'home' | 'tracker' | 'plan' | 'history' };
  onboarding_step_completed: { step: number };
  onboarding_completed: Record<string, never>;
  welcome_tour_step_viewed: { step: number };
  welcome_tour_dismissed: { outcome: 'completed' | 'skipped'; step: number };
  workout_started: { mode: 'run' | 'walk'; source: 'gps' | 'timer'; planned: boolean };
  workout_saved: { mode: 'run' | 'walk'; source: 'gps' | 'timer'; planned: boolean };
  workout_start_failed: { stage: 'preflight' | 'gps_fix' | 'storage' | 'recording' };
};

type Operation = 'onboarding_completion' | 'tracker_save';

let capture: ((event: keyof Events, properties: Events[keyof Events]) => void) | undefined;
let report: ((operation: Operation, error: unknown) => void) | undefined;

export function configureTelemetry(handlers: { capture?: typeof capture; report?: typeof report }) {
  capture = handlers.capture;
  report = handlers.report;
}

export function trackEvent<Name extends keyof Events>(event: Name, properties: Events[Name]) {
  try {
    capture?.(event, properties);
  } catch {
    // Telemetry must never interrupt the app.
  }
}

export function reportAppIssue(operation: Operation, error: unknown) {
  try {
    report?.(operation, error);
  } catch {
    // Preserve the original operation's error handling.
  }
}
