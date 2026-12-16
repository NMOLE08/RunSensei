// Node 22: node --experimental-strip-types scripts/replay-gps-distances.mjs --gnss-estimator --direct-gnss --distances 15,100
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { acceptTrackPoint, emptyTrack } from '../src/domain/tracking/metrics.ts';
import { estimateGpsDistance as defaultEstimator, calibratedRecordedIncrements } from '../src/domain/tracking/distanceCalibration.ts';

import { advanceGnssCalibration, emptyGnssCalibration, finalizeGnssIncrements, gnssCalibrationDue, GNSS_CALIBRATION_LOOKBACK_MS } from '../src/domain/tracking/gnssDistance.ts';
import { advanceWgs84 as project, wgs84Distance as chord } from './wgs84.mjs';

const { values } = parseArgs({ options: {
  'max-error': { type: 'string', default: '10' },
  strict: { type: 'boolean' },
  holdout: { type: 'boolean' },
  curves: { type: 'boolean' },
  'direct-gnss': { type: 'boolean' },
  'app-estimator': { type: 'boolean' },
  'gnss-estimator': { type: 'boolean' },
  'coordinate-estimator': { type: 'boolean' },
  'direct-estimator': { type: 'boolean' },
  'short-route': { type: 'boolean' },
  distances: { type: 'string' },
  json: { type: 'boolean' },
  estimator: { type: 'string' },
} });
const toleranceMeters = Number(values['max-error']);
if (!values['max-error'].trim() || !Number.isFinite(toleranceMeters) || toleranceMeters < 0) {
  throw new Error('--max-error must be a non-negative distance in meters');
}
if ([values.estimator, values['app-estimator'], values['direct-estimator'], values['gnss-estimator'], values['coordinate-estimator']].filter(Boolean).length > 1) {
  throw new Error('Choose one estimator');
}
const estimateGpsDistance = values['coordinate-estimator'] ? coordinateDistance : values['gnss-estimator'] ? (points) => gnssDistance(points, 9) : values['direct-estimator'] ? directDistance : values['app-estimator'] ? appDistance : values.estimator
  ? (await import(pathToFileURL(resolve(values.estimator)).href)).estimateGpsDistance
  : defaultEstimator;
if (typeof estimateGpsDistance !== 'function') throw new Error('Custom module must export estimateGpsDistance');

const seedCount = 40;
const firstSeed = values.holdout ? 40 : 0;
const courses = [
  { meters: 1000, name: 'Park and narrow streets', legs: [[25, 0], [15, 90], [15, 0], [10, -90], [15, 0], [15, 90], [5, 0]], obstructed: [[0.25, 0.8]], speed: 2.5 },
  { meters: 5000, name: 'Riverside out-and-back', legs: [[13, 12], [18, 42], [19, 3], [19, 183], [18, 222], [13, 192]], obstructed: [[0.4, 0.6]], speed: 3.125 },
  { meters: 10000, name: 'Suburban turns', legs: [[13, 21], [11, 62], [16, 96], [12, 154], [10, 204], [14, 253], [15, 299], [9, 337]], obstructed: [[0.22, 0.38], [0.61, 0.76]], speed: 3.125 },
  {
    meters: 15000,
    name: 'Canal towpath and market lanes',
    legs: [[14, 42], [8, 81], [4, 166], [5, 99], [7, 21], [13, 54], [10, 143], [8, 212], [4, 285], [3, 219], [5, 310], [12, 258], [7, 345]],
    obstructed: [[0.16, 0.33], [0.48, 0.58], [0.70, 0.82]],
    speed: 3,
  },
  { meters: 21000, name: 'Wooded switchbacks', legs: [[9, 7], [8, 48], [6, 122], [7, 48], [10, 85], [6, 147], [8, 216], [11, 257], [6, 198], [11, 285], [10, 317], [8, 351]], obstructed: [[0.19, 0.37], [0.65, 0.86]], speed: 3 },
  { meters: 42000, name: 'City blocks and arterial roads', legs: [[8, 0], [6, 98], [7, 12], [10, 101], [8, 159], [6, 111], [6, 194], [8, 257], [8, 190], [8, 272], [4, 200], [7, 296], [7, 320], [7, 10]], obstructed: [[0.08, 0.31], [0.49, 0.63], [0.77, 0.95]], speed: 3 },
  {
    meters: 100000,
    name: 'River valley, village lanes and ridge roads',
    legs: [[6, 24], [3, 76], [2, 11], [4, 102], [5, 57], [7, 33], [6, 111], [3, 175], [2, 119], [4, 194], [7, 148], [6, 217],
      [3, 265], [2, 203], [4, 289], [7, 246], [6, 317], [3, 259], [2, 329], [6, 276], [6, 345], [4, 12]],
    obstructed: [[0.08, 0.18], [0.28, 0.37], [0.52, 0.59], [0.69, 0.78], [0.87, 0.94]],
    speed: 2.65,
  },
];

