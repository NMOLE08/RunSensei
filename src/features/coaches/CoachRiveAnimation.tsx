import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppAudioPlayer, useSoundEffectsPreference } from '@/services/audio/useAppAudioPlayer';
import { Fit, RiveView, useRive, useRiveFile, useViewModelInstance, type RiveFile, type ViewModelInstance } from '@rive-app/react-native';
import { AccessibilityInfo, AppState, Image, Platform, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import type { CoachId } from '@/domain/coachSelection';
import { coachMotionSpec, type CoachAnimationKind, type CoachMotionSpec } from '@/domain/coachMotion';
import { coachMotionAssets } from './coachMotionAssets';

export type { CoachAnimationKind } from '@/domain/coachMotion';
type Props = { coach: CoachId; kind: CoachAnimationKind; paused?: boolean; active?: boolean; playOnce?: boolean; fallbackSource?: ImageSourcePropType };

export function CoachRiveAnimation(props: Props) {
  // A new event/coach gets its own playback lifetime, never a previous held pose.
  return <CoachAnimation key={`${props.coach}:${props.kind}`} {...props} />;
}

function CoachAnimation({ coach, kind, paused = false, active = true, playOnce, fallbackSource }: Props) {
  const spec = coachMotionSpec(coach, kind);
  const assets = coachMotionAssets[coach][kind];
  const once = playOnce ?? spec.playOnce;
  const [reducedMotion, setReducedMotion] = useState(true);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [renderError, setRenderError] = useState(false);
  const [started, setStarted] = useState(false);
  const [held, setHeld] = useState(false);
  const onError = useCallback(() => setRenderError(true), []);
  const onStarted = useCallback(() => setStarted(true), []);
  const onComplete = useCallback(() => setHeld(true), []);

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (!cancelled) setReducedMotion(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    const state = AppState.addEventListener('change', value => setForeground(value === 'active'));
    return () => { cancelled = true; motion.remove(); state.remove(); };
  }, []);
  const enabled = !reducedMotion && foreground && active && !paused;
  // Legacy ignores paused. Once an interrupted gesture has started, hold its
  // final pose rather than greeting/awarding twice when the view becomes active.
  if (!enabled && started && once && !held) setHeld(true);
  const cannotPlay = renderError;
  const still = fallbackSource ?? ((held || reducedMotion && once) ? assets.last : assets.first);
  const playing = enabled && !held && !cannotPlay;
  return <View accessible={false} pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.stage}>
    {playing
      ? Platform.OS === 'android' || assets.file === undefined
        ? <ImageClip sound={assets.sound} source={Platform.OS === 'ios' ? assets.iosAnimated ?? assets.animated : assets.animated} durationMs={spec.webpDurationMs} once={once} onError={onError} onStarted={onStarted} onComplete={onComplete} />
        : <LoadedRiveClip asset={assets.file} still={still} spec={spec} once={once} onError={onError} onStarted={onStarted} onComplete={onComplete} />
      : <Image resizeMode="contain" source={still} style={styles.animation} />}
  </View>;
}

// Android's installed legacy Rive renderer produced an opaque black surface
// without reporting an error. Fresco decodes the exact approved WebP exports.
function ImageClip({ source, sound, durationMs, once, onError, onStarted, onComplete }: { source: ImageSourcePropType; sound?: number; durationMs: number; once: boolean; onError: () => void; onStarted: () => void; onComplete: () => void }) {
  const completion = useRef<ReturnType<typeof setTimeout> | null>(null);
  const started = useRef(false);
  const [soundStartedAt, setSoundStartedAt] = useState<number | null>(null);
  useEffect(() => () => { if (completion.current) clearTimeout(completion.current); }, []);
  const loaded = () => {
    if (started.current) return;
    started.current = true;
    if (sound !== undefined) setSoundStartedAt(Date.now());
    onStarted();
    if (once) completion.current = setTimeout(onComplete, durationMs);
  };
  return <>
    <Image source={source} resizeMode="contain" fadeDuration={0} onLoad={loaded} onError={onError} style={styles.animation} />
    {sound !== undefined && soundStartedAt !== null && <RecoverySound source={sound} startedAt={soundStartedAt} durationMs={durationMs} />}
  </>;
}

