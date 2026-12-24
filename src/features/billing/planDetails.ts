export type PlanTier = keyof typeof PLAN_DETAILS;

export const PLAN_DETAILS = {
  free: ['Run tracking and training plans', '3 coach text messages per day', 'No live voice sessions'],
  plus: [
    'Run tracking and training plans',
    '100 coach messages per day',
    '65 live voice minutes per month, up to 5 minutes per session',
  ],
  pro: [
    'Run tracking and training plans',
    'Unlimited coach messages per day',
    '150 live voice minutes per month, up to 5 minutes per session',
  ],
} as const;
