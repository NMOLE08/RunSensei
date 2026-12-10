/** Immediate post-workout feedback; later recovery is a separate observation. */
export interface WorkoutFeedback {
  version: 1;
  exertion: number | null;
  comparison: 'easier' | 'expected' | 'harder' | null;
  /** Trusted persisted metadata, never inferred from a user report. */
  continuousGps?: true;
  /** Finite positive meters, only meaningful when comparison is harder. */
  comfortableDistanceMeters?: number;
}

function validExertion(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10);
}

function validComparison(value: unknown): value is WorkoutFeedback['comparison'] {
  return value === null || value === 'easier' || value === 'expected' || value === 'harder';
}

function validContinuousGps(value: unknown): value is true | undefined {
  return value === undefined || value === true;
}

function validComfortableDistanceMeters(value: unknown, comparison: WorkoutFeedback['comparison']): value is number | undefined {
  if (value === undefined) return true;
  return comparison === 'harder' && typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function encodeWorkoutFeedback(value: WorkoutFeedback): string | null {
  if (!validExertion(value.exertion)) throw new Error('Exertion must be a whole number from 1 to 10.');
  if (!validComparison(value.comparison)) throw new Error('Comparison must be easier, expected, harder, or null.');
  if (!validContinuousGps(value.continuousGps)) throw new Error('continuousGps must be true when present.');
  if (!validComfortableDistanceMeters(value.comfortableDistanceMeters, value.comparison)) {
    throw new Error('comfortableDistanceMeters must be a finite positive number only when comparison is harder.');
  }
  const hasExtra = value.continuousGps === true || value.comfortableDistanceMeters !== undefined;
  if (value.exertion === null && value.comparison === null && !hasExtra) return null;
  const out: WorkoutFeedback = { version: 1, exertion: value.exertion, comparison: value.comparison };
  if (value.continuousGps === true) out.continuousGps = true;
  if (value.comfortableDistanceMeters !== undefined) out.comfortableDistanceMeters = value.comfortableDistanceMeters;
  return JSON.stringify(out);
}

/** Older free-text feedback remains readable history, but cannot be treated as a structured answer. */
export function decodeWorkoutFeedback(value: string | null): WorkoutFeedback | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (parsed.version !== 1) return null;
    if (!validExertion(parsed.exertion)) return null;
    if (!validComparison(parsed.comparison)) return null;
    if (!validContinuousGps(parsed.continuousGps)) return null;
    const comparison = parsed.comparison as WorkoutFeedback['comparison'];
    if (!validComfortableDistanceMeters(parsed.comfortableDistanceMeters, comparison)) return null;
    const out: WorkoutFeedback = { version: 1, exertion: parsed.exertion as number | null, comparison };
    if (parsed.continuousGps === true) out.continuousGps = true;
    if (parsed.comfortableDistanceMeters !== undefined) out.comfortableDistanceMeters = parsed.comfortableDistanceMeters as number;
    return out;
  } catch {
    return null;
  }
}

export function displayWorkoutFeedback(value: string | null): string | null {
  const feedback = decodeWorkoutFeedback(value); if (!feedback) return value;
  const comparison = feedback.comparison === 'easier' ? 'Easier than expected' : feedback.comparison === 'expected' ? 'As expected' : feedback.comparison === 'harder' ? 'Harder than expected' : null;
  return [feedback.exertion === null ? null : `${feedback.exertion}/10 effort`, comparison].filter(Boolean).join(' · ') || null;
}
