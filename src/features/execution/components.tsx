import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Link, type Href } from 'expo-router';
import { AppText, Button, Card } from '@/design/components';
import { displayWorkoutFeedback } from '@/domain/training/feedback';
import type { ActivityLog, UnitSystem } from '@/domain/training/entities';
import { metersToDisplay } from '@/domain/units';
import type { DisplaySession, ExecutionState } from './viewModel';
import { colors, journey, radius, spacing } from '@/design/tokens';
import { journeyWorkoutSummary, presentAuthoredWorkout } from './workoutPresentation';

export function ExecutionStateLabel({ state, appearance = 'default' }: { state: ExecutionState; appearance?: 'default' | 'journey' }) { const labels: Record<ExecutionState, string> = { scheduled: 'SCHEDULED', completed: 'COMPLETED', partial: 'PARTIAL', skipped: 'SKIPPED', past_unresolved: 'CHECK-IN NEEDED', future: 'UPCOMING', unavailable: 'UNAVAILABLE' }; return <AppText accessibilityLabel={`Session status ${labels[state]}`} variant="meta" style={[styles.label, appearance === 'default' && (state === 'completed' || state === 'partial') && styles.completed, appearance === 'default' && state === 'past_unresolved' && styles.review, appearance === 'journey' && styles.journeyLabel, appearance === 'journey' && journeyStateStyle(state)]}>{labels[state]}</AppText>; }
export function SessionCard({ session, units, showMenu = false, appearance = 'default', selected = false }: { session: DisplaySession; units: UnitSystem; showMenu?: boolean; appearance?: 'default' | 'journey'; selected?: boolean }) {
  const workout = presentAuthoredWorkout(session.prescription, session.assignment.role, units);
  const journeyAppearance = appearance === 'journey';
  const summary = journeyAppearance ? journeyWorkoutSummary(workout) : workout.summary;
  const destination = { pathname: '/workout/[sessionId]', params: { sessionId: session.assignment.id } } as unknown as Href;
  const logDestination = { pathname: '/log/[sessionId]', params: { sessionId: session.assignment.id } } as unknown as Href;
  const logLabel = session.state === 'past_unresolved' ? 'Did this session happen?' : 'Log result';
  return <Card style={journeyAppearance ? { ...styles.sessionCard, ...styles.journeyCard, ...(selected ? styles.journeySelected : {}) } : { ...styles.sessionCard, ...accentStyle(workout.accent) }}>
    {!journeyAppearance && <View style={[styles.sessionAccent, accentStyle(workout.accent)]} />}
    <Link href={destination} asChild>
      <Pressable accessibilityRole="button" accessibilityHint="Opens the complete authored workout." accessibilityLabel={[workout.title, workout.target ?? 'Target not specified', summary].filter(Boolean).join('. ')} style={({ pressed }) => [styles.workoutPressable, pressed && styles.pressed]}>
        <View style={styles.top}><ExecutionStateLabel state={session.state} appearance={journeyAppearance ? 'journey' : 'default'} /><AppText variant="meta" style={journeyAppearance ? styles.journeyDate : undefined}>{session.assignment.plannedDate}</AppText></View>
        <View style={styles.sessionHeading}><View style={styles.sessionCopy}><AppText variant="meta" style={journeyAppearance ? styles.journeyCategory : undefined}>{workout.category.toUpperCase()}</AppText><AppText variant="section" style={journeyAppearance ? styles.journeyTitle : undefined}>{workout.title}</AppText>{summary && <AppText style={[styles.summary, journeyAppearance && styles.journeySummary]}>{summary}</AppText>}</View><View style={styles.targetWrap}>{workout.target && <AppText accessibilityLabel={`Prescribed target ${workout.target}`} variant="title" style={journeyAppearance ? [styles.target, styles.journeyTarget] : styles.target}>{workout.target}</AppText>}<AppText variant="label" style={journeyAppearance ? [styles.chevron, styles.journeyChevron] : styles.chevron}>›</AppText></View></View>
      </Pressable>
    </Link>
    <View style={journeyAppearance ? styles.journeyCueBox : styles.cueBox}><AppText variant="meta" style={journeyAppearance ? styles.journeyCueLabel : undefined}>EFFORT</AppText><AppText style={journeyAppearance ? styles.journeyCue : styles.cue}>{session.prescription.effortCue}</AppText></View>
    {journeyAppearance
      ? <Link href={logDestination} asChild><Pressable accessibilityRole="button" accessibilityLabel={logLabel} accessibilityHint="Records facts about this session; it does not rewrite the prescription." style={({ pressed }) => [styles.journeyLog, pressed && styles.pressed]}><AppText variant="label" style={styles.journeyLogLabel}>{logLabel}</AppText></Pressable></Link>
      : showMenu && <Link href={logDestination} asChild><Button label={logLabel} accessibilityHint="Records facts about this session; it does not rewrite the prescription." tone="quiet" /></Link>}
  </Card>;
}
export function StateCard({ title, children, actionLabel, onAction }: { title: string; children: ReactNode; actionLabel?: string; onAction?: () => void }) { return <Card tone="soft"><View style={styles.stateMark} /><AppText variant="section">{title}</AppText><AppText style={styles.stateCopy}>{children}</AppText>{actionLabel && <Button label={actionLabel} onPress={onAction} tone="secondary" />}</Card>; }
export function ActivityReceipt({ log, units }: { log: ActivityLog; units: UnitSystem }) { const duration = log.durationSeconds === null ? null : formatDuration(log.durationSeconds); const distance = log.distanceMeters === null ? null : `${metersToDisplay(log.distanceMeters, units).toFixed(units === 'metric' ? 1 : 2)} ${units === 'metric' ? 'km' : 'mi'}`; const reasons = JSON.parse(log.reasonsJson) as string[]; const concerns = JSON.parse(log.concernFlagsJson) as string[]; const source = log.source === 'gps' ? 'GPS recording' : log.source === 'timer_only' ? 'Timer only' : log.source === 'manual' ? 'Entered manually' : 'Imported activity'; return <Card><View style={styles.top}><AppText variant="meta">ACTIVITY RECEIPT</AppText><AppText variant="meta">{log.actualDate}</AppText></View><ReceiptFact label="DURATION" value={duration} /><ReceiptFact label="DISTANCE" value={distance} /><ReceiptFact label="INTENDED EFFORT" value={log.intendedEffort} /><ReceiptFact label="REPORTED EFFORT" value={displayWorkoutFeedback(log.reportedEffort)} /><ReceiptFact label="SOURCE" value={source} />{reasons.length > 0 && <ReceiptFact label="NOTE" value={reasons.join('; ')} />}{concerns.length > 0 && <ReceiptFact label="SAFETY CHECK-IN" value="A concern was reported" />}{log.previousVersionId && <AppText variant="meta">CORRECTED FROM A PREVIOUS RECORD</AppText>}</Card>; }
function formatDuration(seconds: number) { const value = Math.max(0, Math.floor(seconds)); const minutes = Math.floor(value / 60); const remainder = value % 60; return minutes > 0 ? `${minutes} min${remainder ? ` ${remainder} sec` : ''}` : `${remainder} sec`; }
function ReceiptFact({ label, value }: { label: string; value: string | null }) { return value === null ? null : <View style={styles.fact}><AppText variant="meta">{label}</AppText><AppText>{value}</AppText></View>; }
function accentStyle(accent: ReturnType<typeof presentAuthoredWorkout>['accent']): ViewStyle { return ({ moss: { backgroundColor: colors.moss }, coral: { backgroundColor: colors.coral }, butter: { backgroundColor: colors.butter }, lavender: { backgroundColor: colors.coral }, event: { backgroundColor: colors.butter } })[accent]; }
function journeyStateStyle(state: ExecutionState) { if (state === 'completed') return styles.journeyCompleted; if (state === 'partial') return styles.journeyPartial; if (state === 'skipped') return styles.journeySkipped; if (state === 'past_unresolved') return styles.journeyReview; if (state === 'future') return styles.journeyUpcoming; if (state === 'scheduled') return styles.journeyScheduled; return styles.journeyUnavailable; }
const styles = StyleSheet.create({ top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }, label: { alignSelf: 'flex-start', backgroundColor: colors.mossWash, borderRadius: radius.pill, color: colors.mossDark, overflow: 'hidden', paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs }, completed: { backgroundColor: colors.moss, color: colors.onInk }, review: { backgroundColor: colors.errorWash, color: colors.error }, sessionCard: { paddingTop: spacing.lg, position: 'relative' }, sessionAccent: { height: 5, left: 0, position: 'absolute', right: 0, top: 0 }, workoutPressable: { gap: spacing.sm }, sessionHeading: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between' }, sessionCopy: { flex: 1, gap: 3 }, summary: { color: colors.mutedInk, fontSize: 14, lineHeight: 20 }, targetWrap: { alignItems: 'flex-end', gap: 2 }, target: { fontSize: 22, lineHeight: 28, textAlign: 'right' }, chevron: { color: colors.mutedInk, fontSize: 26, lineHeight: 26 }, cueBox: { backgroundColor: colors.canvasRaised, borderRadius: radius.medium, gap: spacing.xxs, padding: spacing.sm }, cue: { color: colors.mutedInk },
  journeyLabel: { fontWeight: '700' },
  journeyScheduled: { backgroundColor: 'rgba(101, 115, 91, 0.16)', color: journey.moss },
  journeyCompleted: { backgroundColor: journey.moss, color: journey.surface },
  journeyPartial: { backgroundColor: 'rgba(249, 212, 66, 0.45)', color: journey.ink },
  journeySkipped: { backgroundColor: 'rgba(32, 37, 34, 0.09)', color: journey.mutedInk },
  journeyReview: { backgroundColor: 'rgba(241, 100, 71, 0.18)', color: '#8A3522' },
  journeyUpcoming: { backgroundColor: 'rgba(101, 115, 91, 0.10)', color: journey.moss },
  journeyUnavailable: { backgroundColor: 'rgba(32, 37, 34, 0.09)', color: journey.mutedInk },
  journeyCard: { backgroundColor: journey.surface, borderColor: 'transparent', padding: spacing.md, paddingTop: spacing.md },
  journeySelected: { borderColor: journey.coral, borderWidth: 2 },
  journeyDate: { color: journey.mutedInk },
  journeyCategory: { color: journey.moss },
  journeyTitle: { color: journey.ink },
  journeySummary: { color: journey.mutedInk },
  journeyTarget: { color: journey.ink },
  journeyChevron: { color: journey.mutedInk },
  journeyCueBox: { backgroundColor: 'rgba(32, 37, 34, 0.05)', borderColor: journey.divider, borderRadius: radius.medium, borderWidth: StyleSheet.hairlineWidth, gap: spacing.xxs, padding: spacing.sm },
  journeyCueLabel: { color: journey.mutedInk },
  journeyCue: { color: journey.ink },
  journeyLog: { alignItems: 'center', borderColor: journey.divider, borderRadius: radius.medium, borderWidth: 1, justifyContent: 'center', minHeight: 48, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  journeyLogLabel: { color: journey.ink, fontWeight: '700' },
  stateMark: { backgroundColor: colors.butter, borderRadius: radius.pill, height: 8, width: 40 }, stateCopy: { color: colors.mutedInk }, fact: { gap: spacing.xs }, pressed: { opacity: 0.72 } });
