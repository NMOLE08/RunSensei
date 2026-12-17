import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/design/components';
import { colors, journey, spacing } from '@/design/tokens';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import type { useActivePlan } from '@/features/execution/useActivePlan';
import { completedWeekMilestone } from '@/domain/coachMilestones';
import { CoachMilestone } from './CoachMilestone';

type ActivePlanData = NonNullable<ReturnType<typeof useActivePlan>['data']>;
export function PlanCoachMoment({ data, recovery, week, active = true }: { data: ActivePlanData; recovery: boolean; week: number; active?: boolean }) {
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const milestone = completedWeekMilestone(data.snapshot, data.resolutions, week);
  if (milestone && !recovery) return <View style={styles.card}><View style={styles.copy}><AppText style={styles.title}>Week {week} complete</AppText></View><CoachMilestone milestoneId={milestone} height={112} /></View>;
  if (!coach || !recovery) return null;
  return (
    <View style={[styles.card, styles.recoveryCard]}>
      <View style={[styles.copy, styles.recoveryCopy]}>
        <AppText style={styles.title}>Rest day</AppText>
        <AppText style={styles.recoverySubtitle}>No workout scheduled.</AppText>
      </View>
      <View pointerEvents="none" style={styles.recoveryCrop}>
        <View style={styles.recoveryArtwork}>
          <CoachRiveAnimation coach={coach} kind="recovery" active={focused && active} />
        </View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 22, paddingLeft: spacing.md, gap: spacing.sm },
  title: { fontSize: 19, lineHeight: 25, fontWeight: '700', color: colors.ink },
  copy: { flex: 1, gap: spacing.xs, paddingVertical: spacing.md },
  recoveryCard: {
    marginTop: spacing.sm,
    marginLeft: -journey.horizontalInset,
    marginRight: -journey.horizontalInset,
    borderRadius: 0,
  },
  recoveryCopy: { paddingVertical: spacing.lg },
  recoverySubtitle: { color: colors.mutedInk },
  // Both square exports have transparent space after the pillow at 82% of the canvas.
  recoveryCrop: { width: 111, height: 136, alignSelf: 'flex-end', overflow: 'hidden' },
  recoveryArtwork: { width: 136, height: 136 },
});
