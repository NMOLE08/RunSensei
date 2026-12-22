import { finalizeHybridIncrements, hybridDistanceEdge } from '@/domain/tracking/hybridDistance';
import { acceptTrackPoint, breakTrackSegment, emptyTrack, type TrackPoint } from '@/domain/tracking/metrics';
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

test.each([[12, 15], [60, 100], [180, 450]])('counts the chord after a %s-second GPS outage live and at save', (seconds, meters) => {
  const start = fix(0, 0, null);
  const end = fix(meters, seconds, null);
  const state = acceptTrackPoint(emptyTrack(), start, start.timestampMs, 11).state;
  const recovered = acceptTrackPoint(state, end, end.timestampMs + 25000, 11);
  expect(recovered).toMatchObject({ reason: 'gap', accepted: true, distanceMethod: 'coordinate' });
  expect(recovered.state.distanceMeters).toBeCloseTo(meters, 5);
  expect(recovered.state.recent).toHaveLength(1);
  const next = fix(meters + 12, seconds + 4, null);
  const continued = acceptTrackPoint(recovered.state, next, next.timestampMs + 25000, 11);
  expect(continued.state.distanceMeters).toBeCloseTo(meters + 12, 5);
  const saved = finalizeHybridIncrements([
    { ...start, kind: 'anchor', segment: 0, distanceIncrementMeters: 0 },
    { ...end, kind: 'gap', segment: 0, distanceIncrementMeters: recovered.distanceIncrementMeters },
    { ...next, kind: 'movement', segment: 0, distanceIncrementMeters: continued.distanceIncrementMeters },
  ]);
  expect(saved.reduce((sum, increment) => sum + increment, 0)).toBeCloseTo(meters + 12, 5);
});

test('retains the trusted anchor when the first reconnect fix is inaccurate or impossible', () => {
  const start = fix(0, 0, null);
  const state = acceptTrackPoint(emptyTrack(), start, 0, 11).state;
  const poorFix = { ...fix(100, 60, null), accuracyMeters: 25 };
  const inaccurate = acceptTrackPoint(state, poorFix, poorFix.timestampMs, 11);
  expect(inaccurate).toMatchObject({ accepted: false, reason: 'accuracy' });
  const farFix = fix(4000, 61, null);
  const jump = acceptTrackPoint(inaccurate.state, farFix, farFix.timestampMs, 11);
  expect(jump).toMatchObject({ accepted: false, reason: 'jump' });
  expect(jump.state.lastPoint).toEqual(start);
  const goodFix = fix(110, 62, null);
  const recovered = acceptTrackPoint(jump.state, goodFix, goodFix.timestampMs, 11);
  expect(recovered.distanceIncrementMeters).toBeCloseTo(110, 5);
  expect(acceptTrackPoint(recovered.state, goodFix, goodFix.timestampMs, 11).accepted).toBe(false);
});

test('ignores drift during a dropout and does not bridge a manual pause', () => {
  const start = fix(0, 0, null);
  const state = acceptTrackPoint(emptyTrack(), start, 0, 11).state;
  const afterOutage = fix(5, 60, null);
  expect(hybridDistanceEdge(start, afterOutage, 60000, [afterOutage])).toMatchObject({ reason: 'gap', distanceIncrementMeters: 0 });
  const afterPause = fix(100, 60, null);
  expect(acceptTrackPoint(breakTrackSegment(state), afterPause, afterPause.timestampMs, 11))
    .toMatchObject({ reason: 'first', distanceIncrementMeters: 0 });
  expect(finalizeHybridIncrements([
    { ...start, kind: 'anchor', segment: 0, distanceIncrementMeters: 0 },
    { ...afterPause, kind: 'anchor', segment: 1, distanceIncrementMeters: 0 },
  ])).toEqual([0, 0]);
});

test('uses the receiver clock to distinguish a time correction from signal loss', () => {
  const start = fix(0, 0, 3);
  const state = acceptTrackPoint(emptyTrack(), start, 0, 11).state;
  const end = { ...fix(3, 1, 3), timestampMs: 61000 };
  expect(acceptTrackPoint(state, end, end.timestampMs, 11)).toMatchObject({ reason: 'accepted', distanceIncrementMeters: 3 });
  expect(acceptTrackPoint(state, { ...end, elapsedRealtimeMs: start.elapsedRealtimeMs }, end.timestampMs, 11))
    .toMatchObject({ accepted: false, reason: 'out_of_order' });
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
