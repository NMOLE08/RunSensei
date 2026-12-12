import { DatabaseSync } from 'node:sqlite';
import type { SqlDatabase, SqlValue } from '@/data/database';
import { loadLiveMetricEdges } from '@/data/trackingMetricsRepository';
import { completedKmSplits, rollingPaceFromEdges, selectLiveRunMetrics } from '@/domain/tracking/liveRunMetrics';

let native: DatabaseSync;
let database: SqlDatabase;
beforeEach(() => {
  native = new DatabaseSync(':memory:');
  native.exec(`
    CREATE TABLE tracking_metric_edges (session_id TEXT, owner_id TEXT, observation_timestamp_ms INTEGER, processing_timestamp_ms INTEGER, segment INTEGER, distance_increment_meters REAL, cumulative_distance_meters REAL, active_elapsed_ms INTEGER, accuracy_meters REAL, edge_kind TEXT, metric_version INTEGER);
    CREATE INDEX edges_time ON tracking_metric_edges(owner_id, session_id, observation_timestamp_ms);
    CREATE TABLE tracking_km_splits (owner_id TEXT, session_id TEXT, kilometre INTEGER, crossing_active_ms INTEGER);
  `);
  database = {
    getFirst: async <T>(sql: string, params: SqlValue[] = []) => (native.prepare(sql).get(...params) as T) ?? null,
    getAll: async <T>(sql: string, params: SqlValue[] = []) => native.prepare(sql).all(...params) as T[],
  } as SqlDatabase;
});
afterEach(() => native.close());
function insert(time: number, distance: number, kind = 'movement', segment = 0, owner = 'owner') {
  native.prepare('INSERT INTO tracking_metric_edges VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run('session', owner, time, time, segment, 0, distance, time, 10, kind, 5);
}

test('thousands of stationary observations give snapshots only the rolling window plus gap evidence', async () => {
  for (let i = 0; i <= 5000; i++) insert(i * 1000, i === 5000 ? 1010 : 990, i === 0 ? 'anchor' : i === 100 ? 'gap' : 'movement');
  const snapshot = await loadLiveMetricEdges(database, 'owner', 'session');
  expect(snapshot).toHaveLength(32);
  expect(snapshot.at(-1)?.observationTimestampMs).toBe(5000000);
  expect(snapshot.filter(edge => edge.kind === 'gap')).toHaveLength(1);
  const all = await loadLiveMetricEdges(database, 'owner', 'session', 'splits');
  expect(all).toHaveLength(5001);
  const splits = completedKmSplits('session', all);
  expect(splits).toMatchObject([{ kilometre: 1, crossingActiveMs: 4999500, gpsCoverage: 'gaps' }]);
  expect(rollingPaceFromEdges(snapshot, 5000000, 'recording')).toBe(rollingPaceFromEdges(all, 5000000, 'recording'));
  const metrics = selectLiveRunMetrics({ sessionId: 'session', ownerId: 'owner', metricVersion: 5, observedAtMs: 5000000, activeElapsedMs: 5000000, distanceMeters: 1010, recordingState: 'recording', edges: snapshot, persistedSplits: [], quality: { state: 'reliable', reasonCodes: [], lastReceivedTimestampMs: 5000000, lastAcceptedTimestampMs: 5000000, accuracyMeters: 10 } });
  expect(metrics.currentPartialKm?.gpsCoverage).toBe('gaps');
});

test('rolling evidence spans the latest split and excludes prior segments and old completed-kilometre gaps', async () => {
  native.prepare('INSERT INTO tracking_km_splits VALUES (?, ?, ?, ?)').run('owner', 'session', 1, 100000);
  insert(60000, 900, 'gap');
  insert(70000, 970, 'movement', 0);
  insert(98000, 995, 'movement', 1);
  insert(100000, 1005, 'movement', 1);
  insert(110000, 1015, 'movement', 1);
  insert(120000, 1025, 'movement', 1);
  insert(120000, 9999, 'gap', 1, 'other-owner');
  const snapshot = await loadLiveMetricEdges(database, 'owner', 'session');
  expect(snapshot.map(edge => edge.cumulativeDistanceMeters)).toEqual([995, 1005, 1015, 1025]);
  expect(snapshot.some(edge => edge.kind === 'gap')).toBe(false);
  expect(rollingPaceFromEdges(snapshot, 120000, 'recording', 1)).toBeCloseTo(22000 / 30);
});

test('empty evidence stays empty and a recent gap is returned only once', async () => {
  expect(await loadLiveMetricEdges(database, 'owner', 'session')).toEqual([]);
  insert(100000, 20, 'gap'); insert(110000, 30);
  const snapshot = await loadLiveMetricEdges(database, 'owner', 'session');
  expect(snapshot).toHaveLength(2);
  expect(snapshot.filter(edge => edge.kind === 'gap')).toHaveLength(1);
});

test('one latest old gap preserves current partial coverage after an already completed kilometre', async () => {
  native.prepare('INSERT INTO tracking_km_splits VALUES (?, ?, ?, ?)').run('owner', 'session', 1, 100000);
  insert(90000, 990, 'gap');
  insert(200000, 1050, 'gap');
  insert(300000, 1100, 'gap');
  insert(990000, 1110); insert(1000000, 1120);
  const snapshot = await loadLiveMetricEdges(database, 'owner', 'session');
  expect(snapshot.map(edge => edge.observationTimestampMs)).toEqual([300000, 990000, 1000000]);
  const metrics = selectLiveRunMetrics({ sessionId: 'session', ownerId: 'owner', metricVersion: 5, observedAtMs: 1000000, activeElapsedMs: 1000000, distanceMeters: 1120, recordingState: 'recording', edges: snapshot, persistedSplits: [{ id: 'session:km:1', kilometre: 1, crossingActiveMs: 100000, durationMs: 100000, paceSecPerKm: 100, gpsCoverage: 'continuous', metricVersion: 5, splitVersion: 1 }], quality: { state: 'reliable', reasonCodes: [], lastReceivedTimestampMs: 1000000, lastAcceptedTimestampMs: 1000000, accuracyMeters: 10 } });
  expect(metrics.currentPartialKm).toMatchObject({ kilometre: 2, distanceMeters: 120, gpsCoverage: 'gaps' });
});
