// Node 22: node --experimental-strip-types scripts/replay-gps-distances.mjs
import { acceptTrackPoint, emptyTrack, trackPointDistanceMeters as chord } from '../src/domain/tracking/metrics.ts';
import { estimateGpsDistance } from './estimate-gps-distance.mjs';

const radians = Math.PI / 180;
const earthRadiusMeters = 6371000;
const toleranceMeters = 10;
const seedCount = 40;
const courses = [
  { meters: 1000, name: 'Park and narrow streets', legs: [[25, 0], [15, 90], [15, 0], [10, -90], [15, 0], [15, 90], [5, 0]], obstructed: [[0.25, 0.8]], speed: 2.5 },
  { meters: 5000, name: 'Riverside out-and-back', legs: [[13, 12], [18, 42], [19, 3], [19, 183], [18, 222], [13, 192]], obstructed: [[0.4, 0.6]], speed: 3.125 },
  { meters: 10000, name: 'Suburban turns', legs: [[13, 21], [11, 62], [16, 96], [12, 154], [10, 204], [14, 253], [15, 299], [9, 337]], obstructed: [[0.22, 0.38], [0.61, 0.76]], speed: 3.125 },
  { meters: 21000, name: 'Wooded switchbacks', legs: [[9, 7], [8, 48], [6, 122], [7, 48], [10, 85], [6, 147], [8, 216], [11, 257], [6, 198], [11, 285], [10, 317], [8, 351]], obstructed: [[0.19, 0.37], [0.65, 0.86]], speed: 3 },
  { meters: 42000, name: 'City blocks and arterial roads', legs: [[8, 0], [6, 98], [7, 12], [10, 101], [8, 159], [6, 111], [6, 194], [8, 257], [8, 190], [8, 272], [4, 200], [7, 296], [7, 320], [7, 10]], obstructed: [[0.08, 0.31], [0.49, 0.63], [0.77, 0.95]], speed: 3 },
];

function project(origin, meters, heading) {
  const angle = heading * radians;
  const delta = meters / earthRadiusMeters;
  const latitude = origin.latitude * radians;
  const nextLatitude = Math.asin(Math.sin(latitude) * Math.cos(delta) + Math.cos(latitude) * Math.sin(delta) * Math.cos(angle));
  const longitudeOffset = Math.atan2(Math.sin(angle) * Math.sin(delta) * Math.cos(latitude),
    Math.cos(delta) - Math.sin(latitude) * Math.sin(nextLatitude));
  return { latitude: nextLatitude / radians, longitude: origin.longitude + longitudeOffset / radians };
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
    points.push({
      ...observed,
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
    let previous = origin;
    for (let i = 1; i <= steps; i += 1) {
      const position = project(origin, step * i, heading);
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

function currentDistance(points) {
  return points.reduce((state, point) => acceptTrackPoint(state, point, point.timestampMs, 6).state, emptyTrack()).distanceMeters;
}

const round = value => Number(value.toFixed(2));
const results = [];
let failedPrototypeTrials = 0;
for (const course of courses) {
  for (const scenario of ['clean', 'jitter', 'dropouts', 'pace changes']) {
    const count = scenario === 'clean' ? 1 : seedCount;
    const trials = Array.from({ length: count }, (_, seed) => {
      const { points, truth } = simulate(course, scenario, seed);
      return { current: currentDistance(points) - truth, prototype: estimateGpsDistance(points, chord) - truth };
    });
    const prototypePasses = trials.filter(trial => Math.abs(trial.prototype) <= toleranceMeters).length;
    failedPrototypeTrials += count - prototypePasses;
    results.push({
      km: course.meters / 1000,
      route: course.name,
      scenario,
      currentError: round(trials[0].current),
      prototypeError: round(trials[0].prototype),
      currentPasses: `${trials.filter(trial => Math.abs(trial.current) <= toleranceMeters).length}/${count}`,
      prototypePasses: `${prototypePasses}/${count}`,
      prototypeWorst: round(Math.max(...trials.map(trial => Math.abs(trial.prototype)))),
    });
  }
}
console.table(results);
if (process.argv.includes('--strict') && failedPrototypeTrials > 0) {
  console.error(`${failedPrototypeTrials} prototype replays exceeded ${toleranceMeters} m absolute error.`);
  process.exitCode = 1;
}
