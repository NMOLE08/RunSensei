import type { MultiDistanceTrainingPolicy, PolicyWeek } from '@/domain/planning/multiDistancePolicy';
import type { PacePrescription, WorkloadPlan } from './coachingEngineContracts';
import { buildDraftEventDistanceWorkout } from './eventDistanceWorkoutBuilder';

type SupportedGoal = '5k' | '10k' | 'half_marathon' | 'marathon';

type DurationEntry = number | Readonly<{ eventDistanceMeters: number; label: string }>;

export type EventDistanceSuccessorPolicyInput = Readonly<{
  goalFamily: SupportedGoal;
  workloadPlan: WorkloadPlan;
  pacePrescription: PacePrescription;
}>;

const tenKilometreDurations = Object.freeze({
  quality: [50, 62, 40, 71, 55, 62, 55, 74, 55, 55, 42, 30] as const,
  easy: [23, 26, 36, 28, 27, 26, 28, 24, 28, 28, 28, 14] as const,
  long: [
    40,
    50,
    50,
    { eventDistanceMeters: 5_000, label: '5K time trial or race' },
    60,
    50,
    60,
    { eventDistanceMeters: 8_000, label: '8K / 5-mile time trial or race' },
    60,
    50,
    40,
    { eventDistanceMeters: 10_000, label: '10K goal event' },
  ] as const satisfies readonly DurationEntry[],
});

const fiveKilometreDurations = Object.freeze({
  quality: [30, 32, 35, 30, 38, 40, 35, 42, 45, 38, 35, 25] as const,
  easy: [25, 28, 30, 25, 30, 32, 28, 35, 35, 30, 25, 20] as const,
  long: [35, 40, 45, 35, 50, 55, 45, 60, 65, 50, 40, { eventDistanceMeters: 5_000, label: '5K goal event' }] as const satisfies readonly DurationEntry[],
});

const marathon18Durations = Object.freeze({
  quality: [20, 35, 30, 30, 40, 40, 40, 40, 40, 45, 45, 45, 40, 45, 45, 40, 40, 30] as const,
  easy: [30, 35, 30, 30, 30, 40, 40, 45, 30, 30, 45, 45, 45, 45, 45, 45, 30, 20] as const,
  long: [40, 50, 60, 60, 70, 80, 90, 60, 100, 110, 120, 90, 135, 150, 165, 75, 60, { eventDistanceMeters: 42_195, label: 'Marathon goal event' }] as const satisfies readonly DurationEntry[],
});

// Independent short-horizon draft. It is intentionally a separate progression,
// not an automatic compression of the 18-week arrays.
const marathon16Durations = Object.freeze({
  quality: [20, 35, 30, 30, 40, 40, 40, 35, 40, 45, 45, 40, 45, 40, 35, 25] as const,
  easy: [30, 35, 30, 30, 30, 40, 40, 35, 30, 45, 45, 40, 45, 40, 30, 20] as const,
  long: [40, 50, 60, 60, 70, 80, 90, 60, 100, 110, 120, 90, 135, 150, 75, { eventDistanceMeters: 42_195, label: 'Marathon goal event' }] as const satisfies readonly DurationEntry[],
});

const halfMarathon14Durations = Object.freeze({
  quality: [35, 40, 45, 35, 45, 50, 40, 50, 55, 45, 55, 45, 35, 25] as const,
  easy: [25, 30, 30, 30, 35, 35, 30, 40, 40, 35, 45, 40, 30, 25] as const,
  long: [45, 55, 65, 50, 75, 85, 60, 95, 105, 75, 115, 125, 75, { eventDistanceMeters: 21_097.5, label: 'Half-marathon goal event' }] as const satisfies readonly DurationEntry[],
});

const halfMarathon16Durations = Object.freeze({
  quality: [35, 40, 45, 45, 35, 45, 50, 40, 50, 55, 45, 55, 50, 45, 35, 25] as const,
  easy: [25, 30, 30, 35, 30, 35, 40, 35, 40, 45, 35, 45, 45, 40, 30, 25] as const,
  long: [45, 50, 55, 65, 50, 75, 85, 60, 95, 105, 75, 115, 125, 135, 80, { eventDistanceMeters: 21_097.5, label: 'Half-marathon goal event' }] as const satisfies readonly DurationEntry[],
});

function fail(message: string): never {
  throw new Error(`buildEventDistanceSuccessorPolicy: ${message}`);
}

function phaseForWeek(week: number, totalWeeks: number): string {
  if (week === totalWeeks) return 'event';
  if (week >= totalWeeks - 2) return 'taper';
  if (week <= 4) return 'base';
  return 'development';
}

