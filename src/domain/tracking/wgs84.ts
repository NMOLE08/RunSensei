interface Coordinates { latitude: number; longitude: number; }

// Local WGS84 metric for consecutive GPS fixes. The midpoint approximation
// avoids an iterative geodesic solve on meter-scale segments.
const radians = Math.PI / 180;
const semiMajorMeters = 6378137;
const flattening = 1 / 298.257223563;
const eccentricitySquared = flattening * (2 - flattening);

export function metersPerDegree(latitude: number) {
  const angle = latitude * radians;
  const denominator = Math.sqrt(1 - eccentricitySquared * Math.sin(angle) ** 2);
  return {
    north: radians * semiMajorMeters * (1 - eccentricitySquared) / denominator ** 3,
    east: radians * semiMajorMeters * Math.cos(angle) / denominator,
  };
}

export function wgs84Distance(a: Coordinates, b: Coordinates) {
  const scale = metersPerDegree((a.latitude + b.latitude) / 2);
  const longitudeDelta = (b.longitude - a.longitude + 540) % 360 - 180;
  return Math.hypot((b.latitude - a.latitude) * scale.north, longitudeDelta * scale.east);
}
