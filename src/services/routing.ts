import { LatLon, RouteAlternative } from '../types/weather';

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: {
    coordinates: [number, number][]; // [lon, lat]
  };
  legs?: Array<{
    summary?: string;
  }>;
}

interface OsrmResponse {
  code: string;
  message?: string;
  routes?: OsrmRoute[];
}

export async function fetchDrivingRoutes(
  origin: LatLon,
  destination: LatLon
): Promise<RouteAlternative[]> {
  const coords = `${origin.lon.toFixed(5)},${origin.lat.toFixed(5)};${destination.lon.toFixed(
    5
  )},${destination.lat.toFixed(5)}`;

  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&alternatives=true&steps=false`;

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
    };
  });
}
