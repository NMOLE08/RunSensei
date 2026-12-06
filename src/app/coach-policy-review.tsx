import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { AppText, Button, Card, Disclosure, PageHeader, Screen, SectionHeader } from '@/design/components';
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

type StepView = {
  kind: string;
  instruction: string;
  purpose: string;
  effort: string | null;
  target: string;
  repeats: number | null;
  paceRange: string | null;
};

type WorkoutView = {
  role: string;
  phase: string;
  requirement: string;
  date: string;
  target: string;
  purpose: string;
  protected: boolean;
  steps: StepView[];
};

type WeekView = {
  week: number;
  recoveryWeek: boolean;
  taper: boolean;
  notes: string[];
  workouts: WorkoutView[];
};

type ExampleView = {
  id: string;
  variant: string;
  durationWeeks: number | null;
  status: string;
  reasonCodes: string[];
  title: string;
  band: string;
  objective: string;
  frequency: number | null;
  weeksCount: number;
  validation: string;
  finalEvent: string | null;
  fixtureNote: string;
  /** Kept raw so full workout/step parsing happens only for the selected variant. */
  rawWeeks: readonly unknown[];
};

type ThresholdView = {
  weekly: string;
  longest: string;
  comfortable: string;
  finishDays: string;
  performanceDays: string;
  note: string;
  reasonCodes: string[];
};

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

