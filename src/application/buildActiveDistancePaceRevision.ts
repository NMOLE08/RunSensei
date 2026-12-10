import type { AuditEvent, LogicalSession, PlanSnapshot, SessionAssignment } from '@/domain/training/entities';
import { assignmentForApprovedWorkout } from '@/domain/planning/approvedDynamicRelease';
import type { ActiveDistancePaceProposal } from './activeDistancePaceProposal';
import { matchesApprovedPaceRevisionRelease, type PaceRevisionReleaseRow } from '@/domain/planning/approvedPaceRevisionRelease';

type BaseReadyProposal = Extract<ActiveDistancePaceProposal, { kind: 'proposal' }>;
type ReadyProposal = Omit<BaseReadyProposal, 'adaptation'> & {
  adaptation: BaseReadyProposal['adaptation'] | 'completed_long_run_pace' | 'slower_run_pace' | 'comfortable_distance';
  paceOnlyAssignments?: readonly SessionAssignment[];
};

/** Builds a new immutable revision. The repository applies it atomically after release verification. */
export function buildActiveDistancePaceRevision(base: PlanSnapshot, proposal: ReadyProposal, release: PaceRevisionReleaseRow, now: string): {
  snapshot: PlanSnapshot; logicalSessions: LogicalSession[]; event: AuditEvent;
} {
  if (base.plan.mode !== 'real' || base.plan.recommendationState === 'health_hold') throw new Error('Active real plan required');
  if (!matchesApprovedPaceRevisionRelease(release, proposal.candidate.goalFamily)) throw new Error('Exact coach-reviewed pace revision release required');
  const revisionId = `revision:${base.revision.id}:${proposal.inputFingerprint}`;
  const oldAssignments: SessionAssignment[] = proposal.frozen.map((item) => ({ ...item, id: `${revisionId}:${item.logicalSessionId}`, revisionId }));

  let logicalSessions: LogicalSession[] = [];
  let futureAssignments: SessionAssignment[] = [];
  let engineVersion = 'dynamic-distance-v4.2';
  let templateVersion = proposal.candidate.policy.version;
  let ruleVersion = proposal.candidate.policy.version;

  if (proposal.paceOnlyAssignments) {
    // Pace-only: keep dates/roles/targets/updated steps as provided, preserve original logical sessions, and do not regenerate.
    engineVersion = base.revision.engineVersion;
    templateVersion = base.revision.templateVersion;
    ruleVersion = base.revision.ruleVersion;
    futureAssignments = proposal.paceOnlyAssignments.map((item) => ({ ...item, id: `${revisionId}:${item.logicalSessionId}`, revisionId }));
  } else {
    const workouts = proposal.candidate.weeks.flatMap((week) => week.workouts);
    logicalSessions = workouts.map((workout) => ({
      id: `logical:${revisionId}:${workout.date}:${workout.slot}`,
      planId: base.plan.id,
      stableKey: `revision-${revisionId}:${workout.date}:${workout.slot}`,
      createdAt: now,
    }));
    const completedWeeks = new Set(proposal.frozen.map((item) => {
      try { return (JSON.parse(item.prescriptionJson) as { week?: number }).week; } catch { return undefined; }
    }).filter((week): week is number => typeof week === 'number')).size;
    futureAssignments = workouts.map((workout, index) => {
      const assignment = assignmentForApprovedWorkout(workout, base.plan.id, revisionId, logicalSessions[index]!);
      const prescription = JSON.parse(assignment.prescriptionJson) as Record<string, unknown>;
      return { ...assignment, id: `${revisionId}:${logicalSessions[index]!.id}`, prescriptionJson: JSON.stringify({ ...prescription, week: workout.week + completedWeeks }) };
    });
  }

  let explanation: Record<string, unknown> = {};
  try { explanation = JSON.parse(base.revision.explanationJson) as Record<string, unknown>; } catch { /* Keep the immutable revision valid when legacy metadata is malformed. */ }
  const snapshot: PlanSnapshot = {
    plan: { ...base.plan, activeRevisionId: revisionId, recommendationState: 'active', validationFingerprint: proposal.inputFingerprint },
    revision: {
      id: revisionId, planId: base.plan.id, parentRevisionId: base.revision.id,
      engineVersion, templateVersion, ruleVersion, inputFingerprint: proposal.inputFingerprint,
      explanationJson: JSON.stringify({ ...explanation, authorizationEvidence: { packetId: release.packet_id, digest: release.packet_digest, calendarDigest: release.calendar_digest },
        adaptation: proposal.adaptation, sourceLogIds: proposal.sourceLogIds,
        previousPaceSecondsPerKm: proposal.oldEasyPaceSecondsPerKm, newPaceSecondsPerKm: proposal.newEasyPaceSecondsPerKm,
        previousWeeks: proposal.oldWeekCount, revisedWeeks: proposal.newWeekCount, cutover: proposal.cutover }),
      createdAt: now,
    },
    assignments: [...oldAssignments, ...futureAssignments].sort((a, b) => a.plannedDate.localeCompare(b.plannedDate) || a.id.localeCompare(b.id)),
  };
  const event: AuditEvent = { id: `pace-revision:${base.revision.id}:${proposal.inputFingerprint}`, actionType: 'approved_pace_revision_applied',
    relatedIdsJson: JSON.stringify([base.revision.id, revisionId, release.packet_id, release.packet_digest, ...proposal.sourceLogIds]), occurredAt: now };
  return { snapshot, logicalSessions, event };
}
