import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getTrackerUnits, saveTrackerUnits } from '@/application/trackerPreferences';
import type { UnitSystem } from '@/domain/training/entities';

export function useTrackerUnits() {
  const [units, updateUnits] = useState<UnitSystem>('metric');
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'unavailable'>('loading');
  const revision = useRef(0);
  const mounted = useRef(true);
  const saving = useRef(false);
  const pendingSave = useRef<Promise<void> | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; revision.current += 1; }; }, []);
  useFocusEffect(useCallback(() => {
    const current = ++revision.current;
    const read = async () => { await pendingSave.current?.catch(() => undefined); return getTrackerUnits(); };
    void read().then(value => { if (mounted.current && current === revision.current) { updateUnits(value); setStatus('ready'); } }).catch(() => { if (mounted.current && current === revision.current) setStatus('unavailable'); });
    return () => { revision.current += 1; };
  }, []));
  const setUnits = useCallback(async (value: UnitSystem) => {
    if (saving.current) return;
    saving.current = true;
    const current = ++revision.current;
    setStatus('saving');
    try {
      const write = saveTrackerUnits(value);
      pendingSave.current = write;
      await write;
      if (mounted.current && current === revision.current) { updateUnits(value); setStatus('ready'); }
    } catch {
      if (mounted.current && current === revision.current) setStatus('unavailable');
    } finally { saving.current = false; pendingSave.current = null; }
  }, []);
  return { units, setUnits, status };
}
