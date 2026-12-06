import { useEffect, useState } from 'react';
import { Fit, RiveView, useRiveFile } from '@rive-app/react-native';
import { AccessibilityInfo, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { AppText } from '@/design/components';
import { colors, spacing } from '@/design/tokens';
import type { CoachId } from '@/domain/coachSelection';
import { coachDefinitions } from './mascotAssets';

export type CoachAnimationKind = 'opening' | 'waiting';

const files = {
  moss: {
    opening: require('../../../artifacts/moss/animation/Moss - App Opening.riv'),
    waiting: require('../../../artifacts/moss/animation/Moss - Waiting 45 Right.riv'),
  },
  jett: {
    opening: require('../../../artifacts/jet/animation/Jett-App-Opening-Lip-Corners.riv'),
    waiting: require('../../../artifacts/jet/animation/Jett - Waiting Loop - 10s.riv'),
  },
} as const;

const artboards = {
  moss: { opening: 'Moss stopwatch opening', waiting: 'Moss | Waiting 45 Right' },
  jett: { opening: 'Jett opening', waiting: 'Jett Waiting' },
} as const;

export function CoachRiveAnimation({ coach, kind, paused = false, fallbackSource, previewMode = false }: { coach: CoachId; kind: CoachAnimationKind; paused?: boolean; fallbackSource?: ImageSourcePropType; previewMode?: boolean }) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const { riveFile, error } = useRiveFile(files[coach][kind]);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => listener.remove();
  }, []);
  useEffect(() => setRenderError(false), [coach, kind]);

  const cannotPlay = !!error || renderError;
  return <View accessible={false} importantForAccessibility={previewMode ? 'auto' : 'no-hide-descendants'} style={styles.stage}>
    {previewMode && (reducedMotion || error || !riveFile)
      ? <AppText style={styles.previewStatus}>{reducedMotion ? 'Animation paused because Reduce Motion is on.' : error ? 'This Rive file could not be loaded.' : 'Loading Rive file…'}</AppText>
      : reducedMotion || error || !riveFile || renderError && !previewMode
        ? <Image resizeMode="contain" source={fallbackSource ?? coachDefinitions[coach].frames.X} style={styles.animation} />
        : <RiveView file={riveFile} artboardName={artboards[coach][kind]} fit={Fit.Contain} frameRate={30} autoPlay paused={paused} onError={() => setRenderError(true)} style={styles.animation} />}
    {previewMode && cannotPlay && <View style={styles.errorBanner}><AppText>Animation playback failed. Check the Rive file and native player.</AppText></View>}
  </View>;
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%' },
  animation: { height: '100%', width: '100%' },
  previewStatus: { color: colors.mutedInk, padding: spacing.md, textAlign: 'center' },
  errorBanner: { backgroundColor: colors.surface, bottom: 0, padding: spacing.sm, position: 'absolute', width: '100%' },
});
