import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { TrackMark } from '@/features/auth/AuthBrand';
import { AppText, Button, ExitPreviewButton, Field } from '@/features/onboarding/JourneyKit';
import { useMotionEnabled } from '@/design/Motion';

const poster = require('../../../assets/coaches/duo-welcome-intro.jpg');
const source = require('../../../assets/coaches/duo-welcome-intro.mp4');
const greeting = ['Moss & Jett', 'Welcome to Torto.'];

function Introduction() {
  const motion = useMotionEnabled();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cue, setCue] = useState(0);
  const player = useVideoPlayer(motion ? source : null, video => {
    video.muted = true;
    video.timeUpdateEventInterval = 0.08;
  });

  useEffect(() => {
    if (!motion) return;
    const clock = player.addListener('timeUpdate', ({ currentTime }) => {
      setCue(currentTime < 2.43 ? 0 : currentTime < 3.65 ? 1 : currentTime < 6 ? 2 : 3);
    });
    const status = player.addListener('statusChange', event => setFailed(event.status === 'error'));
    const resume = () => {
      if (player.status === 'error') setFailed(true);
      else if (player.currentTime < 9.3) player.play();
    };
    const app = AppState.addEventListener('change', state => {
      if (state === 'active') resume();
      else player.pause();
    });
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') resume();
    return () => {
      clock.remove();
      status.remove();
      app.remove();
    };
  }, [motion, player]);

  const playing = motion && ready && !failed;
  const [speaker, line] = !playing || cue === 3 ? greeting :
    cue === 0 ? ['Jett', 'Beat you here by six minutes.'] :
    cue === 1 ? ['Moss', 'We said eight.'] : ['Moss', 'It’s 7:54.'];

  return (
    <>
      <View style={styles.scene} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Image source={poster} resizeMode="contain" fadeDuration={0} style={styles.still} />
        {motion && !failed && <VideoView player={player} nativeControls={false} surfaceType="textureView"
          style={[StyleSheet.absoluteFill, styles.video, !ready && styles.hiddenVideo]}
          onFirstFrameRender={() => setReady(true)} />}
      </View>
      <View style={styles.caption} accessible accessibilityLabel="Moss and Jett welcome you to Torto">
        <AppText variant="label" style={styles.speaker}>{speaker}</AppText>
        <AppText style={styles.line}>{line}</AppText>
      </View>
    </>
  );
}

type WelcomeProps = { onSave: (name: string) => Promise<void>; onExit?: never }
  | { onExit: () => void; onSave?: never };

export function WelcomeScreen({ onSave, onExit }: WelcomeProps) {
  const safe = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const keyboard = Keyboard.addListener('keyboardDidShow', () => scroll.current?.scrollToEnd());
    return () => keyboard.remove();
  }, []);

  async function submit() {
    if (saving.current || !name.trim()) return;
    Keyboard.dismiss();
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      if (onExit) onExit();
      else await onSave(name);
    } catch {
      setError('Couldn’t save your name. Check your connection and try again.');
      setBusy(false);
      saving.current = false;
    }
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: safe.top }]}>
        {onExit && <View style={styles.exit}><ExitPreviewButton onPress={onExit} /></View>}
        <View style={styles.brand}>
          <View style={styles.logo}><TrackMark /></View>
          <AppText style={styles.wordmark}>Torto</AppText>
        </View>
        <View style={[styles.art, { width: Math.min(width, 660, Math.max(300, height * 0.77)) }]}>
          <Introduction />
        </View>
        <View style={[styles.sheet, { paddingBottom: safe.bottom + 20 }]}>
          <View style={styles.form}>
            <AppText variant="title" accessibilityRole="header" style={styles.title}>Ready to commit?</AppText>
            <Field label="Your name" placeholder="What should we call you?" value={name} editable={!busy}
              onChangeText={value => { setName(value); setError(''); }} maxLength={100}
              autoComplete="name" autoCapitalize="words" autoCorrect={false} returnKeyType="done" onSubmitEditing={submit} error={error} />
            <Button label={busy ? 'Saving…' : 'Continue'} disabled={busy || !name.trim()} onPress={submit} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FCF5EB' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'flex-end' },
  exit: { alignSelf: 'flex-end', paddingHorizontal: 18, paddingTop: 6 },
  brand: { flexGrow: 1, minHeight: 70, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  logo: { width: 35, height: 32, alignItems: 'center', justifyContent: 'center', transform: [{ scale: 0.21 }] },
  wordmark: { marginLeft: 7, fontWeight: '800', fontSize: 28, lineHeight: 36, letterSpacing: -1 },
  art: { maxWidth: '100%', alignItems: 'center', zIndex: 1, marginBottom: -40 },
  scene: { width: '100%', aspectRatio: 16 / 11, overflow: 'hidden', backgroundColor: '#FCF5EB' },
  still: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  video: { width: '100%', height: '100%' },
  hiddenVideo: { opacity: 0 },
  caption: { marginTop: -40, minHeight: 80, justifyContent: 'center', width: '84%', padding: 12, alignItems: 'center',
    backgroundColor: '#FFF', borderRadius: 21, borderWidth: 1, borderColor: '#E9E2D9', gap: 3 },
  line: { textAlign: 'center', fontWeight: '600' },
  speaker: { color: '#A33706', textTransform: 'uppercase', letterSpacing: 1.6 },
  sheet: { width: '100%', backgroundColor: '#FCFAF6', borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingTop: 68, paddingHorizontal: 24, alignItems: 'center' },
  form: { width: '100%', maxWidth: 520, gap: 24 },
  title: { fontSize: 30, lineHeight: 38, letterSpacing: -1, textAlign: 'center' },
});
