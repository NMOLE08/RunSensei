import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Text } from '@/design/Text';
import { MotionPressable } from '@/design/Motion';
import { haptic } from '@/services/haptics';
import type { CurrentTrainingStatus } from '@/domain/assessment/types';

type StartingStatus = Exclude<CurrentTrainingStatus, 'unknown'>;

type StartingOption = {
  value: StartingStatus;
  title: string;
  detail: string;
  source: ImageSourcePropType;
};

const OPTIONS: StartingOption[] = [
  {
    value: 'currently_training',
    title: 'I’m running now',
    detail: 'Let’s build on your routine.',
    source: require('../../../assets/images/starting-current.png'),
  },
  {
    value: 'returning_after_break',
    title: 'I’m coming back',
    detail: 'We’ll ease back in together.',
    source: require('../../../assets/images/starting-return.png'),
  },
  {
    value: 'first_time_runner',
    title: 'I’m new to running',
    detail: 'We’ll start at your pace.',
    source: require('../../../assets/images/starting-first.png'),
  },
];

export function StartingCards({
  selected,
  onSelect,
  error,
}: {
  selected: CurrentTrainingStatus;
  onSelect: (value: StartingStatus) => void;
  error?: string | null;
}) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup">
      {OPTIONS.map((option) => {
        const isSelected = selected === option.value;
        return (
          <MotionPressable
            key={option.value}
            onPress={() => {
              if (isSelected) return;
              haptic('selection');
              onSelect(option.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected, selected: isSelected }}
            accessibilityLabel={option.title}
            accessibilityHint={isSelected ? option.detail : undefined}
            style={[styles.card, isSelected && styles.cardSelected]}
          >
            <Image
              source={option.source}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.image}
            />
            <View style={styles.textColumn}>
              <Text style={[styles.title, isSelected && styles.titleSelected]}>{option.title}</Text>
              {isSelected ? <Text style={styles.detail}>{option.detail}</Text> : null}
            </View>
          </MotionPressable>
        );
      })}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 86,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E9E2D9',
    backgroundColor: '#FFFFFF',
  },
  cardSelected: {
    borderColor: '#C44209',
    backgroundColor: '#FFF0E3',
  },
  image: {
    width: 76,
    height: 76,
  },
  textColumn: {
    flex: 1,
  },
  title: {
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    color: '#211F1C',
  },
  titleSelected: {
    color: '#C44209',
  },
  detail: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 19,
    color: '#68615B',
  },
  error: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    color: '#C44209',
  },
});
