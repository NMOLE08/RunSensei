import { useRouter, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, PermissionsAndroid, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getItemAsync, setItemAsync } from 'expo-secure-store';
import { AppText, Button, Card, Screen } from '@/design/components';
import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';
import { useAuth } from '@/features/auth/AuthProvider';
import { loadChatEvidence } from '@/features/chat/chatEvidence';
import { requestCoachRun } from '@/application/coachRunIntent';
import { supabase } from '@/services/auth/supabase';
import { CoachHomeView, type CoachHomeHandle } from './CoachHomeView';

type StartMode = 'run' | 'walk';
type Transport = { id: number; ws?: WebSocket };
type Message = { type?: string; id?: number; data?: string; mode?: unknown };

function coachUrl() {
  const raw = process.env.EXPO_PUBLIC_COACH_LIVE_URL || (__DEV__ && Platform.OS === 'android' ? 'ws://127.0.0.1:4798/live' : undefined);
  if (raw) {
    const url = new URL(raw);
    const local = __DEV__ && url.protocol === 'ws:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.protocol === 'wss:' || local) return url.href;
  }
  throw new Error('Live coach needs a secure server connection.');
}

async function allowLiveCoach(owner: string) {
  const key = 'torto.liveCoachConsent.' + owner;
  if (await getItemAsync(key) === 'yes') return true;
  const approved = await new Promise<boolean>(resolve => Alert.alert('Talk to your coach', 'Your messages, microphone audio when enabled, and recent run summaries are sent to Google Cloud during the live session.', [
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
    active.current = focused && foreground;
    return () => {
      active.current = false;
      disconnect();
    };
  }, [focused, foreground, owner, coach]);

  function start(mode: StartMode) {
    if (!active.current) return;
    if (!owner) { router.push('/auth'); return; }
    disconnect();
    requestCoachRun(mode);
    router.push({ pathname:'/run', params:{ mode, autostart:'1' } });
  }

  async function open(id: number) {
    if (!active.current || !coach || !owner || transport.current) return;
    const ticket: Transport = { id };
    transport.current = ticket;
    const current = () => active.current && transport.current === ticket;
    function fail(message: string) {
      if (!current()) return;
      deliver({ type:'packet', id, data:JSON.stringify({ type:'error', message }) });
      disconnect();
    }
    try {
      const url = coachUrl();
      if (!await allowLiveCoach(owner)) {
        fail('Live coach was cancelled.');
        return;
      }
      if (!current()) return;
      deliver({ type:'packet', id, data:JSON.stringify({ type:'capture-allowed' }) });
      const [{ data, error }, evidence] = await Promise.all([
        supabase.auth.getSession(),
        loadChatEvidence(owner,{recordedOnly:true}).then(bundle => bundle.evidence).catch(() => null),
      ]);
      const session = data.session;
      if (error || !session || session.user.id !== owner) throw new Error('Sign in again to talk to your coach.');
      if (!current()) return;
      const ws = new WebSocket(url);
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
    } else if (packet.type === 'microphone') {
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

  if (CoachHomeView && coach && owner) {
    return <SafeAreaView edges={['top','left','right']} style={styles.fill}>{focused && foreground && <CoachHomeView
      key={owner + coach} ref={view} coach={coach} style={styles.fill}
      onCoachMessage={event => onMessage(event.nativeEvent.message)}
    />}</SafeAreaView>;
  }
  return <Screen><Card>
    <AppText variant="title">{coach ? 'Your workout' : 'Meet your coach'}</AppText>
    {!owner && <Button label="Sign in" onPress={() => router.push('/auth')} />}
    {owner && !coach && <AppText>Your coach appears here when your onboarding choice is available.</AppText>}
    <Button label="Start a run" onPress={() => start('run')} />
    <Button label="Start a walk" tone="secondary" onPress={() => start('walk')} />
  </Card></Screen>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
