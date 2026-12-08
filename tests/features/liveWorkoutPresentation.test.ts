import type { ReactElement, ReactNode } from 'react';
import { LiveWorkoutControls, LiveWorkoutDashboard, type LiveWorkoutDashboardProps } from '@/features/execution/LiveWorkoutDashboard';
import type { CompletedKmSplit, LiveRunMetrics } from '@/domain/tracking/liveRunMetrics';
import { currentPaceAvailable, currentSplitPaceSecondsPerKm, dashboardRecordingCopy, formatActiveTime, formatPace, gpsQualityCopy, recentCompletedSplits, splitBarHeightPercent, unavailablePaceCopy } from '@/features/execution/liveWorkoutPresentation';

function split(kilometre: number, paceSecPerKm: number): CompletedKmSplit {
  return { id: `split-${kilometre}`, kilometre, crossingActiveMs: kilometre * 300000, durationMs: paceSecPerKm * 1000, paceSecPerKm, gpsCoverage: 'continuous', metricVersion: 3, splitVersion: 1 };
}

function metrics(overrides: Partial<LiveRunMetrics> = {}): LiveRunMetrics {
  return {
    sessionId: 'session-1', ownerId: 'owner-1', metricVersion: 3,
    observedAtMs: 1_000, activeElapsedMs: 300_000, distanceMeters: 1_000,
    averagePaceSecPerKm: 300, rollingPaceSecPerKm: 295,
    completedKmSplits: [],
    currentPartialKm: { kilometre: 2, distanceMeters: 500, activeElapsedMs: 150_000, gpsCoverage: 'continuous' },
    gpsQuality: { state: 'reliable', reasonCodes: [], lastReceivedTimestampMs: 1_000, lastAcceptedTimestampMs: 1_000, accuracyMeters: 8 },
    recordingState: 'recording', lastAcceptedLocationTimestampMs: 1_000, guidedPhase: null,
    refreshHealth: { status: 'current', lastAttemptMs: 1_000, lastSuccessMs: 1_000, snapshotCheckpointAtMs: 1_000, snapshotAgeMs: 0, errorStage: null, errorCode: null },
    ...overrides,
  };
}


function elements(node: ReactNode): ReactElement<Record<string, unknown> & { children?: ReactNode }>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  return [element, ...elements(element.props.children)];
}

// Inspect the memoized component's element tree, as other feature tests do.
const renderDashboard = (LiveWorkoutDashboard as unknown as { type: (props: LiveWorkoutDashboardProps) => ReactElement }).type;

