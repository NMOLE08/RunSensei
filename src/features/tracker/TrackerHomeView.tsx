import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ActivityDashboard } from './ActivityDashboard';
import type { WeeklyStats } from './weeklyStats';
import type { UnitSystem } from '@/domain/training/entities';
import { distanceUnit, formatTrackerDistance, formatTrackerPace, formatTrackerTime, paceUnit } from './trackerFormatting';
import { TortoRouteMap } from './TortoRouteMap';

export interface TrackerHomeViewProps {
  summary: WeeklyStats;
  summaryStatus: 'loading' | 'ready' | 'unavailable';
  units?: UnitSystem;
  mode: 'run' | 'walk';
  onModeChange: (mode: 'run' | 'walk') => void;
  onStart: () => void;
  starting: boolean;
  startError: string | null;
  onRetry: () => void;
  children?: ReactNode;
}

export function TrackerHomeView({ summary, summaryStatus, units = 'metric', ...props }: TrackerHomeViewProps) {
  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: '#FCFAF6' }}>
      <StatusBar style="dark" />
      <ActivityDashboard
        {...props}
        map={<TortoRouteMap light showUserLocation />}
        status={summaryStatus}
        distance={formatTrackerDistance(summary.distanceMeters, units)}
        unit={distanceUnit(units)}
        pace={formatTrackerPace(summary.averagePaceSecPerKm, units)}
        paceUnit={paceUnit(units)}
        runs={summary.runs}
        walks={summary.walks}
        activeTime={formatTrackerTime(summary.activeSeconds * 1000)}
        dailyMeters={summary.dailyMeters}
      />
    </SafeAreaView>
  );
}
