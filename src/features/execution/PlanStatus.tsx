import * as React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '@/design/Text';

export function PlanStatus({
  title,
  children,
  loading,
  actionLabel,
  onAction,
  footer,
}: {
  title: string;
  children?: React.ReactNode;
  loading?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  footer?: React.ReactNode;
}) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View
        style={styles.hero}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.haloOuter} />
        <View style={styles.haloInner} />
        <View style={styles.badge}>
          <Image source={require('../../design/icons/plan-selected.png')} style={styles.icon} />
        </View>
      </View>

      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>

      {children != null && <Text style={styles.body}>{children}</Text>}

      {loading ? (
        <View
          style={styles.loading}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Loading"
          accessibilityLiveRegion="polite"
        >
          <ActivityIndicator color="#D9652B" size="small" />
        </View>
      ) : null}

      {actionLabel && onAction ? (
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
      {footer}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FCFAF6' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 48 },
  hero: { width: 156, height: 156, alignItems: 'center', justifyContent: 'center' },
  haloOuter: { position: 'absolute', top: 4, left: 4, width: 148, height: 148, borderRadius: 74, borderWidth: 1, borderColor: '#F2C9B0' },
  haloInner: { position: 'absolute', top: 21, left: 21, width: 114, height: 114, borderRadius: 57, borderWidth: 1, borderColor: '#F8D9C7' },
  badge: {
    width: 82, height: 82, borderRadius: 24, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE5CE', backgroundImage: 'linear-gradient(135deg, #FFF0DC, #FFCAA2)',
  },
  icon: { width: 42, height: 42, tintColor: '#B74108' },
  title: {
    marginTop: 24, fontSize: 23, lineHeight: 30, fontWeight: '700',
    color: '#211C18', textAlign: 'center', letterSpacing: -0.3,
  },
  body: {
    marginTop: 10, maxWidth: 300, fontSize: 15, lineHeight: 23,
    color: '#675D55', textAlign: 'center',
  },
  loading: { marginTop: 22, minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  button: {
    marginTop: 28, minHeight: 50, paddingVertical: 12, minWidth: 168, paddingHorizontal: 30, borderRadius: 25,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#B74108',
  },
  buttonPressed: { backgroundColor: '#9C3606', opacity: 0.94, transform: [{ scale: 0.98 }] },
  buttonText: { color: '#FFFFFF', fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: 0.2 },
});

export function PlanLink({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ padding: 16 }}>
    <Text style={{ color: '#A63C0A', fontWeight: '600', fontSize: 16, textAlign: 'center' }}>{label}</Text>
  </Pressable>;
}
