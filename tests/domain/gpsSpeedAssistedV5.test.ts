import { acceptTrackPoint, breakTrackSegment, emptyTrack, livePaceSecondsPerKm, type TrackPoint } from '@/domain/tracking/metrics';
import type { TrackingMetricVersion } from '@/domain/tracking/session';

const point = (x: number, y: number, timestampMs: number, speedMetersPerSecond: number | null = 1, accuracyMeters = 10): TrackPoint => ({
  latitude: y / 6371000 * 180 / Math.PI, longitude: x / 6371000 * 180 / Math.PI,
  timestampMs, accuracyMeters, speedMetersPerSecond,
});
function record(points: TrackPoint[], version: TrackingMetricVersion = 5) {
  return points.reduce((state, p) => acceptTrackPoint(state, p, p.timestampMs, version).state, emptyTrack());
}
const straight = Array.from({ length: 121 }, (_, i) => point(i, 0, i * 1000));

describe('GPS speed-assisted metric v5', () => {
  test('counts short slow steps below the 28 metre accuracy floor', () => {
    expect(record(straight.slice(0, 21)).distanceMeters).toBeCloseTo(20, 5);
    expect(record(straight.slice(0, 21), 3).distanceMeters).toBe(0);
    expect(record(straight).distanceMeters).toBeCloseTo(120, 5);
    expect(record(straight, 3).distanceMeters).toBeCloseTo(116, 5);
  });
  test('follows a small circle and a U-turn using successive chords', () => {
    const circle = Array.from({ length: 91 }, (_, i) => point(10 * Math.cos(i * Math.PI / 45), 10 * Math.sin(i * Math.PI / 45), i * 1000, 2 * Math.PI * 10 / 90));
    const uturn = Array.from({ length: 81 }, (_, i) => point(i <= 40 ? i : 80 - i, 0, i * 1000));
    expect(record(circle).distanceMeters).toBeCloseTo(62.819094640, 5);
    expect(record(circle, 3).distanceMeters).toBe(0);
    expect(record(uturn).distanceMeters).toBeCloseTo(80, 5);
    expect(record(uturn, 3).distanceMeters).toBeCloseTo(58, 5);
  });
  test.each([0, 0.49])('six minutes of stationary scatter with speed %s adds no distance', speed => {
    const scatter = Array.from({ length: 361 }, (_, i) => point(4 * Math.sin(i * 2.1), 4 * Math.cos(i * 1.3), i * 1000, speed));
    const state = record(scatter);
    expect(state.distanceMeters).toBe(0);
    expect(state.lastPoint?.timestampMs).toBe(360000);
    expect(state.recent).toHaveLength(31);
    expect(livePaceSecondsPerKm(state)).toBeNull();
  });
  test('reports native speed eligibility for diagnostics, including stationary anchors', () => {
    const state = record([point(0, 0, 0, 0)]);
    expect(acceptTrackPoint(state, point(1, 0, 1000, 0), 1000, 5).distanceMethod).toBe('native_speed');
    expect(acceptTrackPoint(state, point(1, 0, 1000, null), 1000, 5).distanceMethod).not.toBe('native_speed');
  });
  test('bounds coordinate noise by trapezoidal native speed and does not bank start/stop transitions', () => {
    expect(record([point(0, 0, 0, 1), point(8, 0, 1000, 3)]).distanceMeters).toBe(2);
    expect(record([point(0, 0, 0, 0), point(8, 0, 1000, 1), point(16, 0, 2000, 0), point(17, 0, 3000, 1), point(18, 0, 4000, 1)]).distanceMeters).toBeCloseTo(1, 5);
  });
  test.each([undefined, null, -1, NaN, Infinity, 12.1])('speed %s falls back exactly to v3', speed => {
    const trace = straight.map(p => ({ ...p, speedMetersPerSecond: speed }));
    expect(record(trace)).toEqual(record(trace, 3));
  });
  test('sparse and poor-accuracy fixes fall back exactly to v3', () => {
    for (const trace of [straight.map(p => ({ ...p, timestampMs: p.timestampMs * 6 })), straight.map(p => ({ ...p, accuracyMeters: 21 }))]) expect(record(trace)).toEqual(record(trace, 3));
  });
  test('rejects a bad fix without counting its jump or returning leg', () => {
    const first = record([point(0, 0, 0), point(1, 0, 1000)]);
    const bad = acceptTrackPoint(first, point(1000, 0, 2000), 2000, 5);
    expect(bad.reason).toBe('jump');
    const returned = acceptTrackPoint(bad.state, point(3, 0, 3000), 3000, 5);
    expect(returned.state.distanceMeters).toBeCloseTo(1, 5);
    expect(returned.distanceIncrementMeters).toBe(0);
    expect(returned.reason).toBe('gap');
    expect(returned.state.recent).toHaveLength(1);
    let recovered = returned.state;
    for (let i = 1; i <= 20; i += 1) recovered = acceptTrackPoint(recovered, point(3 + i, 0, 3000 + i * 1000), 3000 + i * 1000, 5).state;
    expect(recovered.distanceMeters).toBeCloseTo(21, 5);
  });
  test('reanchors after fallback jitter before resuming native speed, without banking the old chord', () => {
    const initial = record([point(0, 0, 0)]);
    const missingSpeed = acceptTrackPoint(initial, point(1, 0, 1000, null), 1000, 5);
    expect(missingSpeed.reason).toBe('jitter');
    const anchor = acceptTrackPoint(missingSpeed.state, point(2, 0, 2000), 2000, 5);
    expect(anchor.distanceIncrementMeters).toBe(0);
    expect(anchor.reason).toBe('gap');
    expect(acceptTrackPoint(anchor.state, point(3, 0, 3000), 3000, 5).distanceIncrementMeters).toBeCloseTo(1, 5);
  });
  test('gaps and explicit pause boundaries start fresh anchors', () => {
    const state = record([point(0, 0, 0), point(1, 0, 1000)]);
    for (const [base, timestamp] of [[state, 40000], [breakTrackSegment(state), 2000]] as const) {
      const anchor = acceptTrackPoint(base, point(100, 0, timestamp), timestamp, 5);
      expect(anchor.distanceIncrementMeters).toBe(0);
      expect(anchor.state.recent).toHaveLength(1);
      expect(acceptTrackPoint(anchor.state, point(101, 0, timestamp + 1000), timestamp + 1000, 5).state.distanceMeters).toBeCloseTo(2, 5);
    }
  });
  test('rejects duplicate, out-of-order, invalid coordinates and invalid accuracy', () => {
    const state = record([point(0, 0, 1000)]);
    for (const p of [point(1, 0, 1000), point(1, 0, 0)]) expect(acceptTrackPoint(state, p, 1000, 5).reason).toBe('out_of_order');
    expect(acceptTrackPoint(state, { ...point(1, 0, 2000), latitude: 91 }, 2000, 5).reason).toBe('invalid');
    expect(acceptTrackPoint(state, point(1, 0, 2000, 1, 51), 2000, 5).reason).toBe('accuracy');
  });
  test.each([1, 2, 3] as const)('historical v%s ignores the additive speed field exactly', version => {
    const withoutSpeed = straight.map(({ speedMetersPerSecond: _speed, ...p }) => p);
    expect(record(straight, version)).toEqual({ ...record(withoutSpeed, version), lastPoint: record(straight, version).lastPoint });
    expect(record(straight, version).distanceMeters).toBeCloseTo(version === 1 ? 111 : 116, 5);
  });
});
