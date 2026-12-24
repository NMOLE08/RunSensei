import { MotionPressable, Reveal } from '@/design/Motion';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';

const FAILURE = 'Torto couldn’t restart. Try again, or close and reopen Torto to finish updating.';

export function UpdateCard({ restarting, failed, onRestart, onLater }: { restarting: boolean; failed: boolean; onRestart: () => void; onLater: () => void }) {
  const title = failed ? 'Restart failed' : 'Update ready';
  const body = failed ? FAILURE : 'Restart Torto now, or get the update next time you open the app.';
  const action = restarting ? 'Restarting…' : failed ? 'Try again' : 'Restart now';
  const actionLabel = restarting ? 'Restarting Torto' : failed ? 'Try restarting Torto' : 'Restart Torto now';

  return (
    <Reveal variant="dialog" style={styles.card} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.mark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.glow} />
          <View style={styles.shade} />
          <Text allowFontScaling={false} style={styles.glyph}>↻</Text>
        </View>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text
          style={styles.body}
          accessibilityRole={failed ? 'alert' : 'text'}
          accessibilityLiveRegion={failed ? 'assertive' : 'polite'}
        >
          {body}
        </Text>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          accessibilityState={{ disabled: restarting, busy: restarting }}
          disabled={restarting}
          onPress={onRestart}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed, restarting && styles.disabled]}
        >
          <Text style={styles.primaryText}>{action}</Text>
        </MotionPressable>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Later, update next time I open Torto"
          accessibilityState={{ disabled: restarting }}
          disabled={restarting}
          onPress={onLater}
          style={({ pressed }) => [styles.later, pressed && styles.pressed, restarting && styles.disabled]}
        >
          <Text style={styles.laterText}>Later</Text>
        </MotionPressable>
      </ScrollView>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: 380, flexShrink: 1, backgroundColor: '#FFFFFF', borderRadius: 28, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  content: { paddingHorizontal: 26, paddingTop: 30, paddingBottom: 22, alignItems: 'center' },
  mark: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFDCC8' },
  glow: { position: 'absolute', width: 64, height: 64, borderRadius: 32, top: -18, left: -16, backgroundColor: '#FFF2E8', opacity: 0.95 },
  shade: { position: 'absolute', width: 58, height: 58, borderRadius: 29, bottom: -24, right: -18, backgroundColor: '#FFBE99', opacity: 0.65 },
  glyph: { fontSize: 38, lineHeight: 42, fontWeight: '800', color: '#BC4108', includeFontPadding: false },
  title: { marginTop: 18, fontSize: 25, lineHeight: 30, fontWeight: '600', color: '#171717', textAlign: 'center' },
  body: { marginTop: 8, fontSize: 15, lineHeight: 22, color: '#666666', textAlign: 'center' },
  primary: { width: '100%', minHeight: 52, paddingVertical: 10, marginTop: 22, borderRadius: 26, backgroundColor: '#BC4108', alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  later: { width: '100%', minHeight: 48, marginTop: 6, alignItems: 'center', justifyContent: 'center' },
  laterText: { color: '#6B6B6B', fontSize: 16, fontWeight: '500' },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.55 },
});
