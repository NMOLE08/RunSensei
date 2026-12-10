import type { AuthoredPrescription } from './prescription';

export type AuthoredWorkoutTarget = AuthoredPrescription['target'];

export type MeasuredWorkout = {
  durationSeconds?: number | string | null;
  distanceMeters?: number | string | null;
  /** A timer-only recording has no verified distance measurement. */
  source?: string | null;
};

type TargetKey = keyof AuthoredWorkoutTarget;

function positiveFinite(value: unknown): number | null {
  let parsed: number;
  if (typeof value === 'number') {
    parsed = value;
  } else if (typeof value === 'string' && value.trim() !== '') {
    parsed = Number(value);
  } else {
    return null;
  }
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** undefined means the target was not authored; null means it was malformed. */
function authoredTarget(target: AuthoredWorkoutTarget, key: TargetKey): number | null | undefined {
  const value = target[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function prescribedEasyPace(prescription: AuthoredPrescription, fallbackSecondsPerKm = 480): number {
  for (const step of prescription.steps) {
    if (step.paceRange?.label !== 'easy') continue;
    const low = positiveFinite(step.paceRange.minSecondsPerKm);
    const high = positiveFinite(step.paceRange.maxSecondsPerKm);
    if (low !== null && high !== null && low <= high) return (low + high) / 2;
  }
  return fallbackSecondsPerKm;
}

/** A GPS run can cover the full planned distance before its timer target. */
export function completedPlannedDistance(prescription: AuthoredPrescription | null | undefined, measured: MeasuredWorkout | null | undefined): boolean {
  if (!prescription || measured?.source !== 'gps') return false;
  const distance = positiveFinite(measured.distanceMeters);
  if (distance === null) return false;
  const explicit = authoredTarget(prescription.target, 'distanceMeters');
  if (explicit !== undefined) return explicit !== null && distance >= explicit;
  const duration = authoredTarget(prescription.target, 'durationSeconds');
  return typeof duration === 'number' && distance >= duration * 1000 / prescribedEasyPace(prescription);
}

/**
 * A measured run is as planned only when it meets every authored duration/distance target.
 * At least one finite positive target is required, and timer-only recordings cannot verify distance.
 */
export function meetsPrescriptionTarget(
  target: AuthoredWorkoutTarget | null | undefined,
  measured: MeasuredWorkout | null | undefined,
): boolean {
  if (!target || !measured) return false;
  const durationTarget = authoredTarget(target, 'durationSeconds');
  const distanceTarget = authoredTarget(target, 'distanceMeters');
  if (durationTarget === null || distanceTarget === null) return false;
  if (durationTarget === undefined && distanceTarget === undefined) return false;
  if (durationTarget !== undefined) {
    const duration = positiveFinite(measured.durationSeconds);
    if (duration === null || duration < durationTarget) return false;
  }
  if (distanceTarget !== undefined) {
    if (measured.source === 'timer_only') return false;
    const distance = positiveFinite(measured.distanceMeters);
    if (distance === null || distance < distanceTarget) return false;
  }
  return true;
}
