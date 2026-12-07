import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/features/auth/AuthProvider';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { AppText } from '@/design/components';
import { colors } from '@/design/tokens';
import { claimCoachMilestone } from '@/application/coachMilestones';

export function CoachMilestone({ milestoneId, height = 160, label }: { milestoneId: string | null; height?: number; label?: string }) {
  const { user } = useAuth();
  if (!user || !milestoneId) return null;
  return <MilestonePlayback key={`${user.id}:${milestoneId}`} ownerId={user.id} milestoneId={milestoneId} height={height} label={label} />;
}

function MilestonePlayback({ ownerId, milestoneId, height, label }: { ownerId: string; milestoneId: string; height: number; label?: string }) {
  const coach = useSelectedCoach();
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [earned, setEarned] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => { const subscription = AppState.addEventListener('change', value => setForeground(value === 'active')); return () => subscription.remove(); }, []);
  const identity = `${ownerId}:${milestoneId}`;
  useEffect(() => {
    if (!coach || !focused || !foreground) return;
    let cancelled = false;
    void claimCoachMilestone(ownerId, milestoneId).then(claimed => { if (!cancelled && claimed) setEarned(identity); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [ownerId, coach, milestoneId, focused, foreground, identity]);
  if (!coach || !identity || earned !== identity) return null;
  return <View style={{ alignItems: 'center', alignSelf: 'center' }}>{label && <AppText style={{ color: colors.butter, fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>{label}</AppText>}<View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height, width: height, alignSelf: 'center' }}><CoachRiveAnimation coach={coach} kind="milestone" playOnce active={focused && foreground} /></View></View>;
}
