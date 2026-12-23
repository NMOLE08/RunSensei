import { StyleSheet, View } from 'react-native';
import { Text } from '@/design/Text';
import type { TortoRouteMapProps } from './TortoRouteMap';

export function TortoRouteMap({ style }: TortoRouteMapProps) {
  return <View accessibilityLabel="Route map is available in the mobile app" style={[styles.container, style]}><Text style={styles.label}>Route map is available in the mobile app</Text></View>;
}

const styles = StyleSheet.create({
  container: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#242621' },
  label: { color: '#d7d8d2', fontSize: 13 },
});
