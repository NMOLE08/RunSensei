import type { PacePrescription, PaceRange, StructuredQualityWorkout, StructuredWorkoutStep } from './coachingEngineContracts';

const POLICY_VERSION = 'structured-quality-workout.norwegian-4x4.v1.draft';

function rangeMidpoint(range: PaceRange | null): number | null {
  if (!range) return null;
  return Math.round((range.minSecondsPerKm + range.maxSecondsPerKm) / 2);
}

function findRange(prescription: PacePrescription, label: string): PaceRange | null {
  return prescription.paceRanges.find((range) => range.label === label) ?? null;
}

function step(
  kind: StructuredWorkoutStep['kind'],
  durationSeconds: number,
  paceRange: PaceRange | null,
  effortCue: string,
  rpe: string,
  talkTest: string,
  label: string,
): StructuredWorkoutStep {
  const numericalAvailable = paceRange !== null;
  return {
    kind,
    label,
    durationSeconds,
    repeats: 1,
    paceSecondsPerKm: numericalAvailable ? rangeMidpoint(paceRange) : null,
    paceRange: numericalAvailable ? paceRange : null,
    effortCue,
    rpe,
    talkTest,
  };
}

export function buildNorwegian4x4(pacePrescription: PacePrescription): StructuredQualityWorkout {
  const numericalPaceAvailable = (pacePrescription.state === 'calibrated' || pacePrescription.state === 'estimated') && pacePrescription.paceRanges.length > 0;
  const intervalRange = numericalPaceAvailable ? findRange(pacePrescription, 'interval') : null;
  const easyRange = numericalPaceAvailable ? findRange(pacePrescription, 'easy') : null;

  const steps: StructuredWorkoutStep[] = [
    step('warmup', 600, null, 'Easy warm-up', '2-3', 'full sentences', 'Warm-up'),
    step('work', 240, intervalRange, 'Hard 4-minute interval', '8-9', 'few words', 'Work interval 1'),
    step('recovery', 180, easyRange, 'Easy active recovery', '3-4', 'full sentences', 'Active recovery 1'),
    step('work', 240, intervalRange, 'Hard 4-minute interval', '8-9', 'few words', 'Work interval 2'),
    step('recovery', 180, easyRange, 'Easy active recovery', '3-4', 'full sentences', 'Active recovery 2'),
    step('work', 240, intervalRange, 'Hard 4-minute interval', '8-9', 'few words', 'Work interval 3'),
    step('recovery', 180, easyRange, 'Easy active recovery', '3-4', 'full sentences', 'Active recovery 3'),
    step('work', 240, intervalRange, 'Hard 4-minute interval', '8-9', 'few words', 'Work interval 4'),
    step('cooldown', 600, null, 'Easy cool-down', '2-3', 'full sentences', 'Cool-down'),
  ];

  const totalSeconds = steps.reduce((sum, item) => sum + item.durationSeconds * item.repeats, 0);

  return {
    kind: 'norwegian_4x4',
    policyVersion: POLICY_VERSION,
    reviewStatus: 'draft',
    releaseBlocked: true,
    notForProduction: true,
    totalSeconds,
    warmupSeconds: 600,
    workSeconds: 240,
    recoverySeconds: 180,
    cooldownSeconds: 600,
    workIntervals: 4,
    recoveryIntervals: 3,
    steps,
    reasonCodes: numericalPaceAvailable ? ['numerical_pace_available'] : ['numerical_pace_unavailable_effort_only'],
  };
}