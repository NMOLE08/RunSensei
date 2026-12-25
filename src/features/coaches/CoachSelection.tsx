import { haptic } from '@/services/haptics';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card } from '../onboarding/JourneyKit';
import { CoachAudio } from './CoachAudio';
import { canConfirmCoach, type CoachId } from '@/domain/coachSelection';
import { coachDefinitions } from './mascotAssets';
import { TalkingMascot } from './TalkingMascot';
import { useCoachIntroduction } from './useCoachIntroduction';
import { presentMentor } from './mentorPresentation';

export function CoachSelection({
  initialCoach,
  initialIntroductionAcknowledged,
  busy,
  persistenceError,
  onSelectionChange,
  onIntroductionSatisfied,
  onConfirm,
}: {
  initialCoach: CoachId | null;
  initialIntroductionAcknowledged: boolean;
  busy: boolean;
  persistenceError: string | null;
  onSelectionChange: (coach: CoachId) => void;
  onIntroductionSatisfied: (coach: CoachId) => void;
  onConfirm: (coach: CoachId) => Promise<void>;
}) {
  const [selected, setSelected] = useState<CoachId | null>(initialCoach);
  const [satisfied, setSatisfied] = useState<ReadonlySet<CoachId>>(
    () => new Set(initialCoach && initialIntroductionAcknowledged ? [initialCoach] : []),
  );
  const markSatisfied = useCallback(
    (coachId: CoachId) => {
      setSatisfied((current) => new Set([...current, coachId]));
      onIntroductionSatisfied(coachId);
    },
    [onIntroductionSatisfied],
  );
  const introduction = useCoachIntroduction(markSatisfied);
  const select = (coachId: CoachId) => {
    if (coachId !== selected) haptic('selection');
    setSelected(coachId);
    setSatisfied((current) => {
      const next = new Set(current);
      next.delete(coachId);
      return next;
    });
    onSelectionChange(coachId);
    introduction.play(coachId);
  };
  const skip = () => {
    if (!selected) return;
    introduction.stop();
    markSatisfied(selected);
  };
  const selectedDefinition = selected ? coachDefinitions[selected] : null;
  const presentation = selected ? presentMentor(selected, 'introduction') : null;
  const confirmable = canConfirmCoach(selected, satisfied);
  return (
    <View style={styles.root}>
      <View accessibilityRole="radiogroup" style={styles.coaches}>
        {(['moss', 'jett'] as const).map((coachId) => (
          <TalkingMascot
            coach={coachDefinitions[coachId]}
            key={coachId}
            player={introduction.players[coachId]}
            playing={introduction.active === coachId}
            onPress={() => { if (!busy) select(coachId); }}
            selected={selected === coachId}
          />
        ))}
      </View>
      {selectedDefinition && presentation ? (
        <Card>
          <AppText>{presentation.description}</AppText>
          <CoachAudio
            playing={introduction.active !== null}
            progress={introduction.progress}
            onReplay={() => {
              introduction.play(selectedDefinition.id);
            }}
            onSkip={skip}
            canSkip={!confirmable || introduction.active !== null}
          />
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
          <AppText>Listen to both introductions or skip the audio after choosing a coach.</AppText>
        </Card>
      )}
      <Button
        disabled={!confirmable || busy}
        label={selected ? `Train with ${coachDefinitions[selected].name}` : 'Choose a coach'}
        onPress={() => {
          if (selected && confirmable) {
            introduction.stop();
            void onConfirm(selected);
          }
        }}
      />
      {!confirmable && selected && <AppText style={styles.note}>Listen to the end or tap Skip intro.</AppText>}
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
  note: { color: '#68615B', textAlign: 'center' },
  error: { color: '#A3261D' },
});
