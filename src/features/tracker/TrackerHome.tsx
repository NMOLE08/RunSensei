import { useRef, useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from 'react-native';
import { Text } from '@/design/Text';
import { useTrackerHistory } from './useTrackerHistory';
import { PendingResearchCheckinCard } from './PendingResearchCheckinCard';
import { weeklyStats } from './weeklyStats';
import { TrackerHomeView } from './TrackerHomeView';
import { useTrackerUnits } from './useTrackerUnits';
import { recoverTracker, startTracker } from '@/application/workoutTracker';

export function TrackerHome() {
  const router = useRouter();
  const history = useTrackerHistory();
  const startingRef = useRef(false);
  const [mode, setMode] = useState<'run' | 'walk'>('run');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const { units, status: unitStatus } = useTrackerUnits();

  const start = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    setStartError(null);
    try {
      if (!await recoverTracker()) await startTracker({ mode, timerOnly: false });
      if (!await recoverTracker()) throw new Error('The workout could not be opened. Please try again.');
      router.push('/run?direct=1' as Href);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : 'The workout could not start. Please try again.');
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  };

  return <TrackerHomeView
    summary={weeklyStats(history.items)}
    summaryStatus={history.status}
    units={units}
    mode={mode}
    onModeChange={(value) => { setMode(value); setStartError(null); }}
    onStart={() => { void start(); }}
    starting={starting}
    startError={startError}
    onRetry={history.reload}
  >
    {history.cloudUnavailable && (
      <Pressable accessibilityRole="button" onPress={history.reload} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: '#70675F', fontSize: 13 }}>Only activities saved on this phone are shown.</Text>
        <Text style={{ color: '#B83B08', fontWeight: '600' }}>Retry sync</Text>
      </Pressable>
    )}
    {unitStatus === 'unavailable' && <Text style={{ color: '#70675F', fontSize: 13 }}>Unit preference could not be refreshed. Showing the current units.</Text>}
    {history.status === 'ready' && history.pendingCheckins.map(item => <PendingResearchCheckinCard key={`${item.activityId}:${item.assignmentId}`} checkin={item} />)}
  </TrackerHomeView>;
}
