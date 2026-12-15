import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { subscribeToPersistedGpsRoute } from '@/application/backgroundGpsTask';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { GPS_FILTER } from '@/domain/tracking/metrics';
import type { TrainingSession } from '@/domain/tracking/session';
import type { TortoCoordinate } from './TortoRouteMap';

type Row = TortoCoordinate & { timestamp_ms: number; segment: number; edge_kind: string | null };
type Route = { sessionId: string; ownerId: string; segments: TortoCoordinate[][] };
const EMPTY_ROUTE: readonly (readonly TortoCoordinate[])[] = [];

/** Draw committed points only. Background task writes can run in another JS runtime. */
export function useLiveRoute(session: TrainingSession | null, focused: boolean) {
  const [loaded, setLoaded] = useState<Route | null>(null);
  const sessionId = session?.id;
  const ownerId = session?.ownerId;
  const status = session?.status;
  const segmentCount = session?.segments.length;
  useEffect(() => {
    if (!sessionId || !ownerId || !focused) return;
    let active = true;
    let loading = false;
    let pendingRefresh = false;
    let lastTimestamp = -1;
    let lastSegment: number | null = null;
    let route: TortoCoordinate[][] = [];
    let publishedRoute: TortoCoordinate[][] | null = null;
    let foreground = AppState.currentState === 'active' || AppState.currentState === null;

    async function refresh() {
      if (!active || !foreground || !sessionId || !ownerId) return;
      if (loading) { pendingRefresh = true; return; }
      loading = true;
      try {
        const db = await openAppDatabase();
        let hasMore = true;
        while (active && hasMore) {
          const rows = await db.getAll<Row>(`SELECT p.latitude, p.longitude, p.timestamp_ms, p.segment, e.edge_kind
            FROM tracking_points p JOIN tracking_sessions s ON s.id = p.session_id
            LEFT JOIN tracking_metric_edges e ON e.session_id = p.session_id AND e.observation_timestamp_ms = p.timestamp_ms AND e.owner_id = s.owner_id
            WHERE p.session_id = ? AND s.owner_id = ? AND p.timestamp_ms > ?
              AND (s.metric_version < 2 OR e.edge_kind IN ('anchor', 'gap') OR e.distance_increment_meters > 0)
            ORDER BY p.timestamp_ms LIMIT 1000`, [sessionId, ownerId, lastTimestamp]);
          if (!active || !rows.length) break;
          route = [...route];
          if (route.length) route[route.length - 1] = [...route[route.length - 1]];
          for (const row of rows) {
            const legacyGap = row.edge_kind === null && row.timestamp_ms - lastTimestamp > GPS_FILTER.maxGapMs;
            if (row.segment !== lastSegment || row.edge_kind === 'gap' || row.edge_kind === 'anchor' || legacyGap) route.push([]);
            route[route.length - 1].push({ latitude: row.latitude, longitude: row.longitude });
            lastSegment = row.segment;
            lastTimestamp = row.timestamp_ms;
          }
          if (route.reduce((count, segment) => count + segment.length, 0) > 5000) {
            route = route.filter((segment, index) => segment.length > 1 || index === route.length - 1);
            route = route.map(segment => segment.length <= 2 ? segment : segment.filter((_, index) => index === 0 || index === segment.length - 1 || index % 2 === 0));
          }
          hasMore = rows.length === 1000;
        }
        if (!active || !foreground || publishedRoute === route) return;
        publishedRoute = route;
        setLoaded({ sessionId, ownerId, segments: route });
      } catch {
        // Keep the last route visible and retry on the next persisted batch or poll.
      } finally {
        loading = false;
        if (pendingRefresh) {
          pendingRefresh = false;
          void refresh();
        }
      }
    }

    void refresh();
    const appState = AppState.addEventListener('change', next => {
      foreground = next === 'active';
      if (foreground) void refresh();
    });
    const unsubscribe = subscribeToPersistedGpsRoute((writtenOwnerId, writtenSessionId) => {
      if (writtenOwnerId === ownerId && writtenSessionId === sessionId) void refresh();
    });
    const timer = status === 'recording' ? setInterval(() => { void refresh(); }, 2000) : undefined;
    // Lifecycle changes rebuild the route in case the recording cutoff removed evidence.
    return () => { active = false; clearInterval(timer); unsubscribe(); appState.remove(); };
  }, [focused, ownerId, segmentCount, sessionId, status]);

  return loaded && loaded.sessionId === sessionId && loaded.ownerId === ownerId ? loaded.segments : EMPTY_ROUTE;
}
