import { StyleSheet } from 'react-native';

export const onboardingQuestionStyles = StyleSheet.create({
  note: { color: '#68615B' },
  error: { color: '#A3261D' },
  focusCard: { backgroundColor: '#FFF0E3', borderColor: '#E4976E' },
  experimentalInfo: { backgroundColor: '#FFF4E9', borderColor: '#E9E2D9' },
  resultCard: { borderColor: '#F3C49F' },
  resultTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  resultSection: { borderTopColor: '#E9E2D9', borderTopWidth: StyleSheet.hairlineWidth, gap: 8, paddingTop: 12 },
});
