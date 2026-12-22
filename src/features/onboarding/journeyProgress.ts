export function onboardingProgressPercent(position: number, total: number): number {
  const steps = Math.max(1, Math.floor(total) || 1);
  const current = Math.min(Math.max(1, Math.floor(position) || 1), steps);
  return steps > 1 ? 20 + (80 * (current - 1)) / (steps - 1) : 100;
}

export function parseOnboardingProgress(value: string | undefined): number | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 20 && parsed <= 100 ? parsed : undefined;
}
