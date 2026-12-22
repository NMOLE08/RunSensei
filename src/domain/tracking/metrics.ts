import { GPS_RECONNECTION_INTERVAL_MS, hybridDistanceEdge, hybridWindow } from './hybridDistance.ts';
import type { TrackingMetricVersion } from './session';
import { gnssDistanceEdge, gnssElapsedMs } from './gnssDistance.ts';
import { wgs84Distance } from './wgs84.ts';
import { coordinateDistanceEdge, smoothCoordinateFix } from './coordinateDistance.ts';

/** GPS processing thresholds are engineering filters, not training policy. */
export const GPS_FILTER = {
  maxAccuracyMeters: 50,
  preferredAccuracyMeters: 20,
  maxGapMs: 30000,
  minDisplacementMeters: 5,
  maxSpeedMetersPerSecond: 12,
  smoothingWindowMs: 30000,
  futureTimestampToleranceMs: 5000,
  displacementConfidenceMultiplier: 2,
} as const;
/** Native speed is trusted only across short, accurate successive fixes. */
export const GPS_SPEED_FILTER = { maxIntervalMs: 5000, maxAccuracyMeters: 20, minMovingSpeedMetersPerSecond: 0.5 } as const;
const STEADY_SPEED_FILTER = {
  minSpeedMetersPerSecond: 0.8,
  maxSpeedChangeMetersPerSecond: 0.5,
  minShortSpeedDisagreementMetersPerSecond: 0.5,
  minShortChordRatio: 0.25,
  maxBridgeIntervalMs: 10000,
  bridgeDisagreementRatio: 0.2,
} as const;
export interface TrackPoint {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  timestampMs: number;
  speedMetersPerSecond?: number | null;
  speedAccuracyMetersPerSecond?: number | null;
  elapsedRealtimeMs?: number | null;
}
export interface TrackState {
  distanceMeters: number;
  /** Last distance anchor. Jitter rejection deliberately does not move it. */
  lastPoint: TrackPoint | null;
  /** Last valid, in-order observation. This determines delivery continuity, not distance. */
  lastValidObservationTimestampMs: number | null;
  recent: { timestampMs: number; distanceMeters: number }[];
  acceptedPoints: number;
  rejectedPoints: number;
  coordinateWindow?: readonly TrackPoint[];
}
export type PointResult = { distanceMethod?: 'native_speed' | 'coordinate'; state: TrackState; accepted: boolean; reason: 'first' | 'accepted' | 'stale' | 'out_of_order' | 'accuracy' | 'invalid' | 'gap' | 'jitter' | 'jump'; distanceIncrementMeters: number };
export const emptyTrack = (): TrackState => ({ distanceMeters: 0, lastPoint: null, lastValidObservationTimestampMs: null, recent: [], acceptedPoints: 0, rejectedPoints: 0 });

/** Pauses, background interruptions and recovery must begin a new segment. */
export function breakTrackSegment(state: TrackState): TrackState { return { ...state, lastPoint: null, lastValidObservationTimestampMs: null, recent: [], coordinateWindow: undefined }; }

export function movementAcceptanceThresholdMeters(previousAccuracyMeters: number | null, currentAccuracyMeters: number | null, metricVersion: TrackingMetricVersion): number | null {
  if (currentAccuracyMeters === null || !Number.isFinite(currentAccuracyMeters)) return null;
  if (metricVersion >= 9) return Math.max(3, Math.hypot(currentAccuracyMeters, previousAccuracyMeters ?? 0));
  return metricVersion === 1
    ? Math.max(GPS_FILTER.minDisplacementMeters, Math.min(currentAccuracyMeters, previousAccuracyMeters ?? 0))
    : Math.max(GPS_FILTER.minDisplacementMeters, GPS_FILTER.displacementConfidenceMultiplier * Math.hypot(currentAccuracyMeters, previousAccuracyMeters ?? currentAccuracyMeters));
}

export function trackPointDistanceMeters(a: TrackPoint, b: TrackPoint): number { return haversineMeters(a, b); }

const DIRECT_GNSS_MAX_INTERVAL_MS = 10000;

