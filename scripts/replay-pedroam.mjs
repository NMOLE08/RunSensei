// Node 22: node --experimental-strip-types scripts/replay-pedroam.mjs --max-error 5 --strict <recordings folder>
import { parseArgs } from 'node:util';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { acceptTrackPoint, emptyTrack } from '../src/domain/tracking/metrics.ts';
import { estimateGpsDistance as defaultEstimator } from './estimate-gps-distance.mjs';
import { replayAndroidFixes } from './replay-android-fixes.mjs';
import { wgs84Distance } from './wgs84.mjs';

const { values, positionals: [recordings, ...participants] } = parseArgs({
  allowPositionals: true,
  options: { 'max-error': { type: 'string', default: '10' }, strict: { type: 'boolean' }, estimator: { type: 'string' }, 'direct-gnss': { type: 'boolean' }, 'android-versions': { type: 'boolean' } },
});
const toleranceMeters = Number(values['max-error']);
// Compare Android releases on unmodified fixes: --android-versions --direct-gnss --max-error 2 <recordings folder>
if (!values['max-error'].trim() || !Number.isFinite(toleranceMeters) || toleranceMeters < 0) {
  throw new Error('--max-error must be a non-negative distance in meters');
}
if (values['android-versions'] && values.estimator) throw new Error('Choose --android-versions or --estimator');
if (!recordings) throw new Error('Pass the path to the extracted PedROAM session recordings.');
const estimateGpsDistance = values.estimator
  ? (await import(pathToFileURL(resolve(values.estimator)).href)).estimateGpsDistance
  : defaultEstimator;
if (typeof estimateGpsDistance !== 'function') throw new Error('Custom module must export estimateGpsDistance');

function readCsv(...parts) {
  const [header, ...lines] = readFileSync(join(recordings, ...parts), 'utf8').trim().split(/\r?\n/);
  const columns = header.split(',');
  return lines.map(line => Object.fromEntries(line.split(',').map((value, i) => [columns[i], value])));
}

function pathDistance(points) {
  return points.slice(1).reduce((total, point, i) => total + wgs84Distance(points[i], point), 0);
}

function replay(points, version) {
  return points.reduce((state, point) => acceptTrackPoint(state, point, point.timestampMs, version).state, emptyTrack());
}

function continuousReferenceSpans(reference) {
  const spans = [];
  for (const point of reference) {
    let span = spans.at(-1);
    if (!span || point.timestampMs - span.at(-1).timestampMs > 1700) {
      span = [];
      spans.push(span);
    }
    span.push(point);
  }
  return spans;
}

function readGnssFixes(participant) {
  const directory = join(recordings, 'phones', participant, 'gnsslogger');
  const files = readdirSync(directory);
  const fixes = { FLP: new Map(), GPS: new Map() };
  for (const file of files.filter(name => name.endsWith('.txt'))) {
    const lines = readFileSync(join(directory, file), 'utf8').split(/\r?\n/);
    const header = lines.find(line => line.startsWith('# Fix,'));
    if (!header) continue;
    const names = header.slice(2).split(',');
    const columns = ['Provider', 'UnixTimeMillis', 'LatitudeDegrees', 'LongitudeDegrees', 'SpeedMps', 'AccuracyMeters']
      .map(name => names.indexOf(name));
    if (columns.some(column => column < 0)) continue;
    const speedAccuracyColumn = names.indexOf('SpeedAccuracyMps');
    for (const line of lines) {
      if (!line.startsWith('Fix,')) continue;
      const fields = line.split(',');
      const [provider, ...numbers] = columns.map(column => fields[column]);
      if (provider !== 'FLP' && provider !== 'GPS') continue;
      const [timestampMs, latitude, longitude, speedMetersPerSecond, accuracyMeters] = numbers
        .map(value => value?.trim() ? Number(value) : Number.NaN);
      if (![timestampMs, latitude, longitude].every(Number.isFinite)) continue;
      const speedAccuracyValue = fields[speedAccuracyColumn]?.trim();
      const speedAccuracyMetersPerSecond = speedAccuracyValue ? Number(speedAccuracyValue) : Number.NaN;
      fixes[provider].set(timestampMs, {
        timestampMs, latitude, longitude, speedMetersPerSecond, accuracyMeters, speedAccuracyMetersPerSecond,
      });
    }
  }
  if (!fixes.GPS.size) {
    for (const file of files.filter(name => name.endsWith('.nmea'))) {
      const coordinate = (value, direction, degrees) => {
        if (!value || !direction) return Number.NaN;
        const sign = direction === 'S' || direction === 'W' ? -1 : 1;
        return sign * (Number(value.slice(0, degrees)) + Number(value.slice(degrees)) / 60);
      };
      const sentences = readFileSync(join(directory, file), 'utf8').matchAll(/\$[A-Z]{2}RMC,([^*\r\n]+)/g);
      for (const [, sentence] of sentences) {
        const [time, status, north, ns, east, ew, speedKnots, , date] = sentence.split(',');
        if (status !== 'A' || !/^\d{6}(\.\d+)?$/.test(time) || !/^\d{6}$/.test(date)) continue;
        const timestampMs = Date.UTC(2000 + Number(date.slice(4)), Number(date.slice(2, 4)) - 1,
          Number(date.slice(0, 2)), Number(time.slice(0, 2)), Number(time.slice(2, 4)))
          + Math.round(Number(time.slice(4)) * 1000);
        const latitude = coordinate(north, ns, 2);
        const longitude = coordinate(east, ew, 3);
        const speedMetersPerSecond = speedKnots?.trim() ? Number(speedKnots) * 1852 / 3600 : null;
        if ([latitude, longitude].every(Number.isFinite)) fixes.GPS.set(timestampMs, { timestampMs, latitude, longitude, speedMetersPerSecond });
      }
    }
  }
  return Object.fromEntries(Object.entries(fixes).map(([provider, points]) => [
    provider, [...points.values()].sort((a, b) => a.timestampMs - b.timestampMs),
  ]));
}

