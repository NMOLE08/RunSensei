import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { TrackMark, colors, fontFamily } from './AuthBrand';

type AccountLoadingProps = {
  title: string;
  children?: ReactNode;
};

export default function AccountLoading({
  title,
  children,
}: AccountLoadingProps) {
  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'right', 'bottom', 'left']}
    >
      <StatusBar style="dark" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
      >
        <View
          style={styles.hero}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {children ?? <TrackMark />}
        </View>

        <Text
          accessibilityLiveRegion="polite"
          accessibilityState={{ busy: true }}
          dynamicTypeRamp="title2"
          style={styles.status}
        >
          {title}
        </Text>

        <ActivityIndicator
          accessible={false}
          color={colors.orange}
          size="small"
          style={styles.spinner}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.porcelain,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  hero: {
    width: 210,
    height: 164,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    marginTop: 30,
    color: colors.ink,
    fontFamily,
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 28,
    textAlign: 'center',
  },
  spinner: {
    marginTop: 18,
  },
});
