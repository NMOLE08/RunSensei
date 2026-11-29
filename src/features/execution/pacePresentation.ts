import type { PaceRange } from '@/domain/coaching/coachingEngineContracts';

/** m:ss for a seconds-per-kilometre value. */
export function formatPaceSeconds(secondsPerKm: number): string {
  const value = Math.max(0, Math.round(secondsPerKm));
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function formatKmhRange(minSecondsPerKm: number, maxSecondsPerKm: number): string {
  // A faster pace (lower seconds/km) is a higher speed (km/h).
  const fastestKmh = 3600 / minSecondsPerKm;
  const slowestKmh = 3600 / maxSecondsPerKm;
  if (Math.abs(fastestKmh - slowestKmh) < 0.05) return fastestKmh.toFixed(1);
  return `${slowestKmh.toFixed(1)}-${fastestKmh.toFixed(1)}`;
}

/**
 * Example: 6:30-7:00 min/km (8.6-9.2 km/h).
 * Pace bounds are seconds per kilometre; min is the faster bound.
 */
export function formatPaceRange(range: Pick<PaceRange, 'minSecondsPerKm' | 'maxSecondsPerKm'>): string {
  const pace = range.minSecondsPerKm === range.maxSecondsPerKm
    ? formatPaceSeconds(range.minSecondsPerKm)
    : `${formatPaceSeconds(range.minSecondsPerKm)}-${formatPaceSeconds(range.maxSecondsPerKm)}`;
  return `${pace} min/km (${formatKmhRange(range.minSecondsPerKm, range.maxSecondsPerKm)} km/h)`;
}

/** Distance covered by an authoritative duration at a pace range. */
export function expectedDistanceRange(
  durationSeconds: number,
  range: Pick<PaceRange, 'minSecondsPerKm' | 'maxSecondsPerKm'>,
): { minKm: number; maxKm: number } {
  // Faster pace covers more distance; slower pace covers less.
  const maxKm = durationSeconds / range.minSecondsPerKm;
  const minKm = durationSeconds / range.maxSecondsPerKm;
  return { minKm, maxKm };
}

export function formatDistanceRange(range: { minKm: number; maxKm: number }): string {
  if (Math.abs(range.maxKm - range.minKm) < 0.05) return `${range.minKm.toFixed(1)} km`;
  return `${range.minKm.toFixed(1)}-${range.maxKm.toFixed(1)} km`;
}
