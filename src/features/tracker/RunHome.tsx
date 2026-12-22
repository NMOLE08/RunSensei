import { useMotionEnabled } from '@/design/Motion';
import TodayWorkoutCard from './TodayWorkoutCard';
import { StatusBar } from 'expo-status-bar';
import { useRouter, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, Modal, PermissionsAndroid, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { AppText, Button, Card, Screen } from '@/design/components';
import { colors, glass, spacing } from '@/design/tokens';
import { CoachRiveAnimation } from '@/features/coaches/CoachRiveAnimation';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { useAuth } from '@/features/auth/AuthProvider';
import { loadChatEvidence } from '@/features/chat/chatEvidence';
import ChatScreen from '@/features/chat/ChatScreen';
import { confirmCoachReplyReport } from '@/features/chat/reportCoachReply';
import { resolveCoachLiveUrl } from '@/config/coachLive';
import { requestCoachRun } from '@/application/coachRunIntent';
import { supabase } from '@/services/auth/supabase';
import { CoachHomeView, type CoachHomeHandle } from './CoachHomeView';

type StartMode = 'run' | 'walk';
type Transport = { id: number; ws?: WebSocket };
type Message = { type?: string; id?: number; data?: string; mode?: unknown; replyId?: unknown };

const liveUrl = resolveCoachLiveUrl(process.env.EXPO_PUBLIC_COACH_LIVE_URL, __DEV__ && Platform.OS === 'android');

async function allowLiveCoach(owner: string) {
  const key = 'torto.liveCoachConsent.' + owner;
  if (await getItemAsync(key) === 'yes') return true;
  const approved = await new Promise<boolean>(resolve => Alert.alert('Talk to your coach', 'Your messages, microphone audio when enabled, your unlocked workout, plan progress, and recent activity summaries are sent to Google Cloud during the live session.', [
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
    { text: 'Continue', onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));
  if (approved) await setItemAsync(key, 'yes');
  return approved;
}

export function RunHome() {
  const router = useRouter();
  const coach = useSelectedCoach();
  const owner = useAuth().user?.id;
  const focused = useIsFocused();
  const view = useRef<CoachHomeHandle>(null);
  const transport = useRef<Transport | null>(null);
  const active = useRef(false);
  const microphonePending = useRef(false);
  const [keyboardVisible, setKeyboardVisible] = useState(Keyboard.isVisible());

  useEffect(() => {
    const onShow = () => setKeyboardVisible(true);
    const onHide = () => setKeyboardVisible(false);
    const showSub = Keyboard.addListener('keyboardDidShow', onShow);
    const hideSub = Keyboard.addListener('keyboardDidHide', onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const [chatOwner, setChatOwner] = useState<string | null>(null);
  const textChatOpen = !!owner && owner === chatOwner;
  const [foreground, setForeground] = useState(AppState.currentState === 'active');

  function deliver(message: object) {
    void view.current?.deliver(JSON.stringify(message)).catch(() => undefined);
  }
  function disconnect() {
    const ticket = transport.current;
    transport.current = null;
    ticket?.ws?.close();
  }

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' || !microphonePending.current) setForeground(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    active.current = focused && foreground && !textChatOpen;
    return () => {
      active.current = false;
      disconnect();
    };
  }, [focused, foreground, owner, coach, textChatOpen]);

  function start(mode: StartMode) {
    if (!active.current) return;
    if (!owner) { router.push('/auth'); return; }
    active.current = false;
    disconnect();
    requestCoachRun(mode);
    router.push({ pathname: '/run', params: { mode, autostart: '1' } });
  }

  async function open(id: number) {
    if (!active.current || !coach || !owner || !liveUrl || transport.current) return;
    const ticket: Transport = { id };
    transport.current = ticket;
    const current = () => active.current && transport.current === ticket;
    function fail(message: string) {
      if (!current()) return;
      deliver({ type:'packet', id, data:JSON.stringify({ type:'error', message }) });
      disconnect();
    }
    try {
      if (!await allowLiveCoach(owner)) {
        fail('Live coach was cancelled.');
        return;
      }
      if (!current()) return;
      deliver({ type:'packet', id, data:JSON.stringify({ type:'capture-allowed' }) });
      const [{ data, error }, evidence] = await Promise.all([
        supabase.auth.getSession(),
        loadChatEvidence(owner, { recordedOnly: true })
          .then(bundle => bundle.evidence)
          .catch(() => { throw new Error('Couldn’t load your plan and workout history. Try again.'); }),
      ]);
      const session = data.session;
      if (error || !session || session.user.id !== owner) throw new Error('Sign in again to talk to your coach.');
      if (!current()) return;
      const ws = new WebSocket(liveUrl);
      ticket.ws = ws;
      ws.onopen = () => {
        if (!current()) { ws.close(); return; }
        ws.send(JSON.stringify({ type:'start', token:session.access_token, coach, evidence }));
        deliver({ type:'opened', id });
      };
      ws.onmessage = event => {
        if (!current() || typeof event.data !== 'string') return;
        if (event.data.startsWith('pcm:')) deliver({ type:'packet', id, audio:true, data:event.data.slice(4) });
        else deliver({ type:'packet', id, data:event.data });
      };
      ws.onerror = () => fail('Live coach couldn’t connect. Try again.');
      ws.onclose = event => {
        if (!current()) return;
        transport.current = null;
        deliver({ type:'closed', id, code:event.code });
      };
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : 'Live coach couldn’t connect. Try again.');
    }
  }

  function onMessage(raw: string) {
    if (!active.current) return;
    let packet: Message;
    try { packet = JSON.parse(raw); } catch { return; }
    if (packet.type === 'workout' && (packet.mode === 'run' || packet.mode === 'walk')) {
      start(packet.mode);
    } else if (packet.type === 'report-reply' && owner && typeof packet.replyId === 'string' && typeof packet.data === 'string') {
      confirmCoachReplyReport(owner, 'live', packet.replyId, packet.data);
    } else if (packet.type === 'text-chat' && owner) {
      disconnect();
      setChatOwner(owner);
    } else if (packet.type === 'microphone' && liveUrl && transport.current) {
      if (microphonePending.current) return;
      microphonePending.current = true;
      void PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)
        .catch(() => PermissionsAndroid.RESULTS.DENIED)
        .then(result => view.current?.microphoneResult(result === PermissionsAndroid.RESULTS.GRANTED))
        .catch(() => undefined)
        .finally(() => {
          microphonePending.current = false;
          setForeground(AppState.currentState === 'active');
        });
    } else if (packet.type === 'settings') {
      router.push('/settings');
    } else if (packet.type === 'profile') {
      router.push('/profile');
    } else if (packet.type === 'open' && typeof packet.id === 'number') {
      void open(packet.id);
    } else {
      const ticket = transport.current;
      if (!ticket || ticket.id !== packet.id) return;
      if (packet.type === 'close') disconnect();
      else if (ticket.ws?.readyState === WebSocket.OPEN && typeof packet.data === 'string') {
        if (packet.type === 'audio') ticket.ws.send('pcm:' + packet.data);
        else if (packet.type === 'send') ticket.ws.send(packet.data);
      }
    }
  }

  const closeTextChat = () => setChatOwner(null);
  const motion = useMotionEnabled();
  const chat = textChatOpen && <Modal visible animationType={motion ? 'slide' : 'none'} onRequestClose={closeTextChat}>
    <SafeAreaView style={styles.fill}>
      <View style={styles.chatHeader}><Button label="Back to Home" tone="quiet" onPress={closeTextChat} /></View>
      <ChatScreen />
    </SafeAreaView>
  </Modal>;

  if (CoachHomeView && coach && owner) {
    return <SafeAreaView edges={['top','left','right']} style={{ flex: 1, backgroundColor: '#FFE1C6' }}>
      {focused && !textChatOpen && <StatusBar style="dark" />}
      {focused && foreground && !textChatOpen && <CoachHomeView
      key={owner + coach} ref={view} configuration={JSON.stringify({ coach, voiceEnabled: !!liveUrl })} style={{ flex: 1, backgroundColor: '#FFE1C6' }}
      onCoachMessage={event => onMessage(event.nativeEvent.message)}
    />}
    {owner && focused && foreground && !textChatOpen && !keyboardVisible && <View style={{ backgroundColor: '#FCFAF6' }}><TodayWorkoutCard key={owner} owner={owner} /></View>}
    {chat}</SafeAreaView>;
  }
  return <Screen><Card>
    <AppText variant="title">{coach ? `Your coach, ${coach === 'jett' ? 'Jett' : 'Moss'}` : 'Meet your coach'}</AppText>
    {coach && <View pointerEvents="none" style={styles.mascot}><CoachRiveAnimation coach={coach} kind="waiting" active={focused && foreground} /></View>}
    {!owner && <Button label="Sign in" onPress={() => router.push('/auth')} />}
    {owner && !coach && <AppText>Your coach appears here when your onboarding choice is available.</AppText>}
    {owner && coach && <Button label="Message your coach" onPress={() => setChatOwner(owner)} />}
    {owner && focused && foreground && !textChatOpen && <TodayWorkoutCard key={owner} owner={owner} />}
    <Button label="Profile" tone="quiet" onPress={() => router.push('/profile')} />
    <Button label="Settings" tone="quiet" onPress={() => router.push('/settings')} />
  </Card>{chat}</Screen>;
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.canvas, backgroundImage: glass.gradient },
  chatHeader: { paddingHorizontal: spacing.md },
  mascot: { alignSelf: 'center', width: '100%', maxWidth: 320, height: 240 },
});
