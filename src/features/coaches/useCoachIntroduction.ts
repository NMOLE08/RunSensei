import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useAppAudioPlayer, useSoundEffectsPreference } from '@/services/audio/useAppAudioPlayer';
import { CoachIntroductionCoordinator, type CoachId } from '@/domain/coachSelection';
import { coachDefinitions } from './mascotAssets';

function configure(player: VideoPlayer) {
  player.muted = true;
  player.audioMixingMode = 'duckOthers';
}

function updatePlayback(player: VideoPlayer, enabled: boolean, active: boolean) {
  player.muted = !enabled;
  player.timeUpdateEventInterval = active ? 0.1 : 0;
}

const playbackError = 'This introduction could not be played. You can skip it and continue.';

export function useCoachIntroduction(onCompleted: (coachId: CoachId) => void) {
  const moss = useVideoPlayer(coachDefinitions.moss.video, configure);
  const jett = useVideoPlayer(coachDefinitions.jett.video, configure);
  // Play Jett's original voice recording separately from the animated portrait.
  const voice = useAppAudioPlayer(require('../../../artifacts/jet/audio/jett-intro.mp3'));
  const players = useMemo(() => ({ moss, jett }), [moss, jett]);
  const coordinator = useMemo(() => new CoachIntroductionCoordinator(players), [players]);
  const [active, setActive] = useState<CoachId | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const completed = useRef(onCompleted);
  const voiceReady = useRef(false);
  const playbackId = useRef(0);
  const sound = useSoundEffectsPreference();

  useLayoutEffect(() => {
    completed.current = onCompleted;
  }, [onCompleted]);

  useLayoutEffect(() => {
    updatePlayback(moss, sound.enabled && active === 'moss', active === 'moss');
    updatePlayback(jett, false, active === 'jett');
    return () => {
      updatePlayback(moss, false, false);
      updatePlayback(jett, false, false);
    };
  }, [active, sound.enabled, moss, jett]);

  useEffect(() => {
    const subscription = jett.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying && voiceReady.current && coordinator.current === 'jett') voice.play();
      else voice.pause();
    });
    return () => {
      subscription.remove();
      voice.pause();
    };
  }, [coordinator, jett, voice]);

  const stop = useCallback(() => {
    setError(null);
    playbackId.current += 1;
    voiceReady.current = false;
    voice.pause();
    if (coordinator.stop()) {
      setActive(null);
      setProgress(0);
    }
  }, [coordinator, voice]);

  useFocusEffect(useCallback(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stop();
    });
    return () => {
      subscription.remove();
      stop();
    };
  }, [stop]));

  useEffect(() => {
    const subscriptions = (['moss', 'jett'] as const).flatMap((id) => {
      const player = players[id];
      return [
        player.addListener('timeUpdate', ({ currentTime }) => {
          if (coordinator.current === id && player.duration > 0) setProgress(currentTime / player.duration);
        }),
        player.addListener('playToEnd', () => {
          if (!coordinator.stop(id)) return;
          voice.pause();
          setActive(null);
          setProgress(1);
          completed.current(id);
        }),
        player.addListener('statusChange', ({ status }) => {
          if (status !== 'error' || !coordinator.stop(id)) return;
          voice.pause();
          setActive(null);
          setError(playbackError);
        }),
      ];
    });
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
    };
  }, [coordinator, players, voice]);

  function play(id: CoachId) {
    setProgress(0);
    const request = ++playbackId.current;
    voiceReady.current = false;
    voice.pause();
    const started = coordinator.play(id);
    if (started && id === 'jett') {
      void voice.seekTo(0).then(() => {
        if (request !== playbackId.current || coordinator.current !== 'jett') return;
        voiceReady.current = true;
        // The video may already be playing when the audio seek finishes.
        if (jett.playing) voice.play();
      }).catch(() => {
        if (request === playbackId.current && coordinator.current === 'jett') setError(playbackError);
      });
    }
    setActive(started ? id : null);
    setError(started ? null : playbackError);
  }

  return { players, active, progress, error, play, stop, sound };
}