/** GNSS speed can resolve movement that is smaller than a fix's position uncertainty. */
function directGnssEdge(previous: TrackPoint, point: TrackPoint): Pick<PointResult, 'reason' | 'distanceIncrementMeters' | 'distanceMethod'> {
  const elapsedMs = point.timestampMs - previous.timestampMs;
  const seconds = elapsedMs / 1000;
  if (elapsedMs > DIRECT_GNSS_MAX_INTERVAL_MS) return { reason: 'gap', distanceIncrementMeters: 0 };

  const validSpeed = (speed: TrackPoint['speedMetersPerSecond']): speed is number =>
    typeof speed === 'number' && Number.isFinite(speed) && speed >= 0 && speed <= GPS_FILTER.maxSpeedMetersPerSecond;
  const before = previous.speedMetersPerSecond;
  const after = point.speedMetersPerSecond;
  if (validSpeed(before) && validSpeed(after)) {
    const speed = (before + after) / 2;
    // Within this low-speed band, receiver noise is indistinguishable from motion.
    return { reason: 'accepted', distanceIncrementMeters: speed >= 0.5 ? speed * seconds : 0, distanceMethod: 'native_speed' };
  }

  const distance = wgs84Distance(previous, point);
  const positionNoise = Math.max(3, Math.hypot(previous.accuracyMeters ?? 0, point.accuracyMeters ?? 0));
  if (distance / seconds > GPS_FILTER.maxSpeedMetersPerSecond) return { reason: 'jump', distanceIncrementMeters: 0 };
  if (distance < positionNoise) return { reason: 'jitter', distanceIncrementMeters: 0 };
  return { reason: 'accepted', distanceIncrementMeters: distance, distanceMethod: 'coordinate' };
}

