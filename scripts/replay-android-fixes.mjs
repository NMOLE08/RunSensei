import { acceptTrackPoint, emptyTrack } from '../src/domain/tracking/metrics.ts';
import { advanceGnssCalibration, emptyGnssCalibration, finalizeGnssIncrements, gnssCalibrationDue, GNSS_CALIBRATION_LOOKBACK_MS } from '../src/domain/tracking/gnssDistance.ts';
import { finalizeHybridIncrements } from '../src/domain/tracking/hybridDistance.ts';

/** Replay one uninterrupted recording segment, in receiver timestamp order. */
export function replayAndroidFixes(points, version) {
  const samples = [];
  let state = emptyTrack();
  let calibration = emptyGnssCalibration(0);
  let liveDistance = 0;
  let firstRecent = 0;
  for (const fix of points) {
    const previous = state.lastPoint;
    const result = acceptTrackPoint(state, fix, fix.timestampMs, version);
    state = result.state;
    if (!result.accepted) continue;
    const anchor = state.lastPoint;
    let recent = null;
    if (result.distanceMethod === 'native_speed' && result.distanceIncrementMeters > 0 && gnssCalibrationDue(calibration, fix.timestampMs)) {
      while (firstRecent < samples.length && samples[firstRecent].timestampMs < fix.timestampMs - GNSS_CALIBRATION_LOOKBACK_MS) firstRecent += 1;
      recent = [...samples.slice(Math.max(firstRecent, samples.length - 350)), anchor];
    }
    const update = advanceGnssCalibration(calibration, result.reason === 'accepted' ? previous : null, anchor, result.distanceIncrementMeters, liveDistance, recent, version === 9 || result.distanceMethod === 'native_speed');
    calibration = update.calibration;
    liveDistance += update.increment;
    state.distanceMeters = liveDistance;
    const latest = state.recent.at(-1);
    if (latest) latest.distanceMeters = liveDistance;
    samples.push({
      ...anchor,
      segment: 0,
      kind: result.reason === 'first' ? 'anchor' : result.reason === 'gap' ? 'gap' : 'movement',
      distanceIncrementMeters: update.increment,
    });
  }
  const increments = version === 11 ? finalizeHybridIncrements(samples)
    : version === 9 ? finalizeGnssIncrements(samples) : samples.map(sample => sample.distanceIncrementMeters);
  const saved = increments.reduce((total, increment) => total + increment, 0);
  const finish = points.at(-1);
  return {
    live: liveDistance,
    saved,
    recordedFixes: samples.length,
    finalizedFixes: increments.length,
    reachedFinish: !!finish && (version === 9 ? samples.at(-1)?.timestampMs : state.lastValidObservationTimestampMs) === finish.timestampMs,
  };
}
