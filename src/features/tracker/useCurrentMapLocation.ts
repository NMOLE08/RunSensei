import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { GPS_FILTER } from '@/domain/tracking/metrics';
import { isAndroidEmulator } from '@/application/trackerLocationSource';
import { createMapLocationEstimate, type MapLocationEstimate } from './mapLocationEstimate';

type Status = 'checking' | 'permission' | 'settings' | 'precise' | 'services' | 'acquiring' | 'ready' | 'lost' | 'weak' | 'mock' | 'emulator' | 'unavailable';
type MapLocation = Location.LocationObject & {
  directGps?: boolean;
  emulatedGps?: boolean;
  gpsElapsedRealtimeMs?: number;
  coords: Location.LocationObjectCoords & { gpsSpeedAccuracy?: number };
};
const MAX_FIX_AGE_MS = 15000;
const INITIAL_FIX_TIMEOUT_MS = 25000;
const MAX_RECOVERY_FIX_INTERVAL_MS = 4000;

function subscribeToAppState(callback: () => void): () => void {
  const listener = AppState.addEventListener('change', callback);
  return () => listener.remove();
}

function isAppActive() {
  return AppState.currentState === 'active' || AppState.currentState === null;
}

export function useCurrentMapLocation(enabled: boolean) {
  const active = useSyncExternalStore(subscribeToAppState, isAppActive, isAppActive);
  const shouldObserve = enabled && active;
  const [previouslyObserved, setPreviouslyObserved] = useState(shouldObserve);
  const [status, setStatus] = useState<Status>('checking');
  const [fix, setFix] = useState<MapLocationEstimate | null>(null);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  if (previouslyObserved !== shouldObserve) {
    setPreviouslyObserved(shouldObserve);
    setFix(null);
    setStatus('checking');
  }

  useEffect(() => {
    if (!shouldObserve) return;
    let observing = true;
    let subscription: Location.LocationSubscription | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let lastTimestamp = 0;
    let displayingFix = false;
    let weakSignal = false;
    let recoveryCount = 0;
    let previousGoodObservation = 0;
    let hasLostFix = false;
    const estimate = createMapLocationEstimate();

    const loseFix = (reason: 'weak' | 'lost' | 'mock' | 'emulator' | 'unavailable') => {
      clearTimeout(expiry);
      estimate.clear();
      displayingFix = false;
      hasLostFix = true;
      recoveryCount = 0;
      setFix(null);
      setStatus(reason);
    };

    const showUnavailable = () => {
      if (!observing) return;
      loseFix('unavailable');
    };

    async function observe() {
      if (isAndroidEmulator()) {
        loseFix('emulator');
        return;
      }
      const permission = await Location.getForegroundPermissionsAsync();
      if (!observing) return;
      if (!permission.granted) {
        setStatus(permission.canAskAgain ? 'permission' : 'settings');
        return;
      }
      if (permission.android?.accuracy === 'coarse' || permission.ios?.accuracy === 'reduced') {
        setStatus('precise');
        return;
      }
      const provider = await Location.getProviderStatusAsync();
      if (!observing) return;
      const android = Platform.OS === 'android';
      if (!provider.locationServicesEnabled || (android && provider.gpsAvailable === false)) {
        setStatus('services');
        return;
      }
      setStatus('acquiring');
      expiry = setTimeout(() => loseFix(weakSignal ? 'weak' : 'lost'), INITIAL_FIX_TIMEOUT_MS);
      const requestedAt = Date.now();
      const options: Location.LocationOptions & { directGnss?: boolean } = {
        accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0, mayShowUserSettingsDialog: false,
        ...(android ? { directGnss: true } : {}),
      };
      subscription = await Location.watchPositionAsync(
        options,
        ({ coords, timestamp, mocked, directGps, emulatedGps, gpsElapsedRealtimeMs }: MapLocation) => {
          if (!observing || !Number.isFinite(coords.latitude) || Math.abs(coords.latitude) > 90
            || !Number.isFinite(coords.longitude) || Math.abs(coords.longitude) > 180) return;

          // Android already filters the direct GPS feed against its monotonic
          // subscription time. The receiver's wall clock can differ from JS.
          const observationTime = android ? gpsElapsedRealtimeMs : timestamp;
          if (observationTime === undefined || !Number.isFinite(observationTime) || observationTime <= lastTimestamp) return;
          const age = android ? 0 : Math.max(0, Date.now() - timestamp);
          if (android ? !directGps : timestamp < requestedAt || age >= MAX_FIX_AGE_MS) return;
          lastTimestamp = observationTime;
          if (mocked || emulatedGps) {
            loseFix(emulatedGps ? 'emulator' : 'mock');
            return;
          }
          const accuracy = coords.accuracy;
          if (accuracy === null || !Number.isFinite(accuracy) || accuracy <= 0 || accuracy > GPS_FILTER.maxAccuracyMeters) {
            weakSignal = true;
            recoveryCount = 0;
            if (!displayingFix) setStatus('weak');
            return;
          }

          weakSignal = false;
          if (observationTime - previousGoodObservation > MAX_RECOVERY_FIX_INTERVAL_MS) recoveryCount = 0;
          previousGoodObservation = observationTime;
          if (hasLostFix && !displayingFix && ++recoveryCount < 2) return;
          const speed = coords.speed ?? 0;
          const speedError = coords.gpsSpeedAccuracy;
          const moving = speedError !== undefined && Number.isFinite(speedError) && speedError >= 0
            ? speed - speedError >= 0.5
            : speed >= 1;
          setFix(estimate.update({ latitude: coords.latitude, longitude: coords.longitude, accuracyMeters: accuracy, emulated: !!emulatedGps, moving }));
          setStatus('ready');
          displayingFix = true;
          clearTimeout(expiry);
          expiry = setTimeout(() => {
            loseFix(weakSignal ? 'weak' : 'lost');
          }, MAX_FIX_AGE_MS - age);
        },
        showUnavailable,
      );
      if (!observing) subscription.remove();
    }

    void observe().catch(showUnavailable);
    return () => {
      observing = false;
      clearTimeout(expiry);
      subscription?.remove();
    };
  }, [attempt, shouldObserve]);

  const retry = () => { setFix(null); setStatus('checking'); setAttempt(value => value + 1); };
  const requestPermission = async () => {
    if (permissionBusy) return;
    setPermissionBusy(true);
    try {
      await Location.requestForegroundPermissionsAsync();
      retry();
    } catch {
      setStatus('unavailable');
    } finally {
      setPermissionBusy(false);
    }
  };
  const openSettings = () => { void Linking.openSettings().catch(() => setStatus('unavailable')); };

  return { fix: shouldObserve ? fix : null, status, permissionBusy, requestPermission, openSettings, retry };
}