export function acceptTrackPoint(state: TrackState, point: TrackPoint, processingTimestampMs: number, metricVersion: TrackingMetricVersion = 1): PointResult {
  const rejected = (reason: PointResult['reason']): PointResult => ({ state: { ...state, rejectedPoints: state.rejectedPoints + 1 }, accepted: false, reason, distanceIncrementMeters: 0 });
  if (![point.latitude, point.longitude, point.timestampMs, processingTimestampMs].every(Number.isFinite) || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180 || point.timestampMs > processingTimestampMs + GPS_FILTER.futureTimestampToleranceMs) return rejected('invalid');
  const pointAccuracy = point.accuracyMeters;
  if (pointAccuracy === null || !Number.isFinite(pointAccuracy) || pointAccuracy < 0 || pointAccuracy > GPS_FILTER.maxAccuracyMeters) return rejected('accuracy');
  if (metricVersion === 1 && processingTimestampMs - point.timestampMs > GPS_FILTER.maxGapMs) return rejected('stale');
  if (state.lastValidObservationTimestampMs !== null && point.timestampMs <= state.lastValidObservationTimestampMs) return rejected(metricVersion === 1 ? 'stale' : 'out_of_order');
  let trendSpeed: number | null = null;
  const previousObservation = metricVersion === 11 ? state.coordinateWindow?.at(-1) ?? state.lastPoint : null;
  const hybridObservationInterval = previousObservation && previousObservation.timestampMs === state.lastValidObservationTimestampMs
    ? gnssElapsedMs(previousObservation, point) : null;
  if (hybridObservationInterval !== null && hybridObservationInterval <= 0) return rejected('out_of_order');
  if (previousObservation) {
    const intervalMs = gnssElapsedMs(previousObservation, point);
    const positionUncertainty = Math.hypot(previousObservation.accuracyMeters ?? 0, pointAccuracy);
    if (intervalMs > 0 && intervalMs <= 4000 &&
      wgs84Distance(previousObservation, point) > GPS_FILTER.maxSpeedMetersPerSecond * intervalMs / 1000 + positionUncertainty) {
      return rejected('jump');
    }
  }
  const hybridFixes = metricVersion === 11 ? hybridWindow(state.coordinateWindow ?? [], point) : [];
  if (metricVersion === 10) {
    const smoothed = smoothCoordinateFix(state.coordinateWindow ?? [], point);
    if (smoothed.jump) return rejected('jump');
    point = smoothed.point;
    state = { ...state, coordinateWindow: smoothed.window };
    trendSpeed = smoothed.trendSpeed;
  }
  const observationGap = state.lastValidObservationTimestampMs !== null && point.timestampMs - state.lastValidObservationTimestampMs > GPS_FILTER.maxGapMs;
  if (!state.lastPoint || (observationGap && metricVersion !== 11)) {
    return { state: { ...state, ...(metricVersion === 11 ? { coordinateWindow: hybridFixes } : {}), lastPoint: point, lastValidObservationTimestampMs: point.timestampMs, recent: [{ timestampMs: point.timestampMs, distanceMeters: state.distanceMeters }], acceptedPoints: state.acceptedPoints + 1 }, accepted: true, reason: observationGap ? 'gap' : 'first', distanceIncrementMeters: 0 };
  }
  if (metricVersion >= 8) {
    const observedIntervalMs = hybridObservationInterval ?? (state.lastPoint.timestampMs === state.lastValidObservationTimestampMs
      ? gnssElapsedMs(state.lastPoint, point)
      : point.timestampMs - (state.lastValidObservationTimestampMs ?? state.lastPoint.timestampMs));
    const edge = metricVersion === 10 ? coordinateDistanceEdge(state.lastPoint, point, observedIntervalMs, trendSpeed)
      : metricVersion === 11 ? hybridDistanceEdge(state.lastPoint, point, observedIntervalMs, hybridFixes)
      : metricVersion === 9 ? gnssDistanceEdge(state.lastPoint, point, observedIntervalMs)
        : directGnssEdge(state.lastPoint, point);
    if (metricVersion === 11 && observedIntervalMs > GPS_RECONNECTION_INTERVAL_MS && (edge.reason === 'jump' || edge.reason === 'accuracy')) {
      return rejected(edge.reason);
    }
    if (metricVersion === 11) {
      state = { ...state, coordinateWindow: edge.reason === 'gap' ? [point] : hybridFixes };
    }
    if (edge.reason === 'jump' || edge.reason === 'jitter') {
      return { ...rejected(edge.reason), state: { ...state, lastValidObservationTimestampMs: point.timestampMs, rejectedPoints: state.rejectedPoints + 1 } };
    }
    const distanceMeters = state.distanceMeters + edge.distanceIncrementMeters;
    const recent = [...(edge.reason === 'gap' ? [] : state.recent), { timestampMs: point.timestampMs, distanceMeters }]
      .filter(sample => point.timestampMs - sample.timestampMs <= GPS_FILTER.smoothingWindowMs);
    return {
      ...edge,
      accepted: true,
      state: { ...state, distanceMeters, lastPoint: point, lastValidObservationTimestampMs: point.timestampMs, recent, acceptedPoints: state.acceptedPoints + 1 },
    };
  }
  const deltaMs = point.timestampMs - state.lastPoint.timestampMs;
  const distance = trackPointDistanceMeters(state.lastPoint, point);
  if (distance / (deltaMs / 1000) > GPS_FILTER.maxSpeedMetersPerSecond) return { ...rejected('jump'), state: { ...state, lastValidObservationTimestampMs: point.timestampMs, rejectedPoints: state.rejectedPoints + 1 } };
  const previousSpeed = state.lastPoint.speedMetersPerSecond;
  const currentSpeed = point.speedMetersPerSecond;
  const validNativeSpeedPair = metricVersion >= 5
    && state.lastPoint.accuracyMeters !== null && state.lastPoint.accuracyMeters <= GPS_SPEED_FILTER.maxAccuracyMeters
    && pointAccuracy <= GPS_SPEED_FILTER.maxAccuracyMeters
    && typeof previousSpeed === 'number' && Number.isFinite(previousSpeed) && previousSpeed >= 0 && previousSpeed <= GPS_FILTER.maxSpeedMetersPerSecond
    && typeof currentSpeed === 'number' && Number.isFinite(currentSpeed) && currentSpeed >= 0 && currentSpeed <= GPS_FILTER.maxSpeedMetersPerSecond;
  // A rejected interval cannot be integrated; resume from a fresh verified anchor.
  if (validNativeSpeedPair && state.lastValidObservationTimestampMs !== null && state.lastPoint.timestampMs !== state.lastValidObservationTimestampMs && point.timestampMs - state.lastValidObservationTimestampMs <= GPS_SPEED_FILTER.maxIntervalMs) {
    return { state: { ...state, lastPoint: point, lastValidObservationTimestampMs: point.timestampMs, recent: [{ timestampMs: point.timestampMs, distanceMeters: state.distanceMeters }], acceptedPoints: state.acceptedPoints + 1 }, accepted: true, reason: 'gap', distanceIncrementMeters: 0, distanceMethod: 'native_speed' };
  }
  let speedAssistedDistance: number | null = null;
  if (validNativeSpeedPair && state.lastPoint.timestampMs === state.lastValidObservationTimestampMs) {
    const elapsedSeconds = deltaMs / 1000;
    const lowerSpeed = Math.min(previousSpeed, currentSpeed);
    const speedDistance = (previousSpeed + currentSpeed) / 2 * elapsedSeconds;
    const steadySpeed = metricVersion >= 6 && lowerSpeed >= STEADY_SPEED_FILTER.minSpeedMetersPerSecond
      && Math.abs(previousSpeed - currentSpeed) <= STEADY_SPEED_FILTER.maxSpeedChangeMetersPerSecond;
    if (deltaMs <= GPS_SPEED_FILTER.maxIntervalMs) {
      const lowSpeedScatter = metricVersion >= 6 && lowerSpeed < STEADY_SPEED_FILTER.minSpeedMetersPerSecond
        && distance > 2 * speedDistance;
      const compressedChord = steadySpeed && distance >= speedDistance * STEADY_SPEED_FILTER.minShortChordRatio
        && speedDistance - distance > STEADY_SPEED_FILTER.minShortSpeedDisagreementMetersPerSecond * elapsedSeconds;
      // Correct a compressed chord when repeated speed readings support movement.
      if (lowerSpeed < GPS_SPEED_FILTER.minMovingSpeedMetersPerSecond || lowSpeedScatter) speedAssistedDistance = 0;
      else speedAssistedDistance = compressedChord ? speedDistance : Math.min(distance, speedDistance);
    } else if (steadySpeed && deltaMs <= STEADY_SPEED_FILTER.maxBridgeIntervalMs
      && Math.abs(distance - speedDistance) <= speedDistance * STEADY_SPEED_FILTER.bridgeDisagreementRatio) {
      // Across a brief dropout, count only a chord that agrees with both speed readings.
      speedAssistedDistance = Math.min(distance, speedDistance);
    }
  }
  const displacementFloor = movementAcceptanceThresholdMeters(state.lastPoint.accuracyMeters, point.accuracyMeters, metricVersion)!;
  if (speedAssistedDistance === null && distance < displacementFloor) return { ...rejected('jitter'), state: { ...state, lastValidObservationTimestampMs: point.timestampMs, rejectedPoints: state.rejectedPoints + 1 } };
  const distanceIncrementMeters = speedAssistedDistance ?? distance;
  const distanceMeters = state.distanceMeters + distanceIncrementMeters;
  const recent = [...state.recent, { timestampMs: point.timestampMs, distanceMeters }].filter((sample) => point.timestampMs - sample.timestampMs <= GPS_FILTER.smoothingWindowMs);
  return { state: { ...state, distanceMeters, lastPoint: point, lastValidObservationTimestampMs: point.timestampMs, recent, acceptedPoints: state.acceptedPoints + 1 }, accepted: true, reason: 'accepted', distanceIncrementMeters, ...(metricVersion >= 5 ? { distanceMethod: speedAssistedDistance !== null ? 'native_speed' as const : 'coordinate' as const } : {}) };
}

export function livePaceSecondsPerKm(state: TrackState, observedAtMs?: number): number | null { const first = state.recent[0]; const last = state.recent.at(-1); if (!first || !last || (observedAtMs !== undefined && observedAtMs - last.timestampMs > GPS_FILTER.smoothingWindowMs) || last.timestampMs <= first.timestampMs || last.distanceMeters - first.distanceMeters < GPS_FILTER.minDisplacementMeters) return null; return (last.timestampMs - first.timestampMs) / 1000 / (last.distanceMeters - first.distanceMeters) * 1000; }
export function averagePaceSecondsPerKm(distanceMeters: number | null, activeSeconds: number): number | null { return distanceMeters !== null && distanceMeters > 0 && activeSeconds > 0 ? activeSeconds * 1000 / distanceMeters : null; }
function haversineMeters(a: TrackPoint, b: TrackPoint): number { const radians = Math.PI / 180; const lat = (b.latitude - a.latitude) * radians; const lon = (b.longitude - a.longitude) * radians; const x = Math.sin(lat / 2) ** 2 + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(lon / 2) ** 2; return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(0, 1 - x))); }
