import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Card } from '@/design/components';
import { colors, spacing } from '@/design/tokens';

/** Shared presentation and controls for every onboarding and Training Profile question body. */
export const onboardingQuestionStyles = StyleSheet.create({
  note: { color: colors.mutedInk },
  error: { color: colors.error },
  validationError: { color: colors.error, fontSize: 14, lineHeight: 20 },
  invalidCard: { backgroundColor: colors.coralWash, borderColor: colors.error },
  focusCard: { backgroundColor: colors.coralWash, borderColor: colors.coral },
  experimentalInfo: { backgroundColor: colors.butterWash, borderColor: colors.butter },
  resultCard: { borderColor: colors.butter },
  resultTags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  resultSection: { borderTopColor: colors.divider, borderTopWidth: StyleSheet.hairlineWidth, gap: spacing.xs, paddingTop: spacing.sm },
  choices: { gap: spacing.xs },
  choice: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.dividerStrong, borderRadius: 16, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 58, paddingHorizontal: spacing.md },
  choiceSelected: { backgroundColor: colors.butter, borderColor: colors.butter },
  choiceLabel: { flex: 1, fontSize: 16, lineHeight: 22 },
  choiceSelectedText: { color: colors.onInk },
  choiceText: { color: colors.onInk },
  choiceMark: { alignItems: 'center', borderColor: colors.dividerStrong, borderRadius: 10, borderWidth: 1, height: 20, justifyContent: 'center', width: 20 },
  choiceMarkSelected: { backgroundColor: colors.onInk, borderColor: colors.onInk },
  choiceMarkText: { color: colors.butter, fontSize: 12, lineHeight: 16 },
  toggle: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs, minHeight: 54 },
  toggleSelected: { backgroundColor: colors.onInk, borderRadius: 14, paddingHorizontal: spacing.sm },
  toggleSelectedText: { color: colors.ink },
  checkbox: { borderColor: colors.ink, borderRadius: 5, borderWidth: 1, height: 20, width: 20 },
  checkboxSelected: { backgroundColor: colors.butter, borderColor: colors.butter },
});

export function Choice<T extends string>({ label, options, selected, onSelect, display = (value: T) => value.replaceAll('_', ' '), error }: { label: string; options: readonly T[]; selected: T | undefined; onSelect: (value: T) => void; display?: (value: T) => string; error?: string | null }) { return <Card style={error ? onboardingQuestionStyles.invalidCard : undefined}><AppText variant="meta">{label.toUpperCase()}</AppText>{error && <AppText accessibilityRole="alert" style={onboardingQuestionStyles.validationError}>{error}</AppText>}<View style={onboardingQuestionStyles.choices}>{options.map((option) => { const active = selected === option; return <Pressable key={option} accessibilityRole="radio" accessibilityLabel={`${display(option)}${active ? ', selected' : ''}`} accessibilityState={{ selected: active }} style={[onboardingQuestionStyles.choice, active && onboardingQuestionStyles.choiceSelected]} onPress={() => onSelect(option)}><AppText style={[onboardingQuestionStyles.choiceLabel, active && onboardingQuestionStyles.choiceSelectedText]}>{display(option)}</AppText><View style={[onboardingQuestionStyles.choiceMark, active && onboardingQuestionStyles.choiceMarkSelected]}>{active && <AppText variant="meta" style={onboardingQuestionStyles.choiceMarkText}>✓</AppText>}</View></Pressable>; })}</View></Card>; }

export function BinaryChoice({ label, selected, onSelect }: { label: string; selected: boolean | null; onSelect: (value: boolean) => void }) { const options = [{ value: true, label: 'Yes' }, { value: false, label: 'No' }] as const; return <View style={onboardingQuestionStyles.choices}><AppText variant="meta">{label.toUpperCase()}</AppText>{options.map((option) => { const active = selected === option.value; return <Pressable key={option.label} accessibilityRole="radio" accessibilityState={{ selected: active }} style={[onboardingQuestionStyles.choice, active && onboardingQuestionStyles.choiceSelected]} onPress={() => onSelect(option.value)}><AppText style={[onboardingQuestionStyles.choiceLabel, active && onboardingQuestionStyles.choiceSelectedText]}>{option.label}</AppText><View style={[onboardingQuestionStyles.choiceMark, active && onboardingQuestionStyles.choiceMarkSelected]}>{active && <AppText variant="meta" style={onboardingQuestionStyles.choiceMarkText}>✓</AppText>}</View></Pressable>; })}</View>; }

export function Toggle({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) { return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} style={[onboardingQuestionStyles.toggle, selected && onboardingQuestionStyles.toggleSelected]} onPress={onPress}><View style={[onboardingQuestionStyles.checkbox, selected && onboardingQuestionStyles.checkboxSelected]} /><AppText style={selected && onboardingQuestionStyles.toggleSelectedText}>{label}</AppText></Pressable>; }
