import type { ReactElement, ReactNode } from 'react';
import { TortoRouteMap } from '@/features/tracker/TortoRouteMap';
import { workoutMapStyle } from '@/features/tracker/workoutMapStyle';

jest.mock('expo-constants', () => ({ expoConfig: { extra: { androidMapsConfigured: true } } }));
jest.mock('react-native-maps', () => ({
  __esModule: true, default: 'MapView', Marker: 'Marker', Circle: 'Circle',
  Polyline: 'Polyline', PROVIDER_GOOGLE: 'google',
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/design/components', () => ({ AppText: 'AppText' }));
jest.mock('@/features/tracker/useCurrentMapLocation', () => ({
  useCurrentMapLocation: () => ({ status: 'ready', fix: { latitude: 50, longitude: 0, radiusMeters: 10 } }),
}));
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useState: (value: unknown) => [value, jest.fn()],
  useCallback: (callback: unknown) => callback,
  useMemo: (compute: () => unknown) => compute(),
  useRef: (current: unknown) => ({ current }),
  useEffect: jest.fn(),
}));

function tree(node: ReactNode): ReactElement<Record<string, unknown> & { children?: ReactNode }>[] {
  if (Array.isArray(node)) return node.flatMap(tree);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as ReactElement<Record<string, unknown> & { children?: ReactNode }>;
  return [element, ...tree(element.props.children)];
}

test.each([false, true])('keeps the live native map and disconnected route segments in Stats=%s', expanded => {
  const segments = [[0, 1], [3, 4]].map(xs => xs.map(longitude => ({ latitude: 50, longitude })));
  const padding = { top: 136, bottom: 310, left: 0, right: 0 };
  const element = TortoRouteMap({
    segments, light: true, showUserLocation: true, routeColor: '#FF5B0A', viewport: { ...padding, expanded },
  });
  const nodes = tree(element.type(element.props));
  const maps = nodes.filter(node => node.type === 'MapView');
  expect(maps).toHaveLength(1);
  expect(maps[0].props.mapPadding).toEqual(padding);
  expect(maps[0].props.customMapStyle).toBe(workoutMapStyle);
  const paths = nodes.filter(node => node.type === 'Polyline' && node.props.strokeColor === '#FF5B0A');
  expect(paths.map(p => p.props.coordinates)).toEqual(segments);
  expect(nodes.some(node => node.props.accessibilityLabel === 'Recenter map on current location')).toBe(!expanded);
});
