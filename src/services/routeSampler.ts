import { RoadClass, RouteAlternative, SampledPoint } from '../types/weather';

function lookupRoadClass(route: RouteAlternative, distMeters: number): RoadClass {
  if (route.roadSegments && route.roadSegments.length > 0) {
    for (const seg of route.roadSegments) {
      if (distMeters <= seg.endDistanceMeters) return seg.roadClass;
    }
    return route.roadSegments[route.roadSegments.length - 1].roadClass;
  }
  const avgSpeedKmh =
    route.durationSeconds > 0 ? (route.distanceMeters / route.durationSeconds) * 3.6 : 0;
  if (avgSpeedKmh >= 90) return 'motorway';
  if (avgSpeedKmh >= 60) return 'primary';
  return 'local';
}

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Samples a driving route at evenly spaced time intervals (targeting ~15-20 min
 * between waypoints, clamped between 3 and maxPoints) and slices the route polyline
 * into contiguous segments so each segment can be colored by its arrival weather.
 */
export function sampleRouteWaypoints(
  route: RouteAlternative,
  options?: { targetIntervalSeconds?: number; maxPoints?: number }
): SampledPoint[] {
  const coords = route.coordinates;
  if (coords.length === 0) return [];
  if (coords.length === 1) {
    return [
      {
        index: 0,
        lat: coords[0][0],
        lon: coords[0][1],
        distanceMeters: 0,
        elapsedSeconds: 0,
        segmentCoordinates: [coords[0]],
      },
    ];
  }

  const targetInterval = options?.targetIntervalSeconds ?? 1200; // 20 minutes
  const maxPoints = options?.maxPoints ?? 18;

  // Compute cumulative distance along polyline
  const cumDist: number[] = new Array(coords.length).fill(0);
  for (let i = 1; i < coords.length; i++) {
    cumDist[i] =
      cumDist[i - 1] +
      haversineMeters(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  }

  const totalPolylineDist = cumDist[cumDist.length - 1];
  const desiredCount = Math.min(
    maxPoints,
    Math.max(3, Math.ceil(route.durationSeconds / targetInterval) + 1)
  );

  // Pick coordinate indices closest to each evenly spaced distance fraction
  const sampleCoordIndices: number[] = [0];
  let cursor = 0;
  for (let s = 1; s < desiredCount - 1; s++) {
    const targetDist = (totalPolylineDist * s) / (desiredCount - 1);
    while (cursor < cumDist.length - 2 && cumDist[cursor + 1] < targetDist) {
      cursor++;
    }
    // Choose closer between cursor and cursor + 1
    const nextIdx =
      Math.abs(cumDist[cursor + 1] - targetDist) < Math.abs(cumDist[cursor] - targetDist)
        ? cursor + 1
        : cursor;

    if (nextIdx > sampleCoordIndices[sampleCoordIndices.length - 1]) {
      sampleCoordIndices.push(nextIdx);
    }
  }
  if (sampleCoordIndices[sampleCoordIndices.length - 1] !== coords.length - 1) {
    sampleCoordIndices.push(coords.length - 1);
  }

  const sampled: SampledPoint[] = [];
  for (let i = 0; i < sampleCoordIndices.length; i++) {
    const coordIdx = sampleCoordIndices[i];
    const nextCoordIdx =
      i < sampleCoordIndices.length - 1 ? sampleCoordIndices[i + 1] : coordIdx;

    const fraction =
      totalPolylineDist > 0 ? cumDist[coordIdx] / totalPolylineDist : i / Math.max(1, sampleCoordIndices.length - 1);

    const segmentCoordinates =
      i < sampleCoordIndices.length - 1
        ? simplifySegment(coords.slice(coordIdx, nextCoordIdx + 1), 60)
        : [coords[coordIdx]];

    const distAtPoint = route.distanceMeters * fraction;
    sampled.push({
      index: i,
      lat: coords[coordIdx][0],
      lon: coords[coordIdx][1],
      distanceMeters: distAtPoint,
      elapsedSeconds: route.durationSeconds * fraction,
      segmentCoordinates,
      roadClass: lookupRoadClass(route, distAtPoint),
    });
  }

  return sampled;
}

/** Downsamples long polyline segments to keep map rendering smooth on mobile WebView. */
function simplifySegment(
  points: [number, number][],
  maxVertices: number
): [number, number][] {
  if (points.length <= maxVertices) return points;
  const result: [number, number][] = [points[0]];
  const step = (points.length - 1) / (maxVertices - 1);
  for (let i = 1; i < maxVertices - 1; i++) {
    result.push(points[Math.round(i * step)]);
  }
  result.push(points[points.length - 1]);
  return result;
}