const shortCourse = { meters: 500, name: 'Park loop into narrow streets', legs: [[36, 15], [22, 85], [26, 145], [16, 40]],
  obstructed: [[0.27, 0.83]], speed: 2.8 };
const availableCourses = [shortCourse, ...courses];
const selectedDistances = values.distances?.split(',').map(value => Number(value.trim()));
if (selectedDistances && (values['short-route'] || selectedDistances.some(km => !availableCourses.some(course => course.meters === 1000 * km)))) {
  throw new Error(`--distances expects a comma-separated list in km (${availableCourses.map(course => course.meters / 1000).join(', ')}), without --short-route`);
}
const selectedCourses = selectedDistances
  ? availableCourses.filter(course => selectedDistances.includes(course.meters / 1000))
  : values['short-route'] ? [shortCourse] : courses;

function holdoutCourse(course) {
  return { ...course, legs: course.legs.map(([weight, heading], i) => [
    weight * (1 + 0.18 * Math.sin(3 * i + 1)),
    heading + 9 * Math.sin(2 * i + 2),
  ]) };
}

function simulate(course, scenario, seed) {
  const totalWeight = course.legs.reduce((sum, [weight]) => sum + weight, 0);
  let origin = { latitude: 18.52 + seed * 0.001, longitude: 73.85 };
  const points = [];
  let seconds = 0;
  let truth = 0;

  function observe(position, speed) {
    const fraction = truth / course.meters;
    const obstructed = course.obstructed.some(([start, end]) => fraction >= start && fraction < end);
    const phase = seed * 0.71;
    const intermittent = scenario === 'dropouts' || scenario === 'pace changes';
    if (intermittent && obstructed && Math.floor(seconds + phase) % 43 < 7) return;
    const noise = scenario === 'clean' ? 0 : obstructed ? 2.5 : 0.4;
    const drift = intermittent && obstructed ? 2 * Math.sin(seconds * 0.041 + phase) : 0;
    const observed = project(project(position, noise * Math.sin(seconds * 1.9 + phase), 90),
      noise * Math.cos(seconds * 1.56 + phase) + drift, 0);
    const directNoise = scenario === 'clean' ? 0 : obstructed ? 3.5 : 0.6;
    const direct = values['direct-gnss'] && (!intermittent || !obstructed || Math.floor(seconds + phase) % 59 >= 4)
      ? project(project(position, directNoise * Math.sin(seconds * 2.13 - phase), 90),
        directNoise * Math.cos(seconds * 1.32 - phase) + drift * 0.6, 0)
      : null;
    points.push({
      ...observed,
      ...(direct ? { directLatitude: direct.latitude, directLongitude: direct.longitude } : {}),
      timestampMs: Math.round(seconds * 1000),
      accuracyMeters: obstructed ? (intermittent ? 18 : 13) : 5,
      speedMetersPerSecond: speed + (scenario === 'clean' ? 0 : 0.12 * Math.sin(seconds * 1.2 + phase))
        + (intermittent && obstructed ? 0.06 : 0),
    });
  }

  observe(origin, course.speed);
  for (const [leg, [weight, heading]] of course.legs.entries()) {
    const speed = scenario === 'pace changes' ? course.speed * [1, 0.85, 1.12, 0.92][leg % 4] : course.speed;
    const length = course.meters * weight / totalWeight;
    const steps = Math.ceil(length / speed);
    const step = length / steps;
    const curveAmplitude = values.curves ? 25 * Math.sin(1.61 * (leg + 1)) : 0;
    let previous = origin;
    for (let i = 1; i <= steps; i += 1) {
      const position = project(previous, step, heading + curveAmplitude * Math.sin(2 * Math.PI * i / steps));
      seconds += step / speed;
      truth += chord(previous, position);
      observe(position, speed);
      previous = position;
    }
    origin = previous;
  }
  if (Math.abs(truth - course.meters) > 0.001) throw new Error('Generated course distance failed verification');
  return { points, truth };
}

