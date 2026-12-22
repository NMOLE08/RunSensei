import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useSoundEffectsPreference } from '@/services/audio/useAppAudioPlayer';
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
  const players = useMemo(() => ({ moss, jett }), [moss, jett]);
  const coordinator = useMemo(() => new CoachIntroductionCoordinator(players), [players]);
  const [active, setActive] = useState<CoachId | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const completed = useRef(onCompleted);
  const { enabled } = useSoundEffectsPreference();

  useLayoutEffect(() => {
    completed.current = onCompleted;
  }, [onCompleted]);

  useLayoutEffect(() => {
    updatePlayback(moss, enabled, active === 'moss');
    updatePlayback(jett, enabled, active === 'jett');
    return () => {
      updatePlayback(moss, false, false);
      updatePlayback(jett, false, false);
    };
  }, [active, enabled, moss, jett]);

  const stop = useCallback(() => {
    setError(null);
    if (coordinator.stop()) {
      setActive(null);
      setProgress(0);
    }
  }, [coordinator]);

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
          setActive(null);
          setProgress(1);
          completed.current(id);
        }),
        player.addListener('statusChange', ({ status }) => {
          if (status !== 'error' || !coordinator.stop(id)) return;
          setActive(null);
          setError(playbackError);
        }),
      ];
    });
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
    };
  }, [coordinator, players]);

  function play(id: CoachId) {
    setProgress(0);
    const started = coordinator.play(id);
    setActive(started ? id : null);
    setError(started ? null : playbackError);
  }

  return { players, active, progress, error, play, stop };
}
