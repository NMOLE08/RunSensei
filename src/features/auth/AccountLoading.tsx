import { Children, type ReactNode } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { TrackMark, colors, fontFamily } from './AuthBrand';

const HORIZONTAL_PADDING = 16;
const VERTICAL_PADDING = 20;
const MAX_MASCOT_STAGE_HEIGHT = 540;
const MIN_MASCOT_STAGE_HEIGHT = 140;

export type AccountLoadingProps = {
  title: string;
  children?: ReactNode;
};

export default function AccountLoading({ title, children }: AccountLoadingProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hasChildren = Children.toArray(children).length > 0;

  const usableWidth = Math.max(
    0,
    width - insets.left - insets.right - HORIZONTAL_PADDING * 2,
  );
  const safeHeight = Math.max(0, height - insets.top - insets.bottom);
  const mascotStageHeight = Math.max(
    MIN_MASCOT_STAGE_HEIGHT,
    Math.min(
      MAX_MASCOT_STAGE_HEIGHT,
      usableWidth * 1.3,
      safeHeight * 0.62,
    ),
  );
  const shadowWidth = mascotStageHeight * 0.42;

  return (
    <>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            {hasChildren ? (
              <>
                <View
                  style={[styles.mascotStage, { height: mascotStageHeight }]}
                  accessible={false}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <View pointerEvents="none" style={styles.shadowAnchor}>
                    <View
                      style={[
                        styles.feetShadow,
                        {
                          width: shadowWidth,
                          height: shadowWidth,
                          borderRadius: shadowWidth / 2,
                          transform: [{ translateY: shadowWidth / 2 - mascotStageHeight * 0.01 }, { scaleY: 0.065 }],
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.mascotFill}>{children}</View>
                </View>

                <Text
                  dynamicTypeRamp="title1"
                  style={styles.title1}
                  accessibilityRole="header"
                  allowFontScaling
                >
                  Welcome back
                </Text>

                <View style={styles.statusRow}>
                  <ActivityIndicator size="small" color={colors.orange} />
                  <Text
                    dynamicTypeRamp="subheadline"
                    style={styles.subheadline}
                    accessibilityRole="text"
                    accessibilityLiveRegion="polite"
                    accessibilityState={{ busy: true }}
                    allowFontScaling
                  >
                    {title}
                  </Text>
                </View>
              </>
            ) : (
              <>
                <View
                  style={styles.markStage}
                  accessible={false}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <TrackMark />
                </View>

                <Text
                  dynamicTypeRamp="title2"
                  style={styles.title2}
                  accessibilityRole="text"
                  accessibilityLiveRegion="polite"
                  accessibilityState={{ busy: true }}
                  allowFontScaling
                >
                  {title}
                </Text>

                <ActivityIndicator
                  size="small"
                  color={colors.orange}
                  style={styles.emptySpinner}
                />
              </>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.porcelain,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingVertical: VERTICAL_PADDING,
  },
  markStage: {
    width: 210,
    height: 164,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  mascotStage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  shadowAnchor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '1%',
    alignItems: 'center',
    zIndex: 0,
  },
  feetShadow: {
    backgroundColor: 'rgba(122, 78, 45, 0.08)',
  },
  mascotFill: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  title1: {
    fontFamily,
    fontWeight: '700',
    marginTop: 24,
    color: colors.ink,
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
    maxWidth: '100%',
  },
  title2: {
    fontFamily,
    fontWeight: '600',
    marginTop: 30,
    color: colors.ink,
    fontSize: 22,
    lineHeight: 28,
    textAlign: 'center',
    maxWidth: '100%',
  },
  statusRow: {
    marginTop: 10,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subheadline: {
    fontFamily,
    fontWeight: '400',
    marginLeft: 9,
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    flexShrink: 1,
  },
  emptySpinner: {
    marginTop: 18,
  },
});
