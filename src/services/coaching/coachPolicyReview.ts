import { supabase } from '@/services/auth/supabase';

/** The four product distances whose server-authored packets can be reviewed. */
export const POLICY_REVIEW_DISTANCES = [
  { goalDistanceM: 5000, label: '5K' },
  { goalDistanceM: 10000, label: '10K' },
  { goalDistanceM: 21097, label: '21K' },
  { goalDistanceM: 42195, label: '42K' },
] as const;

export type PolicyReviewDistance = (typeof POLICY_REVIEW_DISTANCES)[number];

export type PolicyReviewPacket = {
  id: string;
  goalDistanceM: number;
  version: string;
  content: Record<string, unknown>;
  sha256Digest: string;
  createdAt: string;
};

export type PolicyReviewApproval = {
  id: string;
  coachUserId: string;
  packetId: string;
  packetDigest: string;
  notes: string | null;
  approvedAt: string;
};

export type DistancePolicyReview = {
  goalDistanceM: number;
  label: string;
  status: 'pending' | 'approved';
  packet: PolicyReviewPacket | null;
  /** Approvals are only counted when both the packet id and exact digest match. */
  approvals: readonly PolicyReviewApproval[];
  currentUserApproval: PolicyReviewApproval | null;
};

export type CoachPolicyReviewSnapshot = {
  userId: string;
  isCoach: boolean;
  distances: readonly DistancePolicyReview[];
  loadedAt: string;
};

type PacketRow = {
  id: string;
  goal_distance_m: number;
  version: string;
  content: Record<string, unknown> | null;
  sha256_digest: string;
  created_at: string;
};

type ApprovalRow = {
  id: string;
  coach_user_id: string;
  packet_id: string;
  packet_digest: string;
  notes: string | null;
  approved_at: string;
};

const packetColumns = 'id,goal_distance_m,version,content,sha256_digest,created_at';
const approvalColumns = 'id,coach_user_id,packet_id,packet_digest,notes,approved_at';
const digestPattern = /^[0-9a-f]{64}$/;

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The coach policy review could not be loaded.';
}

async function currentUserId(): Promise<string | null> {
  const auth = supabase.auth;
  let lastError: unknown = null;
  if (typeof auth.getSession === 'function') {
    try {
      const { data, error } = await auth.getSession();
      if (!error && data.session?.user.id) return data.session.user.id;
      if (error) lastError = error;
    } catch (error) {
      lastError = error;
    }
  }
  if (typeof auth.getUser === 'function') {
    try {
      const { data, error } = await auth.getUser();
      if (!error && data.user?.id) return data.user.id;
      if (error) lastError = error;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw new Error(errorMessage(lastError));
  return null;
}

function mapPacket(row: PacketRow): PolicyReviewPacket {
  return {
    id: row.id,
    goalDistanceM: row.goal_distance_m,
    version: row.version,
    content: row.content && typeof row.content === 'object' ? row.content : {},
    sha256Digest: row.sha256_digest,
    createdAt: row.created_at,
  };
}

function mapApproval(row: ApprovalRow): PolicyReviewApproval {
  return {
    id: row.id,
    coachUserId: row.coach_user_id,
    packetId: row.packet_id,
    packetDigest: row.packet_digest,
    notes: row.notes,
    approvedAt: row.approved_at,
  };
}

function newestFirst(a: PolicyReviewPacket, b: PolicyReviewPacket): number {
  const difference = Date.parse(b.createdAt) - Date.parse(a.createdAt);
  return Number.isFinite(difference) && difference !== 0 ? difference : a.id.localeCompare(b.id);
}

/** Loads the authenticated account's membership, every packet, and every approval. */
export async function loadCoachPolicyReview(): Promise<CoachPolicyReviewSnapshot> {
  const userId = await currentUserId();
  if (!userId) throw new Error('Sign in to review coach policy packets.');

  const [membershipResult, packetsResult, approvalsResult] = await Promise.all([
    supabase.from('coach_role_members').select('user_id').eq('user_id', userId).maybeSingle(),
    supabase.from('policy_review_packets').select(packetColumns),
    supabase.from('policy_review_packet_approvals').select(approvalColumns),
  ]);

  if (membershipResult.error) throw new Error(errorMessage(membershipResult.error));
  if (packetsResult.error) throw new Error(errorMessage(packetsResult.error));
  if (approvalsResult.error) throw new Error(errorMessage(approvalsResult.error));

  const packets = ((packetsResult.data ?? []) as PacketRow[]).map(mapPacket).sort(newestFirst);
  const approvals = ((approvalsResult.data ?? []) as ApprovalRow[]).map(mapApproval);
  const membership = (Array.isArray(membershipResult.data) ? membershipResult.data[0] : membershipResult.data) as { user_id?: string } | null;
  const isCoach = Boolean(membership && membership.user_id === userId);

  return {
    userId,
    isCoach,
    distances: POLICY_REVIEW_DISTANCES.map(({ goalDistanceM, label }) => {
      // The newest immutable packet for a distance is the only one offered for approval.
      const packet = packets.find((candidate) => candidate.goalDistanceM === goalDistanceM) ?? null;
      const packetApprovals = packet
        ? approvals.filter((approval) => approval.packetId === packet.id && approval.packetDigest === packet.sha256Digest)
        : [];
      return {
        goalDistanceM,
        label,
        status: packetApprovals.length > 0 ? 'approved' : 'pending',
        packet,
        approvals: packetApprovals,
        currentUserApproval: packetApprovals.find((approval) => approval.coachUserId === userId) ?? null,
      };
    }),
    loadedAt: new Date().toISOString(),
  };
}

/**
 * Records a coach approval for one exact packet and digest. The server verifies
 * coach membership and digest equality. This never authorizes release.
 */
export async function approvePolicyReviewPacket(
  packetId: string,
  packetDigest: string,
  notes: string | null = null,
): Promise<PolicyReviewApproval> {
  if (!packetId) throw new Error('A packet id is required.');
  if (!digestPattern.test(packetDigest)) throw new Error('The exact 64-character packet digest is required.');

  const { data, error } = await supabase.rpc('approve_policy_review_packet', {
    p_packet_id: packetId,
    p_packet_digest: packetDigest,
    p_notes: notes,
  });
  if (error) throw new Error(errorMessage(error));

  const row = (Array.isArray(data) ? data[0] : data) as ApprovalRow | null;
  if (!row) throw new Error('The server did not return the recorded approval.');
  return mapApproval(row);
}

export const approveCoachPolicyReviewPacket = approvePolicyReviewPacket;
