import { MAX_ACTIVATABLE_PLAN_WEEKS } from '../coaching/workloadEngine';
import type { GoalFamily, ScheduledPolicyWorkout } from './multiDistancePolicy';
import type { LogicalSession, SessionAssignment } from '../training/entities';

export type DynamicReleaseRow = { goal_family: GoalFamily; goal_distance_m: number; policy_id: string; policy_version: string; packet_digest: string; packet_id: string };
export type ApprovedCalendar = { goal: GoalFamily; policyId: string; policyVersion: string; weeks: readonly { week: number; workouts: readonly ScheduledPolicyWorkout[] }[] };

const release: Record<GoalFamily, Pick<DynamicReleaseRow, 'goal_distance_m' | 'policy_id' | 'policy_version' | 'packet_digest'>> = {
  '5k': { goal_distance_m: 5000, policy_id: 'runsensei.event_distance_successor.5k', policy_version: '4.1.0-draft', packet_digest: '0d97d80367e15e3c1ce24ad66e8bf6df8909dab6584eb23bc96d7699ff7c04b3' },
  '10k': { goal_distance_m: 10000, policy_id: 'runsensei.event_distance_successor.10k', policy_version: '4.1.0-draft', packet_digest: 'd9d1a40f46ad2734d4c864aa415c7a84b6d65748af1e991de93dea8c97f10639' },
  half_marathon: { goal_distance_m: 21097, policy_id: 'runsensei.event_distance_successor.half_marathon', policy_version: '4.1.0-draft', packet_digest: '3a83ec27e058e6479856c473be9f9d6b2ae3df7aef1b6fc8c7bef9bcffd29d77' },
  marathon: { goal_distance_m: 42195, policy_id: 'runsensei.event_distance_successor.marathon', policy_version: '4.1.0-draft', packet_digest: 'bce8be7d022ca25f15b6d64e32b9e47e609e23f92a39403eb7e41e976e9ebfde' },
};

export function matchesApprovedDynamicRelease(row: DynamicReleaseRow, goal: GoalFamily, policyId: string, policyVersion: string): boolean {
  const expected = release[goal];
  return row.goal_family === goal && row.goal_distance_m === expected.goal_distance_m
    && row.policy_id === expected.policy_id && row.policy_id === policyId
    && row.policy_version === expected.policy_version && row.policy_version === policyVersion
    && row.packet_digest === expected.packet_digest && /^[0-9a-f-]{36}$/.test(row.packet_id);
}

export function validateApprovedCalendar(calendar: ApprovedCalendar, objective: string): boolean {
  if (!calendar.weeks.length || calendar.weeks.length > MAX_ACTIVATABLE_PLAN_WEEKS || (calendar.policyVersion !== '4.1.0-draft' && calendar.policyVersion !== '4.2.0-draft')) return false;
  const expectedRoles = objective === 'finish' ? ['easy', 'long'] : objective === 'improve_performance' ? ['easy', 'quality', 'long'] : null;
  if (!expectedRoles) return false;
  const seen = new Set<string>();
  for (const [index, week] of calendar.weeks.entries()) {
    if (week.week !== index + 1 || week.workouts.length !== expectedRoles.length) return false;
    const roles = week.workouts.map(w => w.role);
    if (index === calendar.weeks.length - 1) {
      const eventIndex = roles.indexOf('event');
      if (eventIndex < 0) return false;
      roles[eventIndex] = 'long';
    } else if (roles.includes('event')) return false;
    if (JSON.stringify(roles) !== JSON.stringify(expectedRoles)) return false;
    for (const workout of week.workouts) {
      if (workout.week !== week.week || !/^\d{4}-\d{2}-\d{2}$/.test(workout.date) || !workout.steps.length) return false;
      const key = `${workout.date}:${workout.slot}`;
      if (seen.has(key)) return false;
      seen.add(key);
    }
  }
  return true;
}

export function assignmentForApprovedWorkout(workout: ScheduledPolicyWorkout, planId: string, revisionId: string, logical: LogicalSession): SessionAssignment {
  return {
    id: `assignment:${planId}:${workout.date}:${workout.slot}`, logicalSessionId: logical.id, revisionId,
    plannedDate: workout.date, phase: workout.phase, role: workout.role,
    prescriptionJson: JSON.stringify({
      week: workout.week,
      target: workout.target.kind === 'duration_seconds' ? { durationSeconds: workout.target.value } : workout.target.kind === 'distance_meters' ? { distanceMeters: workout.target.value } : {},
      purpose: workout.purpose,
      effortCue: workout.steps.map(step => step.effort).filter(Boolean).join(' · ') || 'Follow the workout guidance.',
      steps: workout.steps.map(step => ({ label: step.kind, instruction: step.instruction, durationSeconds: step.target.kind === 'duration_seconds' ? step.target.value * step.repeats : undefined, distanceMeters: step.target.kind === 'distance_meters' ? step.target.value * step.repeats : undefined, paceRange: step.paceRange })),
      approvedAlternatives: [], policyReferences: workout.policyReferences,
    }),
  };
}
