import { matchesApprovedPaceRevisionRelease } from '@/domain/planning/approvedPaceRevisionRelease';
import type { PaceRevisionReleaseRow } from '@/domain/planning/approvedPaceRevisionRelease';

const row: PaceRevisionReleaseRow = {
  goal_family: '10k', goal_distance_m: 10000,
  policy_id: 'runsensei.event_distance_successor.10k', policy_version: '4.2.0-draft',
  packet_id: '00000000-0000-4000-8000-000000000001',
  packet_digest: 'f'.repeat(64),
  calendar_digest: '81ce3b7d1e4ba153e9451e946dc678b6f332e2b221bcb9c14ada39298151baa2',
};

it('requires the exact approved v4.2 packet and rejects v4.1 or altered digests', () => {
  expect(matchesApprovedPaceRevisionRelease(row, '10k')).toBe(true);
  expect(matchesApprovedPaceRevisionRelease({ ...row, policy_version: '4.1.0-draft' }, '10k')).toBe(false);
  expect(matchesApprovedPaceRevisionRelease({ ...row, packet_digest: 'broken' }, '10k')).toBe(false);
  expect(matchesApprovedPaceRevisionRelease({ ...row, calendar_digest: '0'.repeat(64) }, '10k')).toBe(false);
  expect(matchesApprovedPaceRevisionRelease({ ...row, goal_family: '5k' }, '10k')).toBe(false);
});
