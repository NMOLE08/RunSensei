import { MotionPressable } from '@/design/Motion';
import type { OnboardingQuestionPart } from './questionFlow';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';
import { RaceBib, type Goal } from './RaceBib';

type Row = { label: string; value: string; id: OnboardingQuestionPart };

export function ReviewCard({
  goal,
  objective,
  rows,
  onEdit,
}: {
  goal: Goal;
  objective: string;
  rows: readonly Row[];
  onEdit?: (id: OnboardingQuestionPart) => void;
}) {
  return (
    <View style={styles.card}>
      <RaceBib goal={goal} subtitle={objective} />
      <View style={styles.list}>
        {rows.map((row, i) => {
          const rule = i > 0 && styles.rule;
          const content = (
            <>
              <View style={styles.copy}>
                <Text style={styles.label}>{row.label}</Text>
                <Text style={styles.value}>{row.value}</Text>
              </View>
              {onEdit ? <Text style={styles.edit}>Edit</Text> : null}
            </>
          );
          return onEdit ? (
            <MotionPressable
              key={row.id}
              onPress={() => onEdit(row.id)}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${row.label}, ${row.value}`}
              style={({ pressed }) => [styles.row, rule, pressed && styles.pressed]}
            >
              {content}
            </MotionPressable>
          ) : (
            <View
              key={row.id}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${row.label}, ${row.value}`}
              style={[styles.row, rule]}
            >
              {content}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, width: '100%' },
  list: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E9E2D9',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E9E2D9' },
  pressed: { backgroundColor: '#FFF0E3' },
  copy: { flex: 1, gap: 3 },
  label: { fontSize: 13, fontWeight: '500', color: '#68615B', letterSpacing: 0.2 },
  value: { fontSize: 16, fontWeight: '600', color: '#211F1C' },
  edit: { fontSize: 14, fontWeight: '600', color: '#C44209', letterSpacing: 0.2 },
});
