import { LatLon, RoadClass, RouteAlternative, RouteRoadSegment } from '../types/weather';

interface OsrmStep {
  distance?: number;
  duration?: number;
  name?: string;
  ref?: string;
}

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: {
    coordinates: [number, number][]; // [lon, lat]
  };
  legs?: Array<{
    summary?: string;
    steps?: OsrmStep[];
  }>;
}

interface OsrmResponse {
  code: string;
  message?: string;
  routes?: OsrmRoute[];
}

function classifyOsrmStep(step: OsrmStep): RoadClass {
  const ref = (step.ref ?? '').trim();
  const name = (step.name ?? '').trim();
  const dist = step.distance ?? 0;
  const dur = step.duration ?? 0;
  const speedKmh = dur > 0 ? (dist / dur) * 3.6 : 0;

  if (
    /\b(I|IS)[-\s]?\d+/i.test(ref) ||
    /^(M|A)\d+\b/.test(ref) ||
    /\b(Interstate|Freeway|Expressway|Turnpike|Motorway|Autobahn|Parkway)\b/i.test(name) ||
    (dist >= 1500 && speedKmh >= 92)
  ) {
    return 'motorway';
  }

  if (
    /\b(US|SR|SH|HWY|RT|ROUTE|RN|N)\b/i.test(ref) ||
    /\b(Highway|Hwy|Route|Boulevard)\b/i.test(name) ||
    (dist >= 800 && speedKmh >= 62)
  ) {
    return 'primary';
  }

  return 'local';
}

function extractRoadSegments(route: OsrmRoute): RouteRoadSegment[] {
  const steps = route.legs?.flatMap((leg) => leg.steps ?? []) ?? [];
  if (steps.length === 0) return [];

  const segments: RouteRoadSegment[] = [];
  let cumDist = 0;
  for (const step of steps) {
    const dist = Math.max(0, step.distance ?? 0);
    if (dist === 0) continue;
    cumDist += dist;
    const roadClass = classifyOsrmStep(step);
    const prev = segments[segments.length - 1];
    if (prev && prev.roadClass === roadClass) {
      prev.endDistanceMeters = cumDist;
    } else {
      segments.push({ endDistanceMeters: cumDist, roadClass });
    }
  }
  return segments;
}

export async function fetchDrivingRoutes(
  origin: LatLon,
  destination: LatLon
): Promise<RouteAlternative[]> {
  const coords = `${origin.lon.toFixed(5)},${origin.lat.toFixed(5)};${destination.lon.toFixed(
    5
  )},${destination.lat.toFixed(5)}`;

  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&alternatives=true&steps=true`;

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Routing service returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as OsrmResponse;
  if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
    throw new Error(data.message || 'No drivable route found between these locations.');
  }

  return data.routes.slice(0, 3).map((route, index) => {
    // Convert GeoJSON [lon, lat] to Leaflet [lat, lon]
    const latLonCoords: [number, number][] = route.geometry.coordinates.map(
      ([lon, lat]) => [lat, lon]
    );
    const summary = route.legs?.[0]?.summary?.trim() || `Route ${index + 1}`;
    return {
      id: `route_${index}_${Math.round(route.distance)}`,
      index,
      summary,
      distanceMeters: route.distance,
      durationSeconds: route.duration,
      coordinates: latLonCoords,
      roadSegments: extractRoadSegments(route),
    };
  });
}
