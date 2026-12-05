import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { AppText, Button, Card, PageHeader, Screen, SectionHeader } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import {
  approvePolicyReviewPacket,
  loadCoachPolicyReview,
  type CoachPolicyReviewSnapshot,
  type DistancePolicyReview,
  type PolicyReviewApproval,
  type PolicyReviewPacket,
} from '@/services/coaching/coachPolicyReview';

type LoadStatus = 'loading' | 'ready' | 'offline' | 'error';

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The coach policy review could not be loaded.';
}

function isOfflineError(error: unknown): boolean {
  return /network|offline|internet|connection|failed to fetch|timed out|timeout/i.test(describeError(error));
}

function shortId(value: string): string {
  return value.length > 12 ? `${value.slice(0, 8)}…` : value;
}

function formatKey(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_.-]+/g, ' ').trim().toUpperCase();
}

function StatusBadge({ label, tone = 'pending' }: { label: string; tone?: 'pending' | 'approved' | 'view' }) {
  return (
    <View style={[styles.badge, tone === 'approved' && styles.badgeApproved, tone === 'view' && styles.badgeView]}>
      <AppText variant="meta" style={[styles.badgeText, tone === 'approved' && styles.badgeTextApproved]}>{label}</AppText>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <AppText variant="meta" style={styles.detailLabel}>{label}</AppText>
      <AppText style={styles.detailValue}>{value}</AppText>
    </View>
  );
}

function ContentValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <AppText style={styles.contentMuted}>Not provided</AppText>;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return <AppText style={styles.contentValue}>{String(value)}</AppText>;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <AppText style={styles.contentMuted}>No entries</AppText>;
    return (
      <View style={styles.contentChildren}>
        {value.map((item, index) => (
          <View key={index} style={styles.contentChild}>
            <AppText variant="meta" style={styles.contentIndex}>{index + 1}.</AppText>
            <View style={styles.contentChildBody}><ContentValue value={item} /></View>
          </View>
        ))}
      </View>
    );
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return <AppText style={styles.contentMuted}>No entries</AppText>;
    return (
      <View style={styles.contentChildren}>
        {entries.map(([key, child]) => (
          <View key={key} style={styles.contentObjectRow}>
            <AppText variant="meta" style={styles.contentKey}>{formatKey(key)}</AppText>
            <ContentValue value={child} />
          </View>
        ))}
      </View>
    );
  }
  return <AppText style={styles.contentValue}>{String(value)}</AppText>;
}

function PacketContent({ content }: { content: Record<string, unknown> }) {
  const entries = Object.entries(content);
  if (entries.length === 0) return <AppText style={styles.contentMuted}>The packet contains no content fields.</AppText>;
  return (
    <View style={styles.content}>
      {entries.map(([key, value]) => (
        <View key={key} style={styles.contentSection}>
          <AppText variant="label">{formatKey(key)}</AppText>
          <ContentValue value={value} />
        </View>
      ))}
    </View>
  );
}

function approvalSummary(review: DistancePolicyReview): string {
  if (!review.packet) return 'No packet exists.';
  if (review.currentUserApproval) return 'Your approval is recorded for this exact packet digest.';
  if (review.approvals.length > 0) return `${review.approvals.length} coach ${review.approvals.length === 1 ? 'approval is' : 'approvals are'} recorded; your approval is still pending.`;
  return 'No coach approval is recorded for this exact packet yet.';
}

function withRecordedApproval(snapshot: CoachPolicyReviewSnapshot, approval: PolicyReviewApproval): CoachPolicyReviewSnapshot {
  return {
    ...snapshot,
    distances: snapshot.distances.map((review) => {
      const packet = review.packet;
      if (!packet || packet.id !== approval.packetId || packet.sha256Digest !== approval.packetDigest) return review;
      const approvals = review.approvals.some((item) => item.id === approval.id) ? review.approvals : [...review.approvals, approval];
      return { ...review, approvals, currentUserApproval: approval };
    }),
  };
}