function pairGnssFixes(fused, direct) {
  let cursor = 0;
  return fused.map(point => {
    while (cursor + 1 < direct.length && direct[cursor + 1].timestampMs < point.timestampMs) cursor += 1;
    const a = direct[cursor];
    const b = direct[cursor + 1];
    if (!a || !b || point.timestampMs < a.timestampMs || point.timestampMs > b.timestampMs
      || b.timestampMs - a.timestampMs > 3000) return point;
    const fraction = (point.timestampMs - a.timestampMs) / (b.timestampMs - a.timestampMs);
    const interpolate = (key) => Number.isFinite(a[key]) && Number.isFinite(b[key])
      ? a[key] + (b[key] - a[key]) * fraction
      : Number.NaN;
    return {
      ...point,
      directLatitude: interpolate('latitude'),
      directLongitude: interpolate('longitude'),
      directAccuracyMeters: interpolate('accuracyMeters'),
      directSpeedMetersPerSecond: interpolate('speedMetersPerSecond'),
      directSpeedAccuracyMetersPerSecond: interpolate('speedAccuracyMetersPerSecond'),
    };
  });
}

function alignToReference(points, start, end) {
  const firstAfterStart = points.findIndex(point => point.timestampMs >= start);
  const firstAfterEnd = points.findIndex(point => point.timestampMs >= end);
  if (firstAfterStart < 0 || firstAfterEnd < 0) return [];

  const at = (timestampMs, index) => {
    const after = points[index];
    if (after.timestampMs === timestampMs) return after;
    const before = points[index - 1];
    if (!before || after.timestampMs - before.timestampMs > 3000) return null;
    const fraction = (timestampMs - before.timestampMs) / (after.timestampMs - before.timestampMs);
    const nearest = fraction < 0.5 ? before : after;
    const interpolate = (key) => Number.isFinite(before[key]) && Number.isFinite(after[key])
      ? before[key] + fraction * (after[key] - before[key])
      : (Math.abs(nearest.timestampMs - timestampMs) <= 250 && Number.isFinite(nearest[key]) ? nearest[key] : null);
    return {
      timestampMs,
      latitude: interpolate('latitude'),
      longitude: interpolate('longitude'),
      speedMetersPerSecond: interpolate('speedMetersPerSecond'),
      accuracyMeters: interpolate('accuracyMeters'),
      directLatitude: interpolate('directLatitude'),
      directLongitude: interpolate('directLongitude'),
      speedAccuracyMetersPerSecond: interpolate('speedAccuracyMetersPerSecond'),
      directAccuracyMeters: interpolate('directAccuracyMeters'),
      directSpeedMetersPerSecond: interpolate('directSpeedMetersPerSecond'),
      directSpeedAccuracyMetersPerSecond: interpolate('directSpeedAccuracyMetersPerSecond'),
    };
  };

  const startFix = at(start, firstAfterStart);
  const endFix = at(end, firstAfterEnd);
  if (!startFix || !endFix) return [];
  return [
    startFix,
    ...points.slice(firstAfterStart, firstAfterEnd).filter(point => point.timestampMs > start),
    endFix,
  ];
}

function integrateDirectSpeed(points) {
  if (points.length < 2) return Number.NaN;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const before = points[i - 1];
    const after = points[i];
    const seconds = (after.timestampMs - before.timestampMs) / 1000;
    if (seconds > 3 || !Number.isFinite(before.speedMetersPerSecond)
      || !Number.isFinite(after.speedMetersPerSecond)) return Number.NaN;
    total += seconds * (before.speedMetersPerSecond + after.speedMetersPerSecond) / 2;
  }
  return total;
}

