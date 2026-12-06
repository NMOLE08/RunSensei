import { readFileSync } from 'node:fs';
import { assignmentForApprovedWorkout, matchesApprovedDynamicRelease, validateApprovedCalendar, type ApprovedCalendar, type DynamicReleaseRow } from '../../src/domain/planning/approvedDynamicRelease';

const fixtures = [
  ['5k', 5000, '0d97d80367e15e3c1ce24ad66e8bf6df8909dab6584eb23bc96d7699ff7c04b3'],
  ['10k', 10000, 'd9d1a40f46ad2734d4c864aa415c7a84b6d65748af1e991de93dea8c97f10639'],
  ['half_marathon', 21097, '3a83ec27e058e6479856c473be9f9d6b2ae3df7aef1b6fc8c7bef9bcffd29d77'],
  ['marathon', 42195, 'bce8be7d022ca25f15b6d64e32b9e47e609e23f92a39403eb7e41e976e9ebfde'],
] as const;

describe('approved dynamic distance release', () => {
  for (const [goal] of fixtures) {
    it(`validates every coach-reviewed v4.2 ${goal} example`, () => {
      const packet = JSON.parse(readFileSync(`artifacts/coach-review/dynamic-distance-v4.2/${goal}-4.2.0-draft.json`, 'utf8'));
      for (const example of packet.calendarExamples.examples) {
        const calendar: ApprovedCalendar = { goal, policyId: packet.policyId, policyVersion: packet.policyVersion, weeks: example.allWeeks };
        expect(validateApprovedCalendar(calendar, example.variant.startsWith('finish') ? 'finish' : 'improve_performance')).toBe(true);
      }
    });
  }
  for (const [goal, distance, digest] of fixtures) {
    it(`accepts every coach-reviewed ${goal} calendar and rejects a changed release`, () => {
      const filename = `artifacts/coach-review/dynamic-distance-v4.1/${goal === 'half_marathon' ? 'half_marathon' : goal === 'marathon' ? 'marathon' : goal}-4.1.0-draft.json`;
      const packet = JSON.parse(readFileSync(filename, 'utf8'));
      const row: DynamicReleaseRow = {
        goal_family: goal, goal_distance_m: distance,
        policy_id: packet.sourcePolicy.id, policy_version: packet.sourcePolicy.version,
        packet_digest: digest, packet_id: '708c2cb0-6a80-4466-8101-5fdadb2a5995',
      };
      expect(matchesApprovedDynamicRelease(row, goal, row.policy_id, row.policy_version)).toBe(true);
      expect(matchesApprovedDynamicRelease({ ...row, packet_digest: '0'.repeat(64) }, goal, row.policy_id, row.policy_version)).toBe(false);
      expect(matchesApprovedDynamicRelease(row, goal, row.policy_id, '4.1.1')).toBe(false);
      for (const example of packet.calendarExamples.examples) {
        const calendar: ApprovedCalendar = { goal, policyId: row.policy_id, policyVersion: row.policy_version, weeks: example.allWeeks };
        const objective = example.variant.startsWith('finish') ? 'finish' : 'improve_performance';
        expect(validateApprovedCalendar(calendar, objective)).toBe(true);
        const workouts = calendar.weeks.flatMap(week => week.workouts);
        const assignments = workouts.map(workout => assignmentForApprovedWorkout(workout, 'plan-test', 'revision-test', { id: `logical:${workout.date}:${workout.slot}`, planId: 'plan-test', stableKey: `${workout.week}:${workout.slot}`, createdAt: '2026-12-06T00:00:00Z' }));
        expect(new Set(assignments.map(item => item.id)).size).toBe(workouts.length);
        for (const [index, item] of assignments.entries()) {
          const prescription = JSON.parse(item.prescriptionJson);
          expect(prescription.week).toBe(workouts[index].week);
          expect(prescription.purpose).toBe(workouts[index].purpose);
          expect(prescription.steps).toHaveLength(workouts[index].steps.length);
        }
        const broken = { ...calendar, weeks: calendar.weeks.map((week, index) => index === 0
          ? { ...week, workouts: week.workouts.filter(workout => workout.role !== 'easy') }
          : week) };
        expect(validateApprovedCalendar(broken, objective)).toBe(false);
      }
    });
  }
});
