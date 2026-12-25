import { haptic } from '@/services/haptics';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card } from '../onboarding/JourneyKit';
import type { CoachId } from '@/domain/coachSelection';
import { coachDefinitions } from './mascotAssets';
import { TalkingMascot } from './TalkingMascot';
import { useCoachIntroduction } from './useCoachIntroduction';
import { presentMentor } from './mentorPresentation';

export function CoachSelection({
  initialCoach,
  busy,
  persistenceError,
  onConfirm,
}: {
  initialCoach: CoachId | null;
  busy: boolean;
  persistenceError: string | null;
  onConfirm: (coach: CoachId) => Promise<void>;
}) {
  const [selected, setSelected] = useState<CoachId | null>(initialCoach);
  const introduction = useCoachIntroduction();
  const select = (coachId: CoachId) => {
    if (busy) return;
    if (coachId !== selected) haptic('selection');
    setSelected(coachId);
    introduction.play(coachId);
  };
  const presentation = selected ? presentMentor(selected, 'introduction') : null;
  return (
    <View style={styles.root}>
      <View accessibilityRole="radiogroup" style={styles.coaches}>
        {(['moss', 'jett'] as const).map((coachId) => (
          <TalkingMascot
            coach={coachDefinitions[coachId]}
            key={coachId}
            player={introduction.players[coachId]}
            playing={introduction.active === coachId}
            onPress={() => select(coachId)}
            selected={selected === coachId}
          />
        ))}
      </View>
      {presentation ? (
        <Card>
          <AppText>{presentation.description}</AppText>
          {!introduction.sound.enabled && introduction.sound.status === 'ready' && (
            <Button
              label="Turn on sound effects"
              tone="secondary"
              onPress={() => void introduction.sound.setEnabled(true)}
            />
          )}
          {introduction.error && (
            <AppText accessibilityLiveRegion="assertive" style={styles.error}>
              {introduction.error}
            </AppText>
          )}
        </Card>
      ) : (
        <Card>
          <AppText variant="label">The choice is yours</AppText>
          <AppText>Tap a coach to hear their introduction. You can choose at any time.</AppText>
        </Card>
      )}
      <Button
        disabled={!selected || busy}
        label={selected ? `Train with ${coachDefinitions[selected].name}` : 'Continue'}
        onPress={() => {
          if (selected && !busy) {
            introduction.stop();
            void onConfirm(selected);
          }
        }}
      />
      {persistenceError && (
        <AppText accessibilityLiveRegion="assertive" style={styles.error}>
          {persistenceError}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  coaches: { flexDirection: 'row', gap: 12 },
  error: { color: '#A3261D' },
});
