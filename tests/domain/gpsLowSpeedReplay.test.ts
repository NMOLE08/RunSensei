import { acceptTrackPoint, emptyTrack, type TrackPoint } from '@/domain/tracking/metrics';

const ROUTE_METERS = 1_000;
const METERS_PER_DEGREE = 111_319.49;
const ACCURACY_METERS = 5;
const METRIC_VERSION = 9;
const PROCESSING_DELAY_MS = 60_000;
const START_TIME_MS = Date.UTC(2026, 0, 1);
const FIX_INTERVAL_MS = 1_000;

const ROUTES: readonly { name: string; speedMetersPerSecond: number }[] = [
  { name: 'walking', speedMetersPerSecond: 1.25 },
  { name: 'running', speedMetersPerSecond: 2.5 },
];

describe('GPS low-speed replay', () => {
  it.each(ROUTES)(
    'keeps the $name route within 12 m without trusting the low-speed middle segment',
    ({ speedMetersPerSecond }) => {
      let state = emptyTrack();
      const totalSeconds = Math.ceil(ROUTE_METERS / speedMetersPerSecond);

      for (let second = 0; second <= totalSeconds; second += 1) {
        const traveledMeters = Math.min(second * speedMetersPerSecond, ROUTE_METERS);
        const routeFraction = traveledMeters / ROUTE_METERS;
        const isMiddleSegment = routeFraction >= 0.4 && routeFraction <= 0.6;
        const point: TrackPoint = {
          latitude: 0,
          longitude: traveledMeters / METERS_PER_DEGREE,
          accuracyMeters: ACCURACY_METERS,
          speedMetersPerSecond: isMiddleSegment ? 0.8 : speedMetersPerSecond,
          speedAccuracyMetersPerSecond: isMiddleSegment ? 0.9 : 0.2,
          timestampMs: START_TIME_MS + second * FIX_INTERVAL_MS,
        };

        state = acceptTrackPoint(
          state,
          point,
          point.timestampMs + PROCESSING_DELAY_MS,
          METRIC_VERSION,
        ).state;
      }

      expect(Math.abs(state.distanceMeters - ROUTE_METERS)).toBeLessThanOrEqual(12);
    },
  );

  it('does not create synthetic distance for a stationary jitter trace', () => {
    let state = emptyTrack();
    const jitterMeters = 0.5;

    for (let second = 0; second < 60; second += 1) {
      const point: TrackPoint = {
        latitude: (Math.sin(second) * jitterMeters) / METERS_PER_DEGREE,
        longitude: (Math.cos(second) * jitterMeters) / METERS_PER_DEGREE,
        accuracyMeters: ACCURACY_METERS,
        speedMetersPerSecond: 0.8,
        speedAccuracyMetersPerSecond: 0.9,
        timestampMs: START_TIME_MS + second * FIX_INTERVAL_MS,
      };

      state = acceptTrackPoint(
        state,
        point,
        point.timestampMs + PROCESSING_DELAY_MS,
        METRIC_VERSION,
      ).state;
    }

    expect(state.distanceMeters).toBeLessThanOrEqual(1e-9);
  });
});
