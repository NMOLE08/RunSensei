import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { deleteTrackerHistoryItem, openPendingResearchCheckins, openTrackerHistory, type PendingResearchCheckin, type TrackerHistoryItem } from '@/application/trackerHistory';

export function useTrackerHistory() {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'unavailable'; items: TrackerHistoryItem[]; pendingCheckins: PendingResearchCheckin[]; cloudUnavailable: boolean }>({ status: 'loading', items: [], pendingCheckins: [], cloudUnavailable: false });
  const read = useCallback(async () => {
    try {
      const [items, pendingCheckins] = await Promise.all([openTrackerHistory(), openPendingResearchCheckins()]);
      setState({ status: 'ready', items, pendingCheckins, cloudUnavailable: false });
    } catch {
      try {
        const [items, pendingCheckins] = await Promise.all([openTrackerHistory(false), openPendingResearchCheckins()]);
        setState({ status: 'ready', items, pendingCheckins, cloudUnavailable: true });
      } catch { setState({ status: 'unavailable', items: [], pendingCheckins: [], cloudUnavailable: true }); }
    }
  }, []);
  const reload = useCallback(() => { setState((value) => ({ ...value, status: 'loading' })); void read(); }, [read]);
  const remove = useCallback(async (id: string) => { await deleteTrackerHistoryItem(id); await read(); }, [read]);
  useFocusEffect(useCallback(() => { void read(); }, [read]));
  return { ...state, reload, remove };
}
