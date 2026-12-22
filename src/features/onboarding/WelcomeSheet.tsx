import { Reveal, useMotionEnabled } from '@/design/Motion';
import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ExitPreviewButton } from './JourneyKit';

export function WelcomeSheet({
  coach,
  name,
  onHome,
  onProfile,
  onExitPreview,
}: {
  coach: ReactNode;
  name: string;
  onHome: () => void;
  onProfile: () => void;
  onExitPreview?: () => void;
}) {
  const motion = useMotionEnabled();
  return (
    <Modal
      animationType={motion ? 'fade' : 'none'}
      onRequestClose={onExitPreview ?? onHome}
      presentationStyle="overFullScreen"
      statusBarTranslucent
      transparent
      visible
    >
      <SafeAreaView style={styles.safe}>
        <ScrollView
          alwaysBounceVertical={false}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <Reveal variant="dialog" accessibilityViewIsModal onAccessibilityEscape={onExitPreview ?? onHome} style={styles.dialog}>
            <View style={styles.hero}>
              <View pointerEvents="none" style={styles.glowTop} />
              <View pointerEvents="none" style={styles.glowBottom} />
              <View pointerEvents="none" style={styles.glowCore} />

              <View pointerEvents="none" style={styles.track}>
                <View style={[styles.ring, styles.ringOuter]} />
                <View style={[styles.ring, styles.ringMiddle]} />
                <View style={[styles.ring, styles.ringInner]} />
              </View>

              <View style={styles.coachBox}>{coach}</View>
            </View>

            <View style={styles.copy}>
              <Text accessibilityRole="header" style={styles.title}>
                You’re on the team.
              </Text>
              <Text style={styles.body}>
                {onExitPreview
                  ? `${name} is your coach for this preview. Your answers won’t be saved.`
                  : `${name} is your coach. You can add more training details now or anytime in Profile.`}
              </Text>
            </View>

            <View style={styles.actions}>
              <Button label={onExitPreview ? 'Preview the app tour' : 'Go to Home'} onPress={onHome} tone="primary" />
              <Button label="Add training details" onPress={onProfile} tone="quiet" />
              {onExitPreview && <ExitPreviewButton onPress={onExitPreview} />}
            </View>
          </Reveal>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: 'rgba(47, 39, 33, 0.56)',
  },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#E9E2D9',
    backgroundColor: '#FFFFFF',
    shadowColor: '#211F1C',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.24,
    shadowRadius: 30,
    elevation: 18,
  },
  hero: {
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: 29,
    borderTopRightRadius: 29,
    backgroundColor: '#FFE5CF',
    overflow: 'hidden',
  },
  glowTop: {
    position: 'absolute',
    top: -170,
    left: -70,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: '#FFF9F3',
    opacity: 0.9,
  },
  glowBottom: {
    position: 'absolute',
    right: -80,
    bottom: -150,
    width: 270,
    height: 270,
    borderRadius: 135,
    backgroundColor: '#FFD0B0',
    opacity: 0.8,
  },
  glowCore: {
    position: 'absolute',
    top: 8,
    right: 28,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#FFF0E3',
    opacity: 0.75,
  },
  track: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    borderColor: '#FFFFFF',
  },
  ringOuter: {
    width: 306,
    height: 168,
    marginTop: -84,
    marginLeft: -153,
    borderRadius: 84,
    borderWidth: 1,
    opacity: 0.5,
    transform: [{ rotate: '-16deg' }],
  },
  ringMiddle: {
    width: 244,
    height: 132,
    marginTop: -66,
    marginLeft: -122,
    borderRadius: 66,
    borderWidth: 1,
    opacity: 0.7,
    transform: [{ rotate: '10deg' }],
  },
  ringInner: {
    width: 188,
    height: 100,
    marginTop: -50,
    marginLeft: -94,
    borderRadius: 50,
    borderWidth: 1.5,
    opacity: 0.9,
    transform: [{ rotate: '-27deg' }],
  },
  coachBox: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 75,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: '#FFF9F4',
    overflow: 'hidden',
    shadowColor: '#8D4A27',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 8,
  },
  copy: {
    padding: 20,
  },
  title: {
    color: '#211F1C',
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.7,
    lineHeight: 34,
    textAlign: 'center',
  },
  body: {
    alignSelf: 'center',
    maxWidth: 330,
    marginTop: 8,
    color: '#68615B',
    fontSize: 15,
    fontWeight: '400',
    letterSpacing: 0.1,
    lineHeight: 22,
    textAlign: 'center',
  },
  actions: {
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
});
