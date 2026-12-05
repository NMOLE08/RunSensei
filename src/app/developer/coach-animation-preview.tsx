import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card, Screen } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import { CoachRiveAnimation, type CoachAnimationKind } from '@/features/coaches/CoachRiveAnimation';
import type { CoachId } from '@/domain/coachSelection';

const animations: readonly { coach: CoachId; kind: CoachAnimationKind; label: string; fileName: string }[] = [
  { coach: 'moss', kind: 'opening', label: 'Moss opening', fileName: 'Moss - App Opening.riv' },
  { coach: 'moss', kind: 'waiting', label: 'Moss waiting', fileName: 'Moss - Waiting 45 Right.riv' },
  { coach: 'jett', kind: 'opening', label: 'Jett opening', fileName: 'Jett-App-Opening-Lip-Corners.riv' },
  { coach: 'jett', kind: 'waiting', label: 'Jett waiting', fileName: 'Jett - Waiting Loop - 10s.riv' },
];

export default function CoachAnimationPreview() {
  const [replays, setReplays] = useState<Record<string, number>>({});
  return <Screen>
    <AppText variant="title">Coach animations</AppText>
    <AppText style={styles.description}>These previews load the Rive files in artifacts/moss/animation and artifacts/jet/animation. Tap reload to play a file again.</AppText>
    {animations.map((item) => {
      const id = `${item.coach}-${item.kind}`;
      return <View key={id} style={styles.animationSection}>
        <AppText variant="section">{item.label}</AppText>
        <AppText variant="meta">{item.fileName}</AppText>
        <Card style={styles.stage}><CoachRiveAnimation key={`${id}-${replays[id] ?? 0}`} coach={item.coach} kind={item.kind} previewMode /></Card>
        <Button label={`Reload ${item.label}`} tone="secondary" onPress={() => setReplays(current => ({ ...current, [id]: (current[id] ?? 0) + 1 }))} />
      </View>;
    })}
  </Screen>;
}

const styles = StyleSheet.create({
  description: { color: colors.mutedInk },
  animationSection: { gap: spacing.xs },
  stage: { height: 300, padding: 0 },
});
