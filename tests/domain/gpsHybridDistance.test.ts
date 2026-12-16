import { finalizeHybridIncrements, hybridDistanceEdge } from '@/domain/tracking/hybridDistance';
import { acceptTrackPoint, emptyTrack, type TrackPoint } from '@/domain/tracking/metrics';
import type { RecordedDistanceSample } from '@/domain/tracking/distanceCalibration';

function fix(east: number, seconds: number, speed: number | null): TrackPoint {
  return {
    latitude: 0, longitude: east / 6378137 * 180 / Math.PI,
    timestampMs: seconds * 1000, elapsedRealtimeMs: 100000 + seconds * 1000,
    accuracyMeters: 3, speedMetersPerSecond: speed, speedAccuracyMetersPerSecond: 0.2,
  };
}

test.each([1.2, 3])('straight %s m/s trace with 10%% receiver under-read uses coordinate distance', speed => {
  let state = emptyTrack();
  const samples: RecordedDistanceSample[] = [];
  for (let second = 0; second <= 240; second++) {
    const point = fix(speed * second, second, 0.9 * speed);
    const result = acceptTrackPoint(state, point, point.timestampMs, 11);
    state = result.state;
    expect(result.accepted).toBe(true);
    samples.push({ ...point, segment: 0, kind: second ? 'movement' : 'anchor', distanceIncrementMeters: result.distanceIncrementMeters });
  }
  expect(Math.abs(state.distanceMeters - speed * 240)).toBeLessThan(2);
  const saved = finalizeHybridIncrements(samples).reduce((sum, distance) => sum + distance, 0);
  expect(Math.abs(saved - speed * 240)).toBeLessThan(2);
});

test('short clock gap counts its measured chord only when receiver speed corroborates it', () => {
  const start = fix(0, 0, 0.7);
  const end = fix(15, 12, 1.8);
  const edge = hybridDistanceEdge(start, end, 12000, [end]);
  expect(edge.distanceMethod).toBe('coordinate');
  expect(edge.distanceIncrementMeters).toBeCloseTo(15, 5);
  expect(hybridDistanceEdge(start, { ...end, speedAccuracyMetersPerSecond: 5 }, 12000, [end]).reason).toBe('gap');
  const afterPause: RecordedDistanceSample[] = [
    { ...start, kind: 'anchor', segment: 0, distanceIncrementMeters: 0 },
    { ...end, kind: 'anchor', segment: 1, distanceIncrementMeters: 0 },
  ];
  expect(finalizeHybridIncrements(afterPause)).toEqual([0, 0]);
});

test('an isolated location jump while stationary earns no distance on either leg', () => {
  let state = emptyTrack();
  for (let second = 0; second < 30; second++) {
    const point = fix(second === 15 ? 50 : 0, second, 0);
    const result = acceptTrackPoint(state, point, point.timestampMs, 11);
    if (second === 15) expect(result.reason).toBe('jump');
    state = result.state;
  }
  expect(state.distanceMeters).toBe(0);
});