function PacketCard({ review, isCoach, userId, approvingPacketId, onApprove }: {
  review: DistancePolicyReview;
  isCoach: boolean;
  userId: string;
  approvingPacketId: string | null;
  onApprove: (review: DistancePolicyReview) => void;
}) {
  const packet: PolicyReviewPacket | null = review.packet;
  const approved = Boolean(review.currentUserApproval) || review.approvals.length > 0;
  const badge = !packet ? 'PENDING' : review.currentUserApproval ? 'APPROVED BY YOU' : approved ? 'APPROVED' : 'PENDING APPROVAL';
  const badgeTone = approved ? 'approved' : !packet ? 'pending' : 'pending';

  return (
    <Card tone={!packet ? 'soft' : approved ? 'moss' : 'butter'}>
      <View style={styles.cardHeading}>
        <AppText variant="title">{review.label}</AppText>
        <StatusBadge label={badge} tone={badgeTone} />
      </View>
      {!packet ? (
        <AppText style={styles.description}>
          No server-authored {review.label} policy packet exists yet. This distance remains pending; there is nothing to approve.
        </AppText>
      ) : (
        <>
          <AppText style={styles.description}>{approvalSummary(review)}</AppText>
          <View style={styles.rule} />
          <DetailRow label="PACKET ID" value={packet.id} />
          <DetailRow label="GOAL DISTANCE" value={`${packet.goalDistanceM} m`} />
          <DetailRow label="EXACT VERSION" value={packet.version} />
          <DetailRow label="SHA-256 DIGEST" value={packet.sha256Digest} />
          <DetailRow label="SERVER CREATED" value={packet.createdAt} />
          <DetailRow label="RELEASE AUTHORIZATION" value="Not granted by coach approval. This screen cannot release or publish runner plans." />
          <View style={styles.rule} />
          <AppText variant="title">Packet content</AppText>
          <PacketContent content={packet.content} />
          {review.approvals.length > 0 && (
            <>
              <View style={styles.rule} />
              <AppText variant="title">Recorded approvals</AppText>
              {review.approvals.map((approval) => (
                <DetailRow
                  key={approval.id}
                  label={approval.coachUserId === userId ? 'COACH · YOU' : `COACH · ${shortId(approval.coachUserId)}`}
                  value={`${approval.approvedAt}${approval.notes ? `\n${approval.notes}` : ''}`}
                />
              ))}
            </>
          )}
          <View style={styles.rule} />
          <AppText variant="meta">
            COACH APPROVAL IS REVIEW EVIDENCE ONLY. IT DOES NOT AUTHORIZE RELEASE, PUBLICATION, OR RUNNER PLAN ACTIVATION.
          </AppText>
          {isCoach && !review.currentUserApproval && (
            <Button
              label={approvingPacketId === packet.id ? 'Recording approval…' : `Approve ${review.label} packet`}
              tone="secondary"
              disabled={approvingPacketId !== null}
              accessibilityHint="Opens a confirmation with the exact packet version and digest before recording approval."
              onPress={() => onApprove(review)}
            />
          )}
          {!isCoach && <AppText variant="meta">Coach approval requires server-assigned coach membership.</AppText>}
        </>
      )}
    </Card>
  );
}