describe('live workout presentation', () => {
  it('formats active time and preserves unavailable pace as a dash', () => {
    expect(formatActiveTime(3723000)).toBe('01:02:03');
    expect(formatPace(null)).toBe('—');
    expect(formatPace(367)).toBe('6:07');
  });

  it('uses the five most recent persisted kilometre splits', () => {
    const values = Array.from({ length: 7 }, (_, index) => split(index + 1, 300 + index));
    expect(recentCompletedSplits(values)?.map(item => item.kilometre)).toEqual([3, 4, 5, 6, 7]);
    expect(recentCompletedSplits([])).toEqual([]);
    expect(recentCompletedSplits(null)).toBeNull();
  });

  it('scales bars deterministically with faster paces taller and one split neutral', () => {
    const visible = [split(1, 360), split(2, 300), split(3, 330)];
    expect(splitBarHeightPercent(visible[1]!, visible)).toBe(100);
    expect(splitBarHeightPercent(visible[0]!, visible)).toBeCloseTo(83.3333, 3);
    expect(splitBarHeightPercent(split(1, 300), [split(1, 300)])).toBe(100);
    expect(splitBarHeightPercent(split(2, 301), [split(1, 300), split(2, 301)])).toBeCloseTo(99.667, 2);
  });

  it('uses user-facing GPS quality copy and does not show stale rolling pace', () => {
    expect(gpsQualityCopy('degraded', false)).toBe('GPS signal is limited');
    expect(gpsQualityCopy('reliable', true)).toBe('Timer only · GPS distance is unavailable');
    const metrics = { recordingState: 'recording', gpsQuality: { state: 'stale' }, rollingPaceSecPerKm: 300 } as never;
    expect(currentPaceAvailable(metrics)).toBe(false);
    expect(currentPaceAvailable({ ...metrics, gpsQuality: { state: 'reliable' } })).toBe(true);
  });

  it('keeps paused, resuming, and interrupted states distinct from GPS loss', () => {
    const base = { recordingState: 'recording', gpsQuality: { state: 'reliable' } } as never;
    expect(dashboardRecordingCopy({ ...base, recordingState: 'paused' }, null, false)).toEqual({ status: 'Paused', quality: 'GPS paused with workout' });
    expect(dashboardRecordingCopy(base, 'resuming', false)).toEqual({ status: 'Resuming safely', quality: 'Confirming GPS recording' });
    expect(dashboardRecordingCopy({ ...base, recordingState: 'interrupted' }, null, false)).toEqual({ status: 'Recording needs review', quality: 'Recovery required' });
  });

  it('uses terminal states and pending actions instead of optimistic recording copy', () => {
    const base = { recordingState: 'paused', gpsQuality: { state: 'reliable' } } as never;
    expect(dashboardRecordingCopy(base, 'resuming', false).status).toBe('Resuming safely');
    expect(dashboardRecordingCopy(base, 'finishing', false).status).toBe('Saving workout');
    expect(dashboardRecordingCopy({ ...base, recordingState: 'saved' }, null, false).status).toBe('Workout saved');
    expect(dashboardRecordingCopy({ ...base, recordingState: 'cancelled' }, null, false).status).toBe('Workout discarded');
    expect(dashboardRecordingCopy({ ...base, recordingState: 'error' }, null, false).status).toBe('Recording needs review');
  });

  it('distinguishes a stale saved checkpoint from GPS signal quality', () => {
    const base = { recordingState: 'recording', gpsQuality: { state: 'reliable' }, refreshHealth: { status: 'failed' } } as never;
    expect(dashboardRecordingCopy(base, null, false)).toEqual({ status: 'Recording', quality: 'Saved GPS progress is stale; pace is unavailable' });
    expect(dashboardRecordingCopy({ ...base, refreshHealth: { status: 'recovering' } }, null, false)).toEqual({ status: 'Recording', quality: 'Refreshing saved GPS progress; pace remains unavailable' });
    expect(dashboardRecordingCopy({ ...base, refreshHealth: { status: 'recovered' } }, null, false)).toEqual({ status: 'Recording', quality: 'Saved GPS progress refreshed' });
  });

  it('derives the unfinished kilometre pace only from continuous current-split evidence', () => {
    expect(currentSplitPaceSecondsPerKm(metrics())).toBe(300);
    expect(currentSplitPaceSecondsPerKm(metrics({ currentPartialKm: { kilometre: 2, distanceMeters: 4, activeElapsedMs: 1_200, gpsCoverage: 'continuous' } }))).toBeNull();
    expect(currentSplitPaceSecondsPerKm(metrics({ currentPartialKm: { kilometre: 2, distanceMeters: 500, activeElapsedMs: 150_000, gpsCoverage: 'gaps' } }))).toBeNull();
    expect(currentSplitPaceSecondsPerKm(metrics({ recordingState: 'paused' }))).toBeNull();
  });

  it('suppresses both rolling and current-split pace while saved evidence is stale or recovering', () => {
    for (const status of ['failed', 'stale', 'recovering'] as const) {
      const value = metrics({ refreshHealth: { ...metrics().refreshHealth, status } });
      expect(currentPaceAvailable(value)).toBe(false);
      expect(currentSplitPaceSecondsPerKm(value)).toBeNull();
      expect(unavailablePaceCopy(value, false)).toContain(status === 'recovering' ? 'Refreshing' : 'Waiting');
    }
  });

  it('does not fabricate GPS pace for a timer-only workout', () => {
    const value = metrics({ distanceMeters: null, averagePaceSecPerKm: null, rollingPaceSecPerKm: null, currentPartialKm: null, gpsQuality: { ...metrics().gpsQuality, state: 'unavailable' } });
    expect(currentPaceAvailable(value)).toBe(false);
    expect(currentSplitPaceSecondsPerKm(value)).toBeNull();
    expect(unavailablePaceCopy(value, true)).toBe('GPS distance is unavailable');
  });

  it('keeps average pace prominent and renders active time and distance once', () => {
    for (const recordingState of ['recording', 'paused'] as const) {
      const value = metrics({ recordingState, activeElapsedMs: 600_000, distanceMeters: 2_000, averagePaceSecPerKm: 300, rollingPaceSecPerKm: 240 });
      const rendered = elements(renderDashboard({ metrics: value, timerOnly: false, operation: null, showControls: false }));
      const labels = rendered.map(element => element.props.accessibilityLabel);
      const text = rendered.map(element => element.props.children);
      expect(labels).toContain('Average pace 5:00 min/km');
      expect(labels).toContain('Active time: 10:00. Excludes pauses.');
      expect(labels).toContain('Distance: 2.00 km');
      expect(text.filter(value => value === 'ACTIVE TIME')).toHaveLength(1);
      expect(text.filter(value => value === 'AVERAGE PACE')).toHaveLength(1);
      expect(text.filter(value => value === 'DISTANCE')).toHaveLength(1);
      expect(text).not.toContain('4:00');
      if (recordingState === 'paused') expect(text).toContain('GPS paused with workout');
    }
  });

  it('keeps the average pace label when unavailable or timer-only instead of substituting time', () => {
    for (const timerOnly of [false, true]) {
      const value = metrics({ activeElapsedMs: 600_000, averagePaceSecPerKm: timerOnly ? 300 : null });
      const rendered = elements(renderDashboard({ metrics: value, timerOnly, operation: null }));
      expect(rendered.map(element => element.props.accessibilityLabel)).toContain('Average pace — min/km');
      expect(rendered.map(element => element.props.children)).toContain('AVERAGE PACE');
      expect(rendered.map(element => element.props.accessibilityLabel)).toContain('Active time: 10:00. Excludes pauses.');
    }
  });

  it('keeps Pause for recording and Resume plus Finish for a paused workout', () => {
    const onPause = jest.fn();
    const onResume = jest.fn();
    const onFinish = jest.fn();
    const recording = elements(LiveWorkoutControls({ metrics: metrics(), operation: null, onPause, onResume, onFinish }));
    const paused = elements(LiveWorkoutControls({ metrics: metrics({ recordingState: 'paused' }), operation: null, onPause, onResume, onFinish }));
    expect(recording.filter(element => element.props.label).map(element => element.props.label)).toEqual(['Pause']);
    expect(paused.filter(element => element.props.label).map(element => element.props.label)).toEqual(['Resume', 'Finish']);
    expect(recording.find(element => element.props.label === 'Pause')?.props.onPress).toBe(onPause);
    expect(paused.find(element => element.props.label === 'Resume')?.props.onPress).toBe(onResume);
    expect(paused.find(element => element.props.label === 'Finish')?.props.onPress).toBe(onFinish);
  });

});
