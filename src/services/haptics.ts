import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { getItemAsync, setItemAsync } from 'expo-secure-store';

type Cue = 'selection' | 'pause' | 'start' | 'success';
type Preference = { enabled: boolean; status: 'loading' | 'ready' | 'saving'; error?: string };
const key = 'torto.hapticsEnabled';
let preference: Preference = { enabled: false, status: 'loading' };
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();
let lastTick = -Infinity;

function publish(next: Preference) {
  preference = next;
  listeners.forEach((listener) => listener());
}

export function loadHaptics() {
  loading ??= getItemAsync(key)
    .then((value) => {
      publish({ enabled: value !== 'off', status: 'ready' });
    })
    .catch(() => {
      publish({ enabled: false, status: 'ready', error: 'Couldn’t read your haptics preference.' });
    });
  return loading;
}

export async function setHapticsEnabled(enabled: boolean) {
  if (preference.status !== 'ready') return;
  const previous = preference.enabled;
  publish({ enabled, status: 'saving' });
  try {
    await setItemAsync(key, enabled ? 'on' : 'off');
    publish({ enabled, status: 'ready' });
    if (enabled) haptic('selection');
  } catch {
    publish({ enabled: previous, status: 'ready', error: 'Couldn’t save your haptics preference.' });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => preference;
export function useHapticsPreference() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

// Use feedback tied to a view on Android, so the system touch feedback setting wins.
async function play(cue: Cue) {
  if (Platform.OS === 'android') {
    const effects = Haptics.AndroidHaptics;
    const api = Number(Platform.Version);
    const tick = api >= 34 ? effects.Segment_Tick : effects.Clock_Tick;
    const cues = {
      selection: tick,
      pause: api >= 30 ? effects.Gesture_End : tick,
      start: api >= 30 ? effects.Gesture_Start : effects.Context_Click,
      success: api >= 30 ? effects.Confirm : effects.Long_Press,
    };
    return Haptics.performAndroidHapticsAsync(cues[cue]);
  }
  if (Platform.OS !== 'ios') return;
  if (cue === 'selection') return Haptics.selectionAsync();
  if (cue === 'success') return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  return Haptics.impactAsync(
    cue === 'start' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
  );
}

export function haptic(cue: Cue) {
  if (!preference.enabled || AppState.currentState !== 'active') return;
  const now = performance.now();
  if (cue === 'selection' && now - lastTick < 70) return;
  lastTick = now;
  // Missing hardware or a native rejection must never interrupt the user's action.
  void play(cue).catch(() => undefined);
}
