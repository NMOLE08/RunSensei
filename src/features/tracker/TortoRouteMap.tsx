import { workoutMapStyle } from './workoutMapStyle';
import Constants from 'expo-constants';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Circle, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { useIsFocused } from 'expo-router';
import { AppText } from '@/design/components';
import { trackerColors as colors } from './trackerTheme';
import { useCurrentMapLocation } from './useCurrentMapLocation';
import { physicalGpsRequired } from '@/application/trackerLocationSource';

export type TortoCoordinate = { latitude: number; longitude: number };

export type TortoRouteMapProps = {
  segments?: readonly (readonly TortoCoordinate[])[];
  showUserLocation?: boolean;
  light?: boolean;
  style?: StyleProp<ViewStyle>;
  routeColor?: string;
  viewport?: { top: number; bottom: number; left: number; right: number; expanded: boolean };
};

const EMPTY_ROUTE: readonly (readonly TortoCoordinate[])[] = [];
const LOCATION_ZOOM = { latitudeDelta: 0.008, longitudeDelta: 0.008 };
const WORLD_REGION = { latitude: 0, longitude: 0, latitudeDelta: 140, longitudeDelta: 280 };
const LOCATION_COPY = {
  checking: 'Checking location…',
  permission: 'Enable map location',
  settings: 'Allow location in Settings',
  precise: 'Enable Precise location',
  services: 'Turn on device location',
  acquiring: 'Finding current location…',
  lost: 'Waiting for GPS. Retry',
  weak: 'GPS accuracy is low. Waiting for a better fix…',
  mock: 'Device reported a mock location. Waiting for GPS…',
  emulator: physicalGpsRequired,
  unavailable: 'Could not find your location. Retry',
} as const;

function validPoint(point: TortoCoordinate): boolean {
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude)
    && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}

export function TortoRouteMap({ segments = EMPTY_ROUTE, showUserLocation = false, light = false, viewport, style, routeColor = colors.accent }: TortoRouteMapProps) {
  if (Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidMapsConfigured) {
    return <View style={[styles.container, light && styles.paper, styles.unconfigured, style, viewport && { paddingTop: viewport.top, paddingBottom: viewport.bottom }]}>
      <AppText style={[styles.statusText, light && styles.ink]}>Map unavailable in this Android build</AppText>
    </View>;
  }
  return <ConfiguredRouteMap viewport={viewport} light={light} segments={segments} showUserLocation={showUserLocation} style={style} routeColor={routeColor} />;
}