export default function CoachPolicyReviewScreen() {
  const [snapshot, setSnapshot] = useState<CoachPolicyReviewSnapshot | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [approvingPacketId, setApprovingPacketId] = useState<string | null>(null);

  const load = useCallback(async (quiet = false): Promise<boolean> => {
    if (!quiet) {
      setStatus('loading');
      setMessage(null);
    }
    try {
      const next = await loadCoachPolicyReview();
      setSnapshot(next);
      setStatus('ready');
      if (!quiet) setMessage(null);
      return true;
    } catch (error) {
      const nextMessage = describeError(error);
      if (quiet) {
        setStatus('ready');
        setMessage(`Your approval was recorded, but the review list could not be refreshed. ${nextMessage}`);
      } else {
        setSnapshot(null);
        setStatus(isOfflineError(error) ? 'offline' : 'error');
        setMessage(nextMessage);
      }
      return false;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const submitApproval = async (review: DistancePolicyReview) => {
    const packet = review.packet;
    if (!packet || !snapshot?.isCoach || review.currentUserApproval) return;
    setApprovingPacketId(packet.id);
    setMessage(null);
    try {
      const approval = await approvePolicyReviewPacket(packet.id, packet.sha256Digest);
      setSnapshot((current) => current ? withRecordedApproval(current, approval) : current);
      setStatus('ready');
      setMessage(`Approval recorded for ${review.label} version ${packet.version}, digest ${packet.sha256Digest}. This is review evidence only; it does not authorize release.`);
      await load(true);
    } catch (error) {
      setStatus('ready');
      setMessage(`Approval was not recorded. ${describeError(error)}`);
    } finally {
      setApprovingPacketId(null);
    }
  };

  const confirmApproval = (review: DistancePolicyReview) => {
    const packet = review.packet;
    if (!packet) return;
    Alert.alert(
      `Approve ${review.label} packet ${packet.version}?`,
      `Confirm that this is the exact packet you reviewed.\n\nVersion: ${packet.version}\nSHA-256 digest: ${packet.sha256Digest}\n\nCoach approval records review evidence only. It does not authorize release, publication, or runner plan activation.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Approve exact digest', onPress: () => { void submitApproval(review); } },
      ],
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Coach policy review' }} />
      <Screen>
        <PageHeader
          eyebrow="COACH REVIEW"
          title="Coach policy review"
          description="Inspect server-authored policy packets and record coach approval for one exact version and digest. Runner plan review stays separate."
        />
        <Card tone="soft">
          <AppText variant="title">Review evidence, not release authorization</AppText>
          <AppText style={styles.description}>
            Coach approval records that a coach reviewed one exact packet digest. It does not authorize release, publish a plan, or change any publication gate.
          </AppText>
        </Card>

        {status === 'loading' && (
          <Card>
            <AppText accessibilityLiveRegion="polite">Loading coach membership, server-authored packets, and approvals…</AppText>
          </Card>
        )}

        {status === 'offline' && (
          <Card tone="coral">
            <AppText accessibilityRole="alert">Coach policy review is unavailable while offline. No pending status or approval was inferred from cached data.</AppText>
            <AppText style={styles.description}>{message}</AppText>
            <Button label="Try again" tone="secondary" onPress={() => { void load(); }} />
          </Card>
        )}

        {status === 'error' && (
          <Card tone="coral">
            <AppText accessibilityRole="alert">{message ?? 'The coach policy review could not be loaded.'}</AppText>
            <Button label="Try again" tone="secondary" onPress={() => { void load(); }} />
          </Card>
        )}

        {snapshot && status !== 'loading' && status !== 'error' && (
          <>
            <Card tone={snapshot.isCoach ? 'moss' : 'soft'}>
              <View style={styles.cardHeading}>
                <AppText variant="title">Coach membership</AppText>
                <StatusBadge label={snapshot.isCoach ? 'COACH' : 'NO COACH ROLE'} tone={snapshot.isCoach ? 'approved' : 'view'} />
              </View>
              <AppText style={styles.description}>
                {snapshot.isCoach
                  ? 'This account has server-assigned coach membership. Approval is available only for a packet that exists.'
                  : 'This account does not have server-assigned coach membership. Packets and recordings are visible, but approval actions are unavailable.'}
              </AppText>
              <DetailRow label="ACCOUNT" value={shortId(snapshot.userId)} />
              <DetailRow label="APPROVAL ACTIONS" value={snapshot.isCoach ? 'Available for existing packets' : 'Unavailable without the coach role'} />
              <DetailRow label="RELEASE GATE" value="Unchanged. Coach approval never releases a plan." />
            </Card>

            <SectionHeader title="Distance review status" detail={snapshot.isCoach ? 'COACH' : 'APPROVAL UNAVAILABLE'} />
            {snapshot.distances.map((review) => (
              <PacketCard
                key={review.goalDistanceM}
                review={review}
                isCoach={snapshot.isCoach}
                userId={snapshot.userId}
                approvingPacketId={approvingPacketId}
                onApprove={confirmApproval}
              />
            ))}
          </>
        )}

        {message && status !== 'offline' && status !== 'error' && (
          <Card><AppText accessibilityLiveRegion="polite">{message}</AppText></Card>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  description: { color: colors.mutedInk, fontSize: 14, lineHeight: 21 },
  cardHeading: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between' },
  badge: { backgroundColor: colors.warningWash, borderRadius: 999, paddingHorizontal: spacing.xs, paddingVertical: spacing.xxs },
  badgeApproved: { backgroundColor: colors.successWash },
  badgeView: { backgroundColor: colors.surfaceMuted },
  badgeText: { color: colors.warning },
  badgeTextApproved: { color: colors.success },
  rule: { backgroundColor: colors.divider, height: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
  detailRow: { gap: 2, paddingVertical: spacing.xxs },
  detailLabel: { color: colors.subtleInk },
  detailValue: { fontSize: 14, lineHeight: 20 },
  content: { gap: spacing.sm },
  contentSection: { gap: spacing.xs },
  contentChildren: { gap: spacing.xs },
  contentChild: { flexDirection: 'row', gap: spacing.xs },
  contentChildBody: { flex: 1, gap: 2 },
  contentIndex: { color: colors.subtleInk, minWidth: 20 },
  contentObjectRow: { gap: 2 },
  contentKey: { color: colors.subtleInk },
  contentValue: { fontSize: 14, lineHeight: 20 },
  contentMuted: { color: colors.mutedInk, fontSize: 14, lineHeight: 20 },
});
