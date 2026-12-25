import { StyleSheet, View } from 'react-native';

export const colors = {
  porcelain: '#FCFAF6',
  warmWhite: '#FFFDF8',
  orange: '#F45120',
  ink: '#201F1C',
  black: '#000000',
  muted: '#65615C',
  border: '#D6D2CA',
  error: '#9B2C1F',
  white: '#FFFFFF',
} as const;

export function TrackMark({ compact = false }: { compact?: boolean }) {
  return (
    <View
      style={[styles.mark, compact && styles.compactMark]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.markRingOne} />
      <View style={styles.markRingTwo} />
      <View style={styles.markRingThree} />
      <View style={styles.markRingFour} />
      <View style={styles.markRingFive} />
    </View>
  );
}

const styles = StyleSheet.create({
  compactMark: {
    marginVertical: -29,
    transform: [{ scale: 0.62 }, { skewX: '-13deg' }],
  },
  mark: {
    width: 164,
    height: 142,
    borderRadius: 71,
    backgroundColor: colors.orange,
    transform: [{ skewX: '-13deg' }],
  },
  markRingOne: {
    position: 'absolute',
    top: 13,
    right: 13,
    bottom: 13,
    left: 13,
    borderRadius: 58,
    backgroundColor: colors.warmWhite,
  },
  markRingTwo: {
    position: 'absolute',
    top: 18,
    right: 18,
    bottom: 18,
    left: 18,
    borderRadius: 53,
    backgroundColor: colors.orange,
  },
  markRingThree: {
    position: 'absolute',
    top: 30,
    right: 30,
    bottom: 30,
    left: 30,
    borderRadius: 41,
    backgroundColor: colors.warmWhite,
  },
  markRingFour: {
    position: 'absolute',
    top: 35,
    right: 35,
    bottom: 35,
    left: 35,
    borderRadius: 36,
    backgroundColor: colors.orange,
  },
  markRingFive: {
    position: 'absolute',
    top: 48,
    right: 48,
    bottom: 48,
    left: 48,
    borderRadius: 23,
    backgroundColor: colors.porcelain,
  },
});
