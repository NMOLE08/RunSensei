type WorkoutMode = 'run' | 'walk';

let pendingMode: WorkoutMode | null = null;

export function requestCoachRun(mode: WorkoutMode) {
  pendingMode = mode;
}

export function consumeCoachRun(mode: WorkoutMode | undefined) {
  const approved = mode !== undefined && mode === pendingMode;
  pendingMode = null;
  return approved;
}
