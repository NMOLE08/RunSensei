import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { CoachId } from '@/domain/coachSelection';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';

// Reserve only the pixels above the illustrated grip. The fingers extend over the card.
const poses = {
  moss: { width: 600, height: 300, edge: 229, maxWidth: 204 },
  jett: { width: 600, height: 464, edge: 410, maxWidth: 182 },
};

export function GoalPeek({ coach, single = false }: { coach: CoachId | null; single?: boolean }) {
  const [guestCoach] = useState<CoachId>(() => Math.random() < 0.5 ? 'jett' : 'moss');
  const visibleCoach = coach ?? (single ? guestCoach : null);
  const coaches: CoachId[] = visibleCoach ? [visibleCoach] : ['jett', 'moss'];
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
      {coaches.map(id => {
        const { width, height, edge, maxWidth } = poses[id];
        return (
          <View key={id} style={{ width: visibleCoach ? '60%' : '44%', maxWidth, aspectRatio: width / edge }}>
            <View style={[styles.clip, { aspectRatio: width / height }]}>
              <CoachRiveAnimation coach={id} kind="goalPeek" />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', zIndex: 1 },
  clip: { position: 'absolute', top: 0, width: '100%' },
});