type RecoverySoundProps = { source: number; startedAt: number; durationMs: number };

function RecoverySound(props: RecoverySoundProps) {
  const { enabled } = useSoundEffectsPreference();
  return enabled ? <RecoverySoundLoop {...props} /> : null;
}

function RecoverySoundLoop({ source, startedAt, durationMs }: RecoverySoundProps) {
  const player = useAppAudioPlayer(source, undefined, 0.5);
  useEffect(() => {
    let active = true;
    let started = false;
    const start = () => {
      if (started || !player.isLoaded) return;
      started = true;
      player.loop = true;
      // The bundled sound may finish loading after the first visual frame.
      const phase = ((Date.now() - startedAt) % durationMs) / 1000;
      void player.seekTo(phase).then(() => { if (active) player.play(); }).catch(() => {});
    };
    const subscription = player.addListener('playbackStatusUpdate', start);
    start();
    return () => {
      active = false;
      subscription.remove();
    };
  }, [player, startedAt, durationMs]);
  return null;
}

type ClipProps = { file: RiveFile; spec: CoachMotionSpec; once: boolean; onError: () => void; onStarted: () => void; onComplete: () => void };
function LoadedRiveClip({ asset, still, ...props }: Omit<ClipProps, 'file'> & { asset: number; still: ImageSourcePropType }) {
  const { riveFile, error } = useRiveFile(asset);
  const onError = props.onError;
  useEffect(() => { if (error) onError(); }, [error, onError]);
  if (!riveFile) return <Image source={still} resizeMode="contain" style={styles.animation} />;
  return props.spec.approvalAfterMs !== undefined ? <TimerClip {...props} file={riveFile} /> : <RiveClip {...props} file={riveFile} />;
}

function TimerClip(props: ClipProps) {
  const { instance, error } = useViewModelInstance(props.file, { viewModelName: 'WorkoutTimer', async: true, onInit: value => value.booleanProperty('timerUp')?.set(false) });
  const onError = props.onError;
  useEffect(() => { if (error) onError(); }, [error, onError]);
  return instance ? <RiveClip {...props} instance={instance} /> : null;
}

function RiveClip({ file, spec, once, instance, onError, onStarted, onComplete }: ClipProps & { instance?: ViewModelInstance }) {
  const { riveViewRef, setHybridRef } = useRive();
  useEffect(() => {
    if (riveViewRef === null) { onError(); return; }
    if (!riveViewRef) return;
    let cancelled = false;
    let completion: ReturnType<typeof setTimeout> | undefined;
    let approval: ReturnType<typeof setTimeout> | undefined;
    void riveViewRef.play().then(() => {
      if (cancelled) return;
      onStarted();
      if (spec.approvalAfterMs !== undefined) {
        const timerUp = instance?.booleanProperty('timerUp');
        if (!timerUp) { onError(); return; }
        approval = setTimeout(() => { void timerUp.setValueAsync(true).catch(onError); }, spec.approvalAfterMs);
      }
      // Legacy has no completion callback or timeline seeking. A verified
      // duration bounds playback, then the matching exported final pose holds.
      if (once) completion = setTimeout(onComplete, spec.durationMs);
    }).catch(onError);
    return () => { cancelled = true; clearTimeout(completion); clearTimeout(approval); };
  }, [riveViewRef, spec, once, instance, onError, onStarted, onComplete]);
  return <RiveView file={file} artboardName={spec.artboard} stateMachineName={spec.stateMachine} dataBind={instance} hybridRef={setHybridRef} fit={Fit.Contain} frameRate={30} autoPlay={false} onError={onError} style={styles.animation} />;
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'center', height: '100%', width: '100%' },
  animation: { height: '100%', width: '100%' },
});
