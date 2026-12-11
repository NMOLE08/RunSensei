import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { glass } from '@/design/tokens';
import { trackerColors } from '@/features/tracker/trackerTheme';

/** Dedicated recording shell. It owns presentation only; tracker state remains in callers. */
export function LiveWorkoutScreen({ children, controls }: PropsWithChildren<{ controls: ReactNode }>) {
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safe}>
    <StatusBar style="light" />
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>{children}</ScrollView>
      {controls != null && <View style={styles.footer}><View style={styles.controls}>{controls}</View></View>}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { backgroundColor: trackerColors.background, backgroundImage: glass.gradient, flex: 1 },
  fill: { flex: 1 },
  content: { alignSelf: 'center', flexGrow: 1, gap: 18, maxWidth: 600, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, width: '100%' },
  footer: { backgroundColor: glass.surface, backgroundImage: glass.sheen, borderTopColor: glass.edge, borderTopWidth: StyleSheet.hairlineWidth },
  controls: { alignSelf: 'center', maxWidth: 600, width: '100%', paddingHorizontal: 24, paddingTop: 14, paddingBottom: 10 },
});