function humanize(value: string): string {
  return value.replace(/[_-]+/g, ' ').trim().replace(/^./, (character) => character.toUpperCase());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function formatSeconds(value: unknown): string {
  const seconds = asNumber(value);
  if (seconds === null) return 'Not provided';
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} sec`;
}

function formatTarget(value: unknown): string {
  const target = asRecord(value);
  const kind = asText(target.kind);
  const raw = target.value;
  if (kind === 'duration_seconds') return formatSeconds(raw);
  if (kind === 'distance_meters') {
    const meters = asNumber(raw);
    if (meters === null) return asText(raw) || 'Not provided';
    return meters % 1000 === 0 ? `${meters / 1000} km` : `${meters.toLocaleString('en-US')} m`;
  }
  if (kind === 'pace_seconds_per_km') return `${formatSeconds(raw)}/km`;
  if (kind) return `${humanize(kind)}: ${asText(raw) || 'Not provided'}`;
  return asText(raw) || 'Not provided';
}

function formatPaceRange(value: unknown): string | null {
  if (!isRecord(value)) return null;
  const min = value.min ?? value.low;
  const max = value.max ?? value.high;
  if (asNumber(min) !== null && asNumber(max) !== null) return `${formatSeconds(min)}–${formatSeconds(max)}/km`;
  return asText(value.label ?? value.display) || null;
}

function formatObjective(value: unknown): string {
  const objective = asText(value);
  if (objective === 'finish') return 'Finish';
  if (objective === 'improve_performance') return 'Improve performance';
  return objective ? humanize(objective) : 'Not stated';
}

function formatVariant(value: string): string {
  const match = /^(finish|improve)_(\d+)_day$/.exec(value);
  if (match) return `${match[1] === 'finish' ? 'Finish' : 'Improve performance'} · ${match[2]} day${match[2] === '1' ? '' : 's'}`;
  return value ? humanize(value) : 'Unnamed variant';
}

function formatExampleTitle(example: ExampleView): string {
  const initial = /^initial-comfort-(\d+)-longest-(\d+)$/.exec(example.id);
  return initial ? `Initial plan · ${initial[1]} min comfortable / ${initial[2]} min longest` : formatVariant(example.variant);
}

function readSteps(value: unknown): StepView[] {
  return asList(value).map((item) => {
    const step = asRecord(item);
    const repeats = asNumber(step.repeats);
    return {
      kind: asText(step.kind),
      instruction: asText(step.instruction),
      purpose: asText(step.purpose),
      effort: asText(step.effort) || null,
      target: formatTarget(step.target),
      repeats: repeats !== null && repeats > 1 ? repeats : null,
      paceRange: formatPaceRange(step.paceRange),
    };
  });
}

function readWorkouts(value: unknown): WorkoutView[] {
  return asList(value).map((item) => {
    const workout = asRecord(item);
    const steps = readSteps(workout.steps);
    return {
      role: asText(workout.role) || asText(workout.slot),
      phase: asText(workout.phase),
      requirement: asText(workout.requirement) || 'required',
      date: asText(workout.date),
      target: formatTarget(workout.target),
      purpose: asText(workout.purpose) || steps.find((step) => step.purpose)?.purpose || '',
      protected: workout.protected === true,
      steps,
    };
  });
}

function readWeeks(value: unknown): WeekView[] {
  return asList(value).map((item, index) => {
    const week = asRecord(item);
    const notes: string[] = [];
    const weeklyMinutes = asNumber(week.weeklyMinutes);
    const targetWeeklyMinutes = asNumber(week.targetWeeklyMinutes);
    const longRunMinutes = asNumber(week.longRunMinutes);
    const targetLongRunMinutes = asNumber(week.targetLongRunMinutes);
    if (week.recoveryWeek === true) notes.push('Recovery week');
    if (week.taper === true) notes.push('Taper');
    if (weeklyMinutes !== null) notes.push(`${weeklyMinutes} min planned`);
    if (targetWeeklyMinutes !== null) notes.push(`${targetWeeklyMinutes} min target`);
    if (longRunMinutes !== null) notes.push(`Long ${formatSeconds(longRunMinutes * 60)}`);
    if (targetLongRunMinutes !== null) notes.push(`Long target ${formatSeconds(targetLongRunMinutes * 60)}`);
    for (const warning of asList(week.warnings)) {
      const text = asText(warning);
      if (text) notes.push(humanize(text));
    }
    return {
      week: asNumber(week.week) ?? index + 1,
      recoveryWeek: week.recoveryWeek === true,
      taper: week.taper === true,
      notes,
      workouts: readWorkouts(week.workouts),
    };
  });
}

/** Reads only variant metadata; full week/workout/step parsing is deferred to the selected variant. */
function readExamples(content: Record<string, unknown>): ExampleView[] {
  const calendar = asRecord(content.calendarExamples);
  return asList(calendar.examples).map((item, index) => {
    const example = asRecord(item);
    const fixture = asRecord(example.fixture);
    const summary = asRecord(fixture.summary);
    const plan = asRecord(example.plan);
    const validation = asRecord(plan.validation);
    const finalEvent = asRecord(plan.finalEvent);
    const validationIssues = asList(validation.issues).map((issue) => {
      if (isRecord(issue)) return asText(issue.code ?? issue.message ?? issue.reasonCode);
      return asText(issue);
    }).filter(Boolean);
    const reasonCodes = asList(example.reasonCodes).map(asText).filter(Boolean);
    const rawWeeks = asList(example.allWeeks);
    const objective = asText(summary.trainingObjective) || asText(summary.goalFocus);
    const durationWeeks = asNumber(example.durationWeeks) ?? asNumber(plan.weeksCount);
    const valid = validation.valid;
    const finalDate = asText(finalEvent.date);
    const finalDistance = asNumber(finalEvent.distanceMeters);
    return {
      id: asText(example.id) || `example-${index + 1}`,
      variant: asText(example.variant),
      durationWeeks,
      status: asText(example.status) || 'generated',
      reasonCodes,
      title: asText(plan.title),
      band: asText(plan.band),
      objective: formatObjective(objective),
      frequency: asNumber(plan.sessionsPerWeek) ?? asNumber(summary.preferredTrainingFrequency),
      weeksCount: asNumber(plan.weeksCount) ?? rawWeeks.length,
      validation: typeof valid === 'boolean'
        ? valid ? 'Valid' : `Issues: ${validationIssues.join(', ') || 'see packet'}`
        : 'Not provided',
      finalEvent: finalDate
        ? finalDistance !== null
          ? `${finalDate} · ${formatTarget({ kind: 'distance_meters', value: finalDistance })}`
          : `${finalDate} · ${asText(finalEvent.role) || 'goal event'}`
        : null,
      fixtureNote: asText(fixture.fixtureNote),
      rawWeeks,
    };
  });
}

function readThresholds(content: Record<string, unknown>): ThresholdView | null {
  const raw = content.entryThresholds;
  if (!isRecord(raw)) return null;
  const days = asRecord(raw.minimumTrainingDays);
  return {
    weekly: asText(raw.weeklyRunningMinutes) || 'Not provided',
    longest: asText(raw.longestSessionMinutes) || 'Not provided',
    comfortable: asText(raw.comfortableRunMinutes) || 'Not provided',
    finishDays: asText(days.finish) || 'Not provided',
    performanceDays: asText(days.improve_performance) || 'Not provided',
    note: asText(raw.note),
    reasonCodes: asList(raw.reasonCodes).map(asText).filter(Boolean),
  };
}

function readLimitations(content: Record<string, unknown>): string[] {
  return asList(content.limitations).map(asText).filter(Boolean);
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

function VariantRow({ example, selected, onSelect }: { example: ExampleView; selected: boolean; onSelect: () => void }) {
  const generated = example.status === 'generated';
  return (
    <Pressable
      accessibilityLabel={`Variant ${formatVariant(example.variant)}, ${example.durationWeeks ?? 'unknown'} weeks`}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onSelect}
      style={({ pressed }) => [styles.variantRow, selected && styles.variantRowSelected, pressed && styles.pressed]}
    >
      <View style={styles.cardHeading}>
        <AppText variant="label" style={selected && styles.selectedText}>{formatExampleTitle(example)}</AppText>
        <StatusBadge label={generated ? 'GENERATED' : 'NOT GENERATED'} tone={generated ? selected ? 'approved' : 'view' : 'pending'} />
      </View>
      <View style={styles.variantMeta}>
        <AppText variant="meta">{example.durationWeeks !== null ? `${example.durationWeeks} weeks` : 'Duration not stated'}</AppText>
        <AppText variant="meta">{example.objective}</AppText>
        <AppText variant="meta">{example.frequency !== null ? `${example.frequency} sessions/week` : 'Frequency not stated'}</AppText>
      </View>
      <AppText variant="meta">ID: {example.id}</AppText>
      {example.reasonCodes.length > 0 && <AppText style={styles.description}>Blocked: {example.reasonCodes.join(', ')}</AppText>}
    </Pressable>
  );
}

function WorkoutDetail({ workout }: { workout: WorkoutView }) {
  return (
    <View style={styles.workout}>
      <View style={styles.cardHeading}>
        <AppText variant="label">
          {humanize(workout.role || 'session')}{workout.phase ? ` · ${humanize(workout.phase)}` : ''}
        </AppText>
        <StatusBadge label={workout.requirement.toUpperCase()} tone="view" />
      </View>
      <DetailRow label="DATE" value={workout.date || 'Not provided'} />
      <DetailRow label="TARGET" value={workout.target} />
      {workout.purpose ? <DetailRow label="PURPOSE" value={workout.purpose} /> : null}
      {workout.protected ? <AppText variant="meta">PROTECTED SESSION</AppText> : null}
      <View style={styles.rule} />
      <AppText variant="meta">STEPS</AppText>
      {workout.steps.length === 0 ? (
        <AppText style={styles.contentMuted}>No steps listed for this session.</AppText>
      ) : (
        workout.steps.map((step, index) => (
          <View key={index} style={styles.step}>
            <AppText variant="meta">
              {step.kind ? humanize(step.kind) : `Step ${index + 1}`}{step.repeats ? ` · ×${step.repeats}` : ''}
            </AppText>
            {step.instruction ? <AppText>{step.instruction}</AppText> : null}
            <AppText variant="meta">Effort: {step.effort || 'Not specified'}</AppText>
            <AppText variant="meta">Target: {step.target}</AppText>
            {step.purpose ? <AppText variant="meta">Purpose: {step.purpose}</AppText> : null}
            {step.paceRange ? <AppText variant="meta">Pace: {step.paceRange}</AppText> : null}
          </View>
        ))
      )}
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
  const [expanded, setExpanded] = useState(false);
  const [selection, setSelection] = useState<{ packetId: string; exampleId: string | null; week: number | null } | null>(null);

  const examples = useMemo(() => packet ? readExamples(packet.content) : [], [packet]);
  // Selection is scoped to one packet id, so a newer packet can never inherit a stale variant or week.
  const activeSelection = packet && selection?.packetId === packet.id ? selection : null;
  const selectedExample = examples.find((example) => example.id === activeSelection?.exampleId) ?? examples[0] ?? null;
  const selectedRawWeeks = selectedExample?.rawWeeks;
  const weeks = useMemo(() => selectedRawWeeks ? readWeeks(selectedRawWeeks) : [], [selectedRawWeeks]);
  const currentWeek = weeks.find((week) => week.week === activeSelection?.week) ?? weeks[0] ?? null;
  const weekIndex = currentWeek ? weeks.indexOf(currentWeek) : -1;
  const thresholds = packet ? readThresholds(packet.content) : null;
  const limitations = packet ? readLimitations(packet.content) : [];
  const openingLongRunRule = packet ? asText(packet.content.initialLongRun) : '';

  const approved = Boolean(review.currentUserApproval) || review.approvals.length > 0;
  const badge = !packet ? 'PENDING' : review.currentUserApproval ? 'APPROVED BY YOU' : approved ? 'APPROVED' : 'PENDING APPROVAL';
  const badgeTone = approved ? 'approved' : !packet ? 'pending' : 'pending';

  return (
    <Card tone={!packet ? 'soft' : approved ? 'moss' : 'butter'}>
      <Pressable
        accessibilityHint={packet ? (expanded ? 'Collapses the packet review.' : 'Expands the packet review, plan variants, and weekly workouts.') : undefined}
        accessibilityLabel={`${review.label}, ${badge}${packet ? `, version ${packet.version}` : ''}`}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        disabled={!packet}
        onPress={() => setExpanded((current) => !current)}
        style={({ pressed }) => [styles.expandHeader, packet && pressed && styles.pressed]}
      >
        <View style={styles.cardHeading}>
          <AppText variant="title">{review.label}</AppText>
          <View style={styles.headerTrailing}>
            <StatusBadge label={badge} tone={badgeTone} />
            {packet ? <AppText variant="label" style={styles.expandMark}>{expanded ? '−' : '+'}</AppText> : null}
          </View>
        </View>
        {packet ? (
          <>
            <AppText variant="meta">
              Version {packet.version} · {examples.length} plan variant{examples.length === 1 ? '' : 's'} · {shortId(packet.id)}
            </AppText>
            <AppText variant="meta">{expanded ? 'Tap to collapse' : 'Tap to review plan variants and week-by-week workouts'}</AppText>
          </>
        ) : null}
      </Pressable>

      {!packet ? (
        <AppText style={styles.description}>
          No server-authored {review.label} policy packet exists yet. This distance remains pending; there is nothing to approve.
        </AppText>
      ) : expanded ? (
        <>
          <AppText style={styles.description}>{approvalSummary(review)}</AppText>
          <View style={styles.rule} />
          <Disclosure
            title="Packet identity and release scope"
            summary="Exact version, digest, and release authorization · tap to reveal"
            initiallyOpen={false}
          >
            <DetailRow label="PACKET ID" value={packet.id} />
            <DetailRow label="GOAL DISTANCE" value={`${packet.goalDistanceM} m`} />
            <DetailRow label="EXACT VERSION" value={packet.version} />
            <DetailRow label="SHA-256 DIGEST" value={packet.sha256Digest} />
            <DetailRow label="SERVER CREATED" value={packet.createdAt} />
            <DetailRow label="RELEASE AUTHORIZATION" value="Not granted by coach approval. This screen cannot release or publish runner plans." />
          </Disclosure>
          <View style={styles.rule} />

          {openingLongRunRule ? (
            <Card tone="soft">
              <AppText variant="title">Opening long run</AppText>
              <AppText style={styles.description}>{openingLongRunRule}</AppText>
              <AppText variant="meta">Review the 30/60 and 60/200 minute examples below for this distance.</AppText>
            </Card>
          ) : null}

          <AppText variant="title">Plan variants</AppText>
          <AppText style={styles.description}>
            Select one variant, then inspect its weeks. Every generated week stays reachable; only the selected week is displayed at a time.
          </AppText>
          {examples.length === 0 ? (
            <AppText style={styles.contentMuted}>This packet has no generated calendar examples.</AppText>
          ) : (
            <View style={styles.variants}>
              {examples.map((example) => (
                <VariantRow
                  key={example.id}
                  example={example}
                  selected={selectedExample?.id === example.id}
                  onSelect={() => { if (packet) setSelection({ packetId: packet.id, exampleId: example.id, week: null }); }}
                />
              ))}
            </View>
          )}

          {selectedExample ? (
            <>
              <View style={styles.rule} />
              <AppText variant="title">Selected variant</AppText>
              <DetailRow label="PLAN" value={selectedExample.title || selectedExample.id} />
              <DetailRow label="VARIANT" value={formatVariant(selectedExample.variant)} />
              {selectedExample.band ? <DetailRow label="BAND" value={selectedExample.band} /> : null}
              <DetailRow label="DURATION" value={selectedExample.durationWeeks !== null ? `${selectedExample.durationWeeks} weeks` : 'Not provided'} />
              <DetailRow label="OBJECTIVE" value={selectedExample.objective} />
              <DetailRow label="FREQUENCY" value={selectedExample.frequency !== null ? `${selectedExample.frequency} sessions/week` : 'Not provided'} />
              <DetailRow label="WEEKS IN PLAN" value={String(selectedExample.weeksCount)} />
              {selectedExample.finalEvent ? <DetailRow label="FINAL EVENT" value={selectedExample.finalEvent} /> : null}
              <DetailRow label="VALIDATION" value={selectedExample.validation} />
              {selectedExample.fixtureNote ? <AppText style={styles.description}>{selectedExample.fixtureNote}</AppText> : null}

              <View style={styles.rule} />
              <AppText variant="title">Weekly workouts</AppText>
              {weeks.length === 0 ? (
                <AppText style={styles.contentMuted}>
                  No generated weeks are available for this variant.{selectedExample.reasonCodes.length > 0 ? ` Reason codes: ${selectedExample.reasonCodes.join(', ')}.` : ''}
                </AppText>
              ) : (
                <>
                  <View style={styles.weekNav}>
                    <Button
                      label="Previous"
                      tone="quiet"
                      disabled={weekIndex <= 0}
                      onPress={() => packet && setSelection({ packetId: packet.id, exampleId: selectedExample.id, week: weeks[weekIndex - 1]?.week ?? null })}
                    />
                    <AppText variant="label">Week {currentWeek?.week} of {weeks.length}</AppText>
                    <Button
                      label="Next"
                      tone="quiet"
                      disabled={weekIndex < 0 || weekIndex >= weeks.length - 1}
                      onPress={() => packet && setSelection({ packetId: packet.id, exampleId: selectedExample.id, week: weeks[weekIndex + 1]?.week ?? null })}
                    />
                  </View>
                  <View style={styles.weekGrid}>
                    {weeks.map((week) => {
                      const selected = currentWeek?.week === week.week;
                      return (
                        <Pressable
                          key={week.week}
                          accessibilityLabel={`Week ${week.week}${week.recoveryWeek ? ', recovery' : ''}${week.taper ? ', taper' : ''}${selected ? ', selected' : ''}`}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => packet && setSelection({ packetId: packet.id, exampleId: selectedExample.id, week: week.week })}
                          style={({ pressed }) => [
                            styles.weekChip,
                            week.recoveryWeek && styles.weekChipRecovery,
                            week.taper && styles.weekChipTaper,
                            selected && styles.weekChipSelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <AppText variant="meta" style={selected && styles.weekChipSelectedText}>{week.week}</AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                  <AppText variant="meta">Tap a week to inspect it. Only the selected week is rendered.</AppText>
                  {currentWeek ? (
                    <>
                      <View style={styles.weekSummary}>
                        <AppText variant="label">Week {currentWeek.week} of {weeks.length}</AppText>
                        {currentWeek.recoveryWeek ? <StatusBadge label="RECOVERY" tone="view" /> : null}
                        {currentWeek.taper ? <StatusBadge label="TAPER" tone="view" /> : null}
                      </View>
                      {currentWeek.notes.length > 0 ? <AppText variant="meta">{currentWeek.notes.join(' · ')}</AppText> : null}
                      {currentWeek.workouts.length === 0 ? (
                        <AppText style={styles.contentMuted}>No workouts listed for this week.</AppText>
                      ) : (
                        currentWeek.workouts.map((workout, index) => (
                          <WorkoutDetail key={`${currentWeek.week}-${index}`} workout={workout} />
                        ))
                      )}
                    </>
                  ) : null}
                </>
              )}
            </>
          ) : null}

          <View style={styles.rule} />
          {thresholds ? <Disclosure
            title="Entry thresholds"
            summary="Current-app gating checks; unchanged by this packet."
            initiallyOpen={false}
          >
            {thresholds ? (
              <>
                <DetailRow label="WEEKLY RUNNING MINUTES" value={thresholds.weekly} />
                <DetailRow label="LONGEST SESSION MINUTES" value={thresholds.longest} />
                <DetailRow label="COMFORTABLE RUN MINUTES" value={thresholds.comfortable} />
                <DetailRow label="MINIMUM DAYS · FINISH" value={thresholds.finishDays} />
                <DetailRow label="MINIMUM DAYS · PERFORMANCE" value={thresholds.performanceDays} />
                {thresholds.reasonCodes.length > 0 ? (
                  <DetailRow label="BLOCKER CODES" value={thresholds.reasonCodes.join(', ')} />
                ) : null}
                {thresholds.note ? <AppText style={styles.description}>{thresholds.note}</AppText> : null}
              </>
            ) : (
              <AppText style={styles.contentMuted}>This packet does not state entry thresholds.</AppText>
            )}
          </Disclosure> : null}
          <Disclosure
            title="Scope and limitations"
            summary={`${limitations.length} review notes · synthetic examples · non-release`}
            initiallyOpen={false}
          >
            {limitations.length === 0 ? (
              <AppText style={styles.contentMuted}>This packet does not state additional limitations.</AppText>
            ) : (
              limitations.map((limitation, index) => (
                <View key={index} style={styles.limitationRow}>
                  <AppText variant="meta" style={styles.limitationIndex}>{index + 1}.</AppText>
                  <AppText style={styles.limitationText}>{limitation}</AppText>
                </View>
              ))
            )}
          </Disclosure>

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
      ) : null}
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
              <DetailRow label="RELEASE GATE" value="A separate owner release record is required. Coach approval alone never activates a plan." />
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
  expandHeader: { gap: spacing.xxs },
  headerTrailing: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  expandMark: { color: colors.mutedInk, minWidth: 20, textAlign: 'center' },
  badge: { backgroundColor: colors.warningWash, borderRadius: 999, paddingHorizontal: spacing.xs, paddingVertical: spacing.xxs },
  badgeApproved: { backgroundColor: colors.successWash },
  badgeView: { backgroundColor: colors.surfaceMuted },
  badgeText: { color: colors.warning },
  badgeTextApproved: { color: colors.success },
  rule: { backgroundColor: colors.divider, height: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
  detailRow: { gap: 2, paddingVertical: spacing.xxs },
  detailLabel: { color: colors.subtleInk },
  detailValue: { fontSize: 14, lineHeight: 20 },
  variants: { gap: spacing.sm },
  variantRow: { backgroundColor: colors.canvasRaised, borderColor: colors.dividerStrong, borderRadius: 14, borderWidth: 1, gap: spacing.xxs, padding: spacing.sm },
  variantRowSelected: { backgroundColor: colors.butterWash, borderColor: colors.butter },
  variantMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between' },
  selectedText: { color: colors.moss },
  weekNav: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs, justifyContent: 'space-between' },
  weekGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  weekChip: { alignItems: 'center', backgroundColor: colors.surfaceMuted, borderRadius: 10, justifyContent: 'center', minHeight: 40, minWidth: 40, paddingHorizontal: spacing.xs },
  weekChipRecovery: { borderColor: colors.dividerStrong, borderWidth: 1 },
  weekChipTaper: { borderColor: colors.success, borderWidth: 1 },
  weekChipSelected: { backgroundColor: colors.butter },
  weekChipSelectedText: { color: colors.onInk },
  weekSummary: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between' },
  workout: { backgroundColor: colors.surfaceMuted, borderRadius: 14, gap: 3, padding: spacing.sm },
  step: { borderLeftColor: colors.dividerStrong, borderLeftWidth: 2, gap: 2, paddingLeft: spacing.sm, paddingVertical: spacing.xxs },
  limitationRow: { flexDirection: 'row', gap: spacing.xs },
  limitationIndex: { color: colors.subtleInk, minWidth: 20 },
  limitationText: { flex: 1, fontSize: 14, lineHeight: 20 },
  contentMuted: { color: colors.mutedInk, fontSize: 14, lineHeight: 20 },
  pressed: { opacity: 0.74 },
});