export function buildEventDistanceSuccessorPolicy(input: EventDistanceSuccessorPolicyInput): MultiDistanceTrainingPolicy {
  const { goalFamily, workloadPlan, pacePrescription } = input;
  const expectedWeeks = goalFamily === '5k' || goalFamily === '10k' ? 12 : workloadPlan.weeks;
  if (goalFamily === 'half_marathon' && expectedWeeks !== 14 && expectedWeeks !== 16) fail('half marathon requires a 14- or 16-week workload plan');
  if (goalFamily === 'marathon' && expectedWeeks !== 16 && expectedWeeks !== 18) fail('marathon requires a 16- or 18-week workload plan');
  if (expectedWeeks === null) fail('workload plan duration is required');
  if (workloadPlan.kind !== 'plan' || workloadPlan.weeks !== expectedWeeks) fail(`expected a ${expectedWeeks}-week workload plan`);
  if (workloadPlan.sessionsPerWeek === null) fail('sessionsPerWeek is required');
  if ((goalFamily === '5k' || goalFamily === '10k') && workloadPlan.sessionsPerWeek !== 2 && workloadPlan.sessionsPerWeek !== 3) fail(`${goalFamily} requires two or three weekly sessions`);
  if (goalFamily === 'half_marathon' && workloadPlan.sessionsPerWeek !== 2 && workloadPlan.sessionsPerWeek !== 3) fail('half marathon requires two or three weekly sessions');
  if (goalFamily === 'marathon' && workloadPlan.sessionsPerWeek !== 3) fail('marathon requires three weekly sessions');
  if (workloadPlan.weekMetadata.length !== expectedWeeks) fail('week metadata is incomplete');

  const durations = goalFamily === '5k'
    ? fiveKilometreDurations
    : goalFamily === '10k'
    ? tenKilometreDurations
    : goalFamily === 'marathon'
      ? expectedWeeks === 16 ? marathon16Durations : marathon18Durations
      : expectedWeeks === 14
        ? halfMarathon14Durations
        : halfMarathon16Durations;
  const weeks: PolicyWeek[] = [];
  for (let weekNumber = 1; weekNumber <= expectedWeeks; weekNumber += 1) {
    const metadata = workloadPlan.weekMetadata[weekNumber - 1];
    if (!metadata || metadata.weekNumber !== weekNumber) fail(`week ${weekNumber} metadata is missing`);
    const sessions = workloadPlan.sessions.filter((session) => session.weekNumber === weekNumber);
    if (sessions.length !== workloadPlan.sessionsPerWeek) fail(`week ${weekNumber} session count is inconsistent`);
    const phase = phaseForWeek(weekNumber, expectedWeeks);
    const workouts = sessions.map((session) => {
      if (session.role === 'easy') {
        return buildDraftEventDistanceWorkout({
          slot: `easy-w${weekNumber}`,
          role: 'easy',
          phase,
          purpose: 'Easy conversational running.',
          requirement: session.requirement,
          durationMinutes: durations.easy[weekNumber - 1]!,
          eventDistanceMeters: null,
          qualityType: 'none',
          pacePrescription,
        });
      }
      if (session.role === 'quality') {
        return buildDraftEventDistanceWorkout({
          slot: `quality-w${weekNumber}`,
          role: 'quality',
          phase,
          purpose: metadata.quality === 'norwegian_4x4' ? 'Norwegian-inspired 4 × 4 interval session.' : metadata.quality === 'controlled_steady' ? 'Controlled steady running.' : 'Controlled quality running.',
          requirement: session.requirement,
          durationMinutes: metadata.quality === 'norwegian_4x4' ? null : durations.quality[weekNumber - 1]!,
          eventDistanceMeters: null,
          qualityType: metadata.quality,
          pacePrescription,
        });
      }
      if (session.role === 'long') {
        const entry = durations.long[weekNumber - 1]!;
        if (typeof entry !== 'number') {
          return buildDraftEventDistanceWorkout({
            slot: `event-w${weekNumber}`,
            role: 'event',
            phase,
            purpose: entry.label,
            requirement: session.requirement,
            durationMinutes: null,
            eventDistanceMeters: entry.eventDistanceMeters,
            qualityType: 'none',
            pacePrescription,
          });
        }
        return buildDraftEventDistanceWorkout({
          slot: `long-w${weekNumber}`,
          role: 'long',
          phase,
          purpose: 'Long conversational run.',
          requirement: session.requirement,
          durationMinutes: entry,
          eventDistanceMeters: null,
          qualityType: 'none',
          pacePrescription,
        });
      }
      fail(`unsupported workload role ${session.role}`);
    });
    weeks.push({
      week: weekNumber,
      phase,
      workouts,
      recoveryWeek: metadata.recoveryWeek,
      taper: metadata.taperWeek,
    });
  }

  return {
    id: goalFamily === '5k' ? 'torto.5k.established.workload_pace' : goalFamily === '10k' ? 'torto.10k.workload_pace' : goalFamily === 'half_marathon' ? 'torto.half_marathon.workload_pace' : 'torto.marathon.workload_pace',
    version: '2.0.0-draft',
    goalFamily,
    lifecycle: 'under_review',
    releaseAuthorized: false,
    supportedFrequency: [workloadPlan.sessionsPerWeek],
    minimumRecoveryDays: 1,
    availabilityTimeRequirement: 'not_collected',
    sourceReferences: [goalFamily === '5k' ? 'torto-original-established-5k-12-draft-v1' : goalFamily === '10k' ? 'nyrr-10k-conservative-v1' : goalFamily === 'half_marathon' ? 'torto-original-half-marathon-14-16-draft-v1' : 'nyrr-marathon-conservative-v1'],
    requiredEvidence: ['current_weekly_minutes', 'current_longest_session_minutes', 'comfortable_run_minutes', 'current_capacity_confirmation', 'available_days'],
    missingCapabilities: ['qualified_coaching_review', 'exact_version_release_authorization', 'automatic_adaptation'],
    weeks,
  };
}