let failedPrototypeSpans = 0;
for (const participant of participants.length ? participants : ['P02', 'P04']) {
  const phone = readCsv('phones', participant, 'sensorlogger', 'Location.csv').map(row => ({
    timestampMs: Math.round(Number(row.time) / 1e6),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    speedMetersPerSecond: row.speed && Number.isFinite(Number(row.speed)) ? Number(row.speed) : null,
    speedAccuracyMetersPerSecond: row.speedAccuracy && Number.isFinite(Number(row.speedAccuracy)) ? Number(row.speedAccuracy) : null,
    accuracyMeters: row.horizontalAccuracy && Number.isFinite(Number(row.horizontalAccuracy)) ? Number(row.horizontalAccuracy) : null,
  })).sort((a, b) => a.timestampMs - b.timestampMs);
  let pairedFixes;
  let directFixes;
  if (values['direct-gnss']) {
    const { FLP, GPS } = readGnssFixes(participant);
    if (GPS.length < 2) throw new Error(`Missing direct GNSS fixes for ${participant}`);
    directFixes = GPS;
    pairedFixes = pairGnssFixes(FLP.length >= 2 ? FLP : phone, GPS);
  }
  const reference = readCsv('reference', participant, 'trajectory-gt.csv').filter(row => row.gt_valid === 'true').map(row => ({
    timestampMs: Math.round(Number(row.observation_utc_seconds) * 1000),
    latitude: Number(row.gt_latitude),
    longitude: Number(row.gt_longitude),
  }));

  const results = [];
  for (const span of continuousReferenceSpans(reference)) {
    if (span.length < 2) continue;
    const start = span[0].timestampMs;
    const end = span.at(-1).timestampMs;
    if (values['android-versions']) {
      const source = directFixes ?? phone;
      // Clip the reference at the first and last unmodified receiver timestamps.
      // Synthesizing receiver fixes at a boundary could invent speed or movement.
      const fixes = source.filter(point => point.timestampMs >= start && point.timestampMs <= end);
      if (fixes.length < 2) continue;
      if (!fixes.some(point => Number.isFinite(point.accuracyMeters))) {
        throw new Error(`No recorded horizontal accuracy for ${participant}; cannot replay this provider as Android GPS`);
      }
      const referenceSpan = alignToReference(span, fixes[0].timestampMs, fixes.at(-1).timestampMs);
      if (referenceSpan.length < 2) continue;
      const referenceMeters = pathDistance(referenceSpan);
      const row = { participant, provider: directFixes ? 'GPS' : 'SensorLogger', samples: fixes.length, referenceMeters: Number(referenceMeters.toFixed(2)) };
      for (const version of [9, 10, 11]) {
        const measured = replayAndroidFixes(fixes, version);
        const savedError = measured.saved - referenceMeters;
        const liveError = measured.live - referenceMeters;
        row[`v${version}SavedError`] = Number(savedError.toFixed(2));
        row[`v${version}LiveError`] = Number(liveError.toFixed(2));
        if (version === 11 && (Math.abs(savedError) > toleranceMeters || Math.abs(liveError) > toleranceMeters)) failedPrototypeSpans++;
      }
      results.push(row);
      continue;
    }
    // The live filter must receive actual observations. The post-run estimator
    // can interpolate the reference boundaries without seeding the live filter.
    const samples = phone.filter(point => point.timestampMs >= start && point.timestampMs <= end);
    const referenceMeters = pathDistance(span);
    const v5Meters = samples.length >= 2 ? replay(samples, 5).distanceMeters : Number.NaN;
    const v6Meters = samples.length >= 2 ? replay(samples, 6).distanceMeters : Number.NaN;
    const input = alignToReference(pairedFixes ?? phone, start, end);
    const prototypeMeters = input.length >= 2 ? estimateGpsDistance(input, wgs84Distance) : Number.NaN;
    const prototypeError = prototypeMeters - referenceMeters;
    const directSpeedError = directFixes
      ? integrateDirectSpeed(alignToReference(directFixes, start, end)) - referenceMeters
      : null;
    const prototypePass = Math.abs(prototypeError) <= toleranceMeters;
    if (!prototypePass) failedPrototypeSpans += 1;
    results.push({
      participant,
      durationSeconds: Math.round((end - start) / 1000),
      phoneSamples: samples.length,
      ...(pairedFixes ? { pairedSamples: input.filter(point => Number.isFinite(point.directLatitude)).length } : {}),
      referenceMeters: Number(referenceMeters.toFixed(1)),
      v5ErrorMeters: Number((v5Meters - referenceMeters).toFixed(1)),
      v6ErrorMeters: Number((v6Meters - referenceMeters).toFixed(1)),
      ...(directSpeedError !== null ? { directSpeedErrorMeters: Number(directSpeedError.toFixed(2)) } : {}),
      prototypeErrorMeters: Number(prototypeError.toFixed(2)),
      prototypePass,
    });
  }
  if (!results.length) throw new Error(`No matching reference spans for ${participant}`);
  console.table(results);
}
if (values.strict && failedPrototypeSpans > 0) {
  console.error(`${failedPrototypeSpans} reference spans exceeded ${toleranceMeters} m absolute error.`);
  process.exitCode = 1;
}