function appDistance(points) {
  let state = emptyTrack();
  const samples = [];
  for (const point of points) {
    const result = acceptTrackPoint(state, point, point.timestampMs, 7);
    state = result.state;
    if (!result.accepted) continue;
    const kind = result.reason === 'first' ? 'anchor' : result.reason === 'gap' ? 'gap' : 'movement';
    samples.push({ ...point, segment: 0, kind, distanceIncrementMeters: result.distanceIncrementMeters });
  }
  return calibratedRecordedIncrements(samples).reduce((total, increment) => total + increment, 0);
}

function androidFix(point) {
  if (values['direct-gnss'] && !Number.isFinite(point.directLatitude)) return null;
  return {
    ...point,
    ...(values['direct-gnss'] ? { latitude: point.directLatitude, longitude: point.directLongitude } : {}),
    // Separate clock origins model the two timestamps supplied by Android.
    elapsedRealtimeMs: 120000 + point.timestampMs,
    timestampMs: 1700000000000 + point.timestampMs,
    speedAccuracyMetersPerSecond: point.accuracyMeters > 10 ? 0.5 : 0.2,
  };
}

function gnssDistance(points, version = 9) {
  const samples = [];
  let state = emptyTrack();
  let calibration = emptyGnssCalibration(0);
  let liveDistance = 0;
  let firstRecent = 0;
  for (const point of points) {
    const fix = androidFix(point);
    if (!fix) continue;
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
    samples.push({
      ...anchor,
      segment: 0,
      kind: result.reason === 'first' ? 'anchor' : result.reason === 'gap' ? 'gap' : 'movement',
      distanceIncrementMeters: update.increment,
    });
  }
  const increments = version === 9 ? finalizeGnssIncrements(samples) : samples.map(sample => sample.distanceIncrementMeters);
  const saved = increments.reduce((total, increment) => total + increment, 0);
  const finish = androidFix(points.at(-1));
  return {
    live: liveDistance,
    saved,
    recordedFixes: samples.length,
    finalizedFixes: increments.length,
    reachedFinish: !!finish && (version === 9 ? samples.at(-1)?.timestampMs : state.lastValidObservationTimestampMs) === finish.timestampMs,
  };
}

function directDistance(points) {
  return points.reduce((state, point) => {
    const fix = androidFix(point);
    return fix ? acceptTrackPoint(state, fix, fix.timestampMs, 8).state : state;
  }, emptyTrack()).distanceMeters;
}

function coordinateDistance(points) {
  return gnssDistance(points, 10);
}

function currentDistance(points) {
  return points.reduce((state, point) => acceptTrackPoint(state, point, point.timestampMs, 6).state, emptyTrack()).distanceMeters;
}

