import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { useAudioPlayer, type AudioPlayerOptions, type AudioSource } from 'expo-audio';
import { getItemAsync, setItemAsync } from 'expo-secure-store';

const preferenceKey = 'torto.soundEffectsEnabled';
type Preference = { enabled: boolean; status: 'loading' | 'ready' | 'saving'; error?: string };
let preference: Preference = { enabled: false, status: 'loading' };
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(next: Preference) {
  preference = next;
  listeners.forEach(listener => listener());
}

function loadPreference() {
  loading ??= getItemAsync(preferenceKey).then(value => {
    publish({ enabled: value !== 'off', status: 'ready' });
  }).catch(() => {
    publish({ enabled: false, status: 'ready', error: 'Could not read your sound preference.' });
  });
}

async function setEnabled(enabled: boolean) {
  if (preference.status !== 'ready') return;
  const previous = preference.enabled;
  publish({ enabled, status: 'saving' });
  try {
    await setItemAsync(preferenceKey, enabled ? 'on' : 'off');
    publish({ enabled, status: 'ready' });
  } catch {
    publish({ enabled: previous, status: 'ready', error: 'Could not save your sound preference.' });
  }
}

const getPreference = () => preference;

export function useSoundEffectsPreference() {
  const current = useSyncExternalStore(subscribe, getPreference, getPreference);
  useEffect(loadPreference, []);
  return { ...current, setEnabled };
}

/** Use for app sound effects and bundled mascot clips so the Settings switch applies during playback. */
export function useAppAudioPlayer(source: AudioSource, options?: AudioPlayerOptions, volume = 1) {
  const { enabled } = useSoundEffectsPreference();
  const player = useAudioPlayer(source, options);
  useLayoutEffect(() => {
    player.muted = !enabled;
    if (enabled && volume !== 1) player.volume = volume;
  }, [enabled, player, volume]);
  return player;
}
