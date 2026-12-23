export type PlanTier = keyof typeof PLAN_DETAILS;

export const PLAN_DETAILS = {
  free: ['Run tracking and training plans', '3 coach text messages per day', 'No live voice sessions'],
  plus: [
    'Run tracking and training plans',
    '20 coach messages per day',
    '3 live voice sessions per month, up to 5 minutes each',
  ],
  pro: [
    'Run tracking and training plans',
    '60 coach messages per day',
    '12 live voice sessions per month, up to 5 minutes each',
  ],
} as const;
