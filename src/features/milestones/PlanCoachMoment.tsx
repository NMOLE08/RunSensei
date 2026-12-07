import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import type { useActivePlan } from '@/features/execution/useActivePlan';
import { authoredRecoveryDay, completedWeekMilestone } from '@/domain/coachMilestones';
import { CoachMilestone } from './CoachMilestone';

type ActivePlanData = NonNullable<ReturnType<typeof useActivePlan>['data']>;
export function PlanCoachMoment({ data, selectedDate, week, active = true }: { data: ActivePlanData; selectedDate: string; week: number; active?: boolean }) {
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const milestone = completedWeekMilestone(data.snapshot, data.resolutions, week);
  const recovery = authoredRecoveryDay(data.snapshot, selectedDate);
  if (milestone && !recovery) return <View style={styles.card}><View style={styles.copy}><AppText style={styles.title}>Week {week} complete</AppText></View><CoachMilestone milestoneId={milestone} height={112} /></View>;
  if (!coach || !recovery) return null;
  return <View style={styles.card}><View style={styles.copy}><AppText style={styles.title}>No workout scheduled</AppText><AppText>A day to recharge.</AppText></View><View pointerEvents="none" style={styles.recovery}><CoachRiveAnimation coach={coach} kind="recovery" active={focused && active} /></View></View>;
}
const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 22, paddingLeft: spacing.md, gap: spacing.sm },
  title: { fontSize: 19, lineHeight: 25, fontWeight: '700', color: colors.ink },
  copy: { flex: 1, gap: spacing.xs, paddingVertical: spacing.md },
  recovery: { width: 104, height: 136, alignSelf: 'flex-end' },
});