function ConfiguredRouteMap({ viewport, light, segments, showUserLocation, style, routeColor }: Required<Pick<TortoRouteMapProps, 'light' | 'segments' | 'showUserLocation' | 'routeColor'>> & Pick<TortoRouteMapProps, 'style' | 'viewport'>) {
  const padding = useMemo(() => {
    if (!viewport) return undefined;
    const { top, bottom, left, right } = viewport;
    return { top, bottom, left, right };
  }, [viewport]);
  const chipPosition = viewport && { top: viewport.top + 6, left: viewport.left + 12 };
  const focused = useIsFocused();
  const device = useCurrentMapLocation(showUserLocation && focused);
  const location = device.fix;
  const map = useRef<MapView | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [laidOut, setLaidOut] = useState(false);
  const positioned = useRef(false);
  const [following, setFollowing] = useState(true);
  const lastCenteredLocation = useRef<TortoCoordinate | null>(null);
  const paths = useMemo(() => segments.map(path => path.filter(validPoint)).filter(path => path.length), [segments]);
  const firstPoint = paths[0]?.[0];
  const initialCenter = location ?? firstPoint;

  const centerOnLocation = useCallback((point: TortoCoordinate, duration: number) => {
    map.current?.animateToRegion({ ...point, ...LOCATION_ZOOM }, duration);
    lastCenteredLocation.current = point;
  }, []);

  useEffect(() => {
    if (!mapReady || !laidOut) return;
    if (location && following) {
      const previous = lastCenteredLocation.current;
      if (!previous) centerOnLocation(location, 0);
      else if (previous.latitude !== location.latitude || previous.longitude !== location.longitude) {
        map.current?.animateCamera({ center: location }, { duration: 350 });
        lastCenteredLocation.current = location;
      }
      positioned.current = true;
    } else if (!positioned.current && firstPoint) {
      const points = paths.flat();
      if (points.length === 1) map.current?.animateToRegion({ ...firstPoint, ...LOCATION_ZOOM }, 0);
      else map.current?.fitToCoordinates(points, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false });
      positioned.current = true;
    }
  }, [centerOnLocation, firstPoint, following, laidOut, location, mapReady, paths]);

  const status = device.status === 'ready' && !location ? 'acquiring' : device.status;
  const locationLabel = location?.emulated ? 'Simulated location' : 'GPS location estimate';
  const statusAction = status === 'permission' ? () => { void device.requestPermission(); }
    : status === 'settings' || status === 'precise' ? device.openSettings
    : status === 'services' || status === 'lost' || status === 'unavailable' ? device.retry : undefined;

  return (
    <View style={[styles.container, light && styles.paper, style]} onLayout={({ nativeEvent }) => setLaidOut(nativeEvent.layout.width > 0 && nativeEvent.layout.height > 0)}>
      <MapView
        ref={map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        customMapStyle={viewport ? workoutMapStyle : undefined}
        mapPadding={padding}
        style={StyleSheet.absoluteFill}
        initialRegion={initialCenter ? { ...initialCenter, ...LOCATION_ZOOM } : WORLD_REGION}
        onMapReady={() => setMapReady(true)}
        onPanDrag={() => setFollowing(false)}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        userInterfaceStyle={light ? 'light' : undefined}
        loadingBackgroundColor={light ? '#F6F2EC' : undefined}
        loadingEnabled
        rotateEnabled={false}
        pitchEnabled={false}
      >
        {paths.map((coordinates, index) => coordinates.length > 1 && <Fragment key={index}>
          <Polyline coordinates={coordinates} strokeColor={light ? '#FFFFFF' : '#242621'} strokeWidth={9} lineCap="round" lineJoin="round" zIndex={1} />
          <Polyline coordinates={coordinates} strokeColor={routeColor} strokeWidth={5} lineCap="round" lineJoin="round" zIndex={2} />
        </Fragment>)}
        {viewport && firstPoint && (
          <Marker coordinate={firstPoint} title="Start" anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.startDot} />
          </Marker>
        )}
        {location && <>
          <Circle center={location} radius={location.radiusMeters} strokeColor="#2f6fed99" strokeWidth={1} fillColor="#2f6fed30" />
          <Marker coordinate={location} title={locationLabel} anchor={{ x: 0.5, y: 0.5 }} zIndex={3}>
            <View style={styles.locationDot} />
          </Marker>
        </>}
      </MapView>
      {!viewport?.expanded && showUserLocation && status !== 'ready' && (statusAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={status === 'services' ? 'Check device location again' : undefined} onPress={statusAction} disabled={device.permissionBusy} style={[styles.statusAction, light && styles.chip, chipPosition]}>
          <AppText style={[styles.statusText, light && styles.ink]}>{LOCATION_COPY[status]}</AppText>
        </Pressable>
      ) : <View style={[styles.status, light && styles.chip, chipPosition]}><AppText accessibilityLiveRegion="polite" style={[styles.statusText, light && styles.ink]}>{LOCATION_COPY[status]}</AppText></View>)}
      {!viewport?.expanded && location && (!viewport || location.emulated) && (!light || status === 'ready') && <View pointerEvents="none" style={[styles.status, light && styles.chip, chipPosition]}>
        <AppText style={[styles.statusText, light && styles.ink]}>{locationLabel} · ±{location.radiusMeters} m</AppText>
      </View>}
      {!viewport?.expanded && location && <Pressable accessibilityRole="button" accessibilityLabel="Recenter map on current location" accessibilityHint="Keeps the map centered until you pan it" onPress={() => { centerOnLocation(location, 300); setFollowing(true); }} style={[styles.control, viewport ? { bottom: viewport.bottom + 8, right: viewport.right + 16 } : following && (light ? styles.tracking : styles.controlActive)]}>
        <View style={[styles.recenterDot, light && styles.target]} />
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  startDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#221F1C', borderWidth: 2, borderColor: '#FFFFFF' },
  paper: { backgroundColor: '#F6F2EC' },
  ink: { color: '#241F1B', fontWeight: '600' },
  chip: { backgroundColor: '#FFFFFF', top: 12, bottom: undefined, elevation: 3 },
  tracking: { backgroundColor: '#FFE6D4' },
  target: { borderColor: '#BB400C' },
  unconfigured: { alignItems: 'center', justifyContent: 'center' },
  container: { width: '100%', height: '100%', overflow: 'hidden', backgroundColor: colors.surface },
  status: { position: 'absolute', bottom: 32, left: 12, alignItems: 'flex-start', maxWidth: '80%', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.background },
  statusAction: { position: 'absolute', bottom: 32, left: 12, maxWidth: '85%', borderRadius: 22, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.background },
  statusText: { color: colors.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  control: { position: 'absolute', right: 12, bottom: 32, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: '#fff', elevation: 4 },
  controlActive: { backgroundColor: '#d8e6ff' },
  recenterDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: '#215ac3' },
  locationDot: { width: 21, height: 21, borderRadius: 11, borderWidth: 3, borderColor: '#fff', backgroundColor: '#2f6fed', elevation: 2 },
});
