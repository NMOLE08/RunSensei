import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getTrackerOwnerId } from '@/application/trackerIdentity';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { readArchivedActivity } from '@/services/account/accountActivityArchive';
import { trackerColors as t } from './trackerTheme';

let activeArchiveReads = 0;
const archiveWaiters: (() => void)[] = [];
async function withArchiveSlot<T>(work: () => Promise<T>): Promise<T> {
  if (activeArchiveReads >= 2) await new Promise<void>(resolve => archiveWaiters.push(resolve));
  else activeArchiveReads++;
  try { return await work(); } finally { const next = archiveWaiters.shift(); if (next) next(); else activeArchiveReads--; }
}

type Point = { latitude: number; longitude: number; timestamp_ms: number; segment: number; edge_kind?: string | null };

/** A small, non-interactive drawing of the recorded route, with breaks preserved. */
export function HistoryRoutePreview({ id, storage, metricVersion, enabled }: { id: string; enabled: boolean; storage?: 'phone' | 'cloud'; metricVersion: number }) {
  const [points, setPoints] = useState<Point[]>([]);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void (async () => {
      const owner = await getTrackerOwnerId({ readOnly: true });
      let rows: Point[];
      if (storage === 'cloud') {
        const archive = await withArchiveSlot(() => active ? readArchivedActivity(owner, id) : Promise.resolve(null));
        if (!archive || archive.metadata.summary.session.id !== id || archive.metadata.summary.session.owner_id !== owner || archive.metadata.summary.session.state !== 'saved') return;
        const entries = archive.parts.flatMap(part => part.items);
        const edges = new Map(entries.filter(item => item.table === 'tracking_metric_edges' && item.row.owner_id === owner && item.row.session_id === id && (item.row.edge_kind === 'anchor' || item.row.edge_kind === 'gap' || Number(item.row.distance_increment_meters) > 0)).map(item => [Number(item.row.observation_timestamp_ms), String(item.row.edge_kind)]));
        rows = entries.filter(item => item.table === 'tracking_points' && item.row.session_id === id && (metricVersion < 2 || edges.has(Number(item.row.timestamp_ms)))).map(({ row }) => ({ latitude: Number(row.latitude), longitude: Number(row.longitude), timestamp_ms: Number(row.timestamp_ms), segment: Number(row.segment), edge_kind: edges.get(Number(row.timestamp_ms)) }));
      } else {
        const db = await openAppDatabase();
        rows = await db.getAll<Point>(`SELECT p.latitude, p.longitude, p.timestamp_ms, p.segment, e.edge_kind FROM tracking_points p JOIN tracking_sessions s ON s.id = p.session_id LEFT JOIN tracking_metric_edges e ON e.session_id = p.session_id AND e.owner_id = s.owner_id AND e.observation_timestamp_ms = p.timestamp_ms WHERE s.id = ? AND s.owner_id = ? AND s.state = 'saved' AND (? < 2 OR e.edge_kind IN ('anchor', 'gap') OR e.distance_increment_meters > 0) ORDER BY p.timestamp_ms`, [id, owner, metricVersion]);
      }
      if (active && await getTrackerOwnerId({ readOnly: true }) === owner) setPoints(rows.sort((a, b) => a.timestamp_ms - b.timestamp_ms));
    })().catch(() => undefined);
    return () => { active = false; };
  }, [enabled, id, storage, metricVersion]);
  const lines = useMemo(() => {
    const paths: Point[][] = [];
    let previous: Point | undefined;
    for (const point of points) {
      if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) { previous = undefined; continue; }
      if (!previous || point.segment !== previous.segment || point.edge_kind === 'gap' || point.edge_kind === 'anchor' || point.timestamp_ms - previous.timestamp_ms > 60000) paths.push([]);
      paths[paths.length - 1].push(point);
      previous = point;
    }
    const usable = paths.filter(path => path.length > 1);
    const all = usable.flat();
    if (!all.length || !width) return [];
    const lat = all.map(p => p.latitude), lon = all.map(p => p.longitude);
    const minLat = Math.min(...lat), maxLat = Math.max(...lat), minLon = Math.min(...lon), maxLon = Math.max(...lon);
    const cosine = Math.max(0.01, Math.cos((minLat + maxLat) * Math.PI / 360));
    const previewWidth = width;
    const widthSpan = (maxLon - minLon) * cosine, height = maxLat - minLat;
    const scale = Math.min(Math.max(1, previewWidth - 40) / (widthSpan || 1e-9), 76 / (height || 1e-9));
    const x = (p: Point) => previewWidth / 2 + ((p.longitude - (minLon + maxLon) / 2) * cosine * scale);
    const y = (p: Point) => 48 - ((p.latitude - (minLat + maxLat) / 2) * scale);
    return usable.flatMap(path => {
      const stride = Math.max(1, Math.ceil(path.length / 120));
      const reduced = path.filter((_, i) => i % stride === 0 || i === path.length - 1);
      return reduced.slice(1).map((point, i) => {
        const x1 = x(reduced[i]), y1 = y(reduced[i]), x2 = x(point), y2 = y(point);
        const length = Math.hypot(x2 - x1, y2 - y1);
        return { left: (x1 + x2 - length) / 2, top: (y1 + y2) / 2 - 1.5, width: length, transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }] };
      });
    });
  }, [points, width]);
  if (points.length < 2 || (width > 0 && !lines.length)) return null;
  return <View accessible accessibilityLabel="Recorded route preview" style={styles.preview} onLayout={event => setWidth(event.nativeEvent.layout.width)}><View style={[styles.drawing, { width }]}>{lines.map((line, i) => <View key={i} style={[styles.line, line]} />)}</View></View>;
}
const styles = StyleSheet.create({
  preview: { height: 112, backgroundColor: t.surfaceRaised, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  drawing: { height: 96 },
  line: { position: 'absolute', height: 3, backgroundColor: t.accent, borderRadius: 2 },
});