const round = value => Number(value.toFixed(2));
const results = [];
let failedPrototypeTrials = 0;
let failedLiveTrials = 0;
for (const original of selectedCourses) {
  const course = values.holdout ? holdoutCourse(original) : original;
  for (const scenario of ['clean', 'jitter', 'dropouts', 'pace changes']) {
    const count = scenario === 'clean' ? 1 : seedCount;
    const trials = Array.from({ length: count }, (_, seed) => {
      const { points, truth } = simulate(course, scenario, seed + firstSeed);
      const cpuStart = process.cpuUsage();
      const measured = estimateGpsDistance(points, chord);
      const { user, system } = process.cpuUsage(cpuStart);
      const result = typeof measured === 'number' ? { saved: measured } : measured;
      if (values['gnss-estimator'] || values['coordinate-estimator']) {
        if (!Number.isFinite(result.saved) || !Number.isFinite(result.live)) {
          throw new Error(`Non-finite distance for ${course.name}, ${scenario}, seed ${seed + firstSeed}`);
        }
        if (!result.reachedFinish || result.recordedFixes !== result.finalizedFixes) {
          throw new Error(`Incomplete GNSS replay for ${course.name}, ${scenario}, seed ${seed + firstSeed}`);
        }
      }
      return {
        current: currentDistance(points) - truth,
        prototype: result.saved - truth,
        live: result.live === undefined ? undefined : result.live - truth,
        recordedFixes: result.recordedFixes,
        finalizedFixes: result.finalizedFixes,
        throughFinish: result.reachedFinish,
        elapsedSeconds: points.at(-1).timestampMs / 1000,
        estimatorCpuMs: (user + system) / 1000,
      };
    });
    const summarize = (metric) => {
      const signed = trials.map(trial => trial[metric]).sort((a, b) => a - b);
      const absolute = signed.map(Math.abs).sort((a, b) => a - b);
      return {
        signed: [round(signed[0]), round(signed.at(-1))].join(' to '),
        p95: round(absolute[Math.ceil(0.95 * count) - 1]),
        worst: round(absolute.at(-1)),
        five: `${absolute.filter(error => error <= 5).length}/${count}`,
        passes: `${absolute.filter(error => error <= toleranceMeters).length}/${count}`,
      };
    };
    const prototypePasses = trials.filter(trial => Math.abs(trial.prototype) <= toleranceMeters).length;
    failedPrototypeTrials += count - prototypePasses;
    failedLiveTrials += trials.filter(trial => trial.live !== undefined && Math.abs(trial.live) > toleranceMeters).length;
    results.push({
      km: course.meters / 1000,
      route: course.name,
      scenario,
      currentError: round(trials[0].current),
      prototypeError: round(trials[0].prototype),
      currentPasses: `${trials.filter(trial => Math.abs(trial.current) <= toleranceMeters).length}/${count}`,
      prototypePasses: `${prototypePasses}/${count}`,
      prototypeWorst: round(Math.max(...trials.map(trial => Math.abs(trial.prototype)))),
      ...(values['gnss-estimator'] || values['coordinate-estimator'] ? {
        saved: summarize('prototype'),
        live: summarize('live'),
        completed: trials.filter(trial => trial.throughFinish).length,
        trials: count,
        minRecordedFixes: Math.min(...trials.map(trial => trial.recordedFixes)),
        maxRecordedFixes: Math.max(...trials.map(trial => trial.recordedFixes)),
        totalRecordedFixes: trials.reduce((total, trial) => total + trial.recordedFixes, 0),
        totalFinalizedFixes: trials.reduce((total, trial) => total + trial.finalizedFixes, 0),
        minElapsedSeconds: Math.min(...trials.map(trial => trial.elapsedSeconds)),
        maxElapsedSeconds: Math.max(...trials.map(trial => trial.elapsedSeconds)),
        maxEstimatorCpuMs: round(Math.max(...trials.map(trial => trial.estimatorCpuMs))),
        totalEstimatorCpuMs: round(trials.reduce((total, trial) => total + trial.estimatorCpuMs, 0)),
      } : {}),
    });
  }
}
if (values.json) {
  console.log(JSON.stringify({
    estimator: values['coordinate-estimator'] ? 'android-v10' : values['gnss-estimator'] ? 'android-v9' : values['direct-estimator'] ? 'android-v8' : values['app-estimator'] ? 'app-v7' : values.estimator ?? 'coordinate-calibration',
    provider: values['direct-gnss'] ? 'direct-gnss' : 'fused-simulation',
    holdout: !!values.holdout,
    curves: !!values.curves,
    toleranceMeters,
    results,
  }));
} else if (values['gnss-estimator'] || values['coordinate-estimator']) {
  const expanded = results.flatMap(({ km, scenario, saved, live }) => [
    { km, scenario, phase: 'saved', ...saved },
    { km, scenario, phase: 'live', ...live },
  ]);
  console.table(expanded);
} else console.table(results);
if (values.strict && (failedPrototypeTrials || failedLiveTrials)) {
  if (failedPrototypeTrials) console.error(`${failedPrototypeTrials} saved replays exceeded ${toleranceMeters} m absolute error.`);
  if (failedLiveTrials) console.error(`${failedLiveTrials} live replays exceeded ${toleranceMeters} m absolute error.`);
  process.exitCode = 1;
}
