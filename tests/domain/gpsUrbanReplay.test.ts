import { acceptTrackPoint, breakTrackSegment, emptyTrack, type TrackPoint } from '@/domain/tracking/metrics';
import type { TrackingMetricVersion } from '@/domain/tracking/session';

const metersToDegrees = 180 / (Math.PI * 6371000);
const originLatitude = 18.52;
const originLongitude = 73.85;
const course = [[0, 0], [250, 0], [250, 150], [400, 150], [400, 50], [550, 50], [550, 200], [600, 200]];
const courseLengthMeters = 1000;
const runningSpeed = 2.5;

function positionAt(distanceMeters: number) {
  for (let i = 1; i < course.length; i += 1) {
    const [x, y] = course[i - 1]!;
    const [endX, endY] = course[i]!;
    const length = Math.hypot(endX - x, endY - y);
    if (distanceMeters <= length) {
      const fraction = distanceMeters / length;
      return [x + fraction * (endX - x), y + fraction * (endY - y)] as const;
    }
    distanceMeters -= length;
  }
  throw new Error('GPS replay position exceeds the course length');
}

function point(x: number, y: number, seconds: number, speedMetersPerSecond: number | null, accuracyMeters: number): TrackPoint {
  return {
    latitude: originLatitude + y * metersToDegrees,
    longitude: originLongitude + x * metersToDegrees / Math.cos(originLatitude * Math.PI / 180),
    timestampMs: seconds * 1000,
    speedMetersPerSecond,
    accuracyMeters,
  };
}

function route({ jitter = false, missingFixes = 0, speedNoise = false, seed }: {
  jitter?: boolean;
  missingFixes?: number;
  speedNoise?: boolean;
  seed?: number;
} = {}): TrackPoint[] {
  const points: TrackPoint[] = [];
  const phase = (seed ?? 0) * 0.617;
  const urbanJitter = seed === undefined ? 2.7 : 1.5 + 0.75 * (seed % 4);
  for (let seconds = 0; seconds <= courseLengthMeters / runningSpeed; seconds += 1) {
    const distance = seconds * runningSpeed;
    const urbanCanyon = distance >= 250 && distance < 800;
    if (urbanCanyon && (seconds + (seed ?? 0)) % 24 < missingFixes) continue;
    const [x, y] = positionAt(distance);
    const amplitude = jitter ? (urbanCanyon ? urbanJitter : 0.4) : 0;
    const speed = runningSpeed + (speedNoise ? 0.35 * Math.sin(seconds * 1.7) : 0);
    points.push(point(x + amplitude * Math.sin(seconds * 1.9 + phase), y + amplitude * Math.cos(seconds * 1.56 + phase),
      seconds, speed, urbanCanyon ? 14 : 6));
  }
  return points;
}

function record(points: TrackPoint[], version: TrackingMetricVersion) {
  return points.reduce((state, sample) => acceptTrackPoint(state, sample, sample.timestampMs, version).state, emptyTrack());
}

describe('1 km GPS replay with open sections and narrow streets', () => {
  test.each([
    ['clean', {}, 1],
    ['urban jitter', { jitter: true }, 30],
    ['urban jitter and repeated eight-second blocks of missing fixes', { jitter: true, missingFixes: 8 }, 50],
    ['urban jitter and imperfect speed reports', { jitter: true, speedNoise: true }, 35],
  ] as const)('records %s within the expected distance tolerance', (_name, options, toleranceMeters) => {
    const error = Math.abs(record(route(options), 6).distanceMeters - courseLengthMeters);
    expect(error).toBeLessThan(toleranceMeters);
  });

  test('reduces mean and worst-case error across 24 jitter and dropout patterns', () => {
    const traces = Array.from({ length: 24 }, (_, seed) => route({ jitter: true, missingFixes: 8, seed }));
    const absoluteErrors = (version: TrackingMetricVersion) =>
      traces.map(samples => Math.abs(record(samples, version).distanceMeters - courseLengthMeters));
    const before = absoluteErrors(5);
    const after = absoluteErrors(6);
    const sum = (errors: number[]) => errors.reduce((total, error) => total + error, 0);
    expect(sum(after)).toBeLessThan(sum(before) / 2);
    expect(Math.max(...after)).toBeLessThan(Math.max(...before));
  });

  test('retains coordinate-only processing when the entire route lacks speed', () => {
    const points = route({ jitter: true }).map(sample => ({ ...sample, speedMetersPerSecond: null }));
    expect(record(points, 6)).toEqual(record(points, 5));
  });

  test('retains good coordinate distance if speed consistently reads slightly high', () => {
    const points = route().map(sample => ({ ...sample, speedMetersPerSecond: runningSpeed + 0.4 }));
    expect(record(points, 6).distanceMeters).toBeCloseTo(courseLengthMeters, 0);
  });

  test('keeps stationary jitter, repeated coordinates, pauses and long outages from earning distance', () => {
    const stationary = Array.from({ length: 401 }, (_, i) => point(4 * Math.sin(i * 2.1), 4 * Math.cos(i * 1.3), i, 0, 14));
    expect(record(stationary, 6).distanceMeters).toBe(0);
    expect(record([point(0, 0, 0, 2.5, 14), point(0, 0, 1, 2.5, 14)], 6).distanceMeters).toBe(0);
    const anchor = record([point(0, 0, 0, 2.5, 14)], 6);
    expect(acceptTrackPoint(anchor, point(75, 0, 40, 2.5, 14), 40000, 6).distanceIncrementMeters).toBe(0);
    expect(acceptTrackPoint(breakTrackSegment(anchor), point(20, 0, 8, 2.5, 14), 8000, 6).distanceIncrementMeters).toBe(0);
  });

  test('requires coordinates and speed to agree before recovering a short outage', () => {
    const initial = point(0, 0, 0, 2.5, 14);
    for (const sample of [point(0, 0, 8, 2.5, 14), point(15, 0, 8, 2.5, 14), point(20, 0, 8, 0.6, 14)]) {
      expect(record([initial, sample], 6).distanceMeters).toBe(0);
    }
  });

  test('limits low-speed stationary drift while preserving slow walking', () => {
    const scatter = Array.from({ length: 401 }, (_, i) => point(3 * Math.sin(i * 1.9), 3 * Math.cos(i * 1.56), i, 0.6 + 0.25 * Math.sin(i * 0.9), 14));
    const walking = Array.from({ length: 41 }, (_, i) => point(i * 0.65, 0, i, 0.65, 14));
    expect(record(scatter, 6).distanceMeters).toBeLessThan(40);
    expect(record(walking, 6).distanceMeters).toBeCloseTo(26, 2);
  });
});
