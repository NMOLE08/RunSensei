import { metersPerDegree } from '../src/domain/tracking/wgs84.ts';
export { metersPerDegree, wgs84Distance } from '../src/domain/tracking/wgs84.ts';

const radians = Math.PI / 180;

export function advanceWgs84(origin, meters, heading) {
  const angle = heading * radians;
  const north = meters * Math.cos(angle);
  const east = meters * Math.sin(angle);
  const initialScale = metersPerDegree(origin.latitude);
  const midpointScale = metersPerDegree(origin.latitude + north / initialScale.north / 2);
  return {
    latitude: origin.latitude + north / midpointScale.north,
    longitude: origin.longitude + east / midpointScale.east,
  };
}
