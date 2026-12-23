import {
  AnalyzedRoute,
  HourlyWeatherSeries,
  LatLon,
  RouteAlternative,
  SampledPoint,
  WeatherAlert,
} from '../types/weather';
import { buildAnalyzedRoute } from './departureAdvisor';
import { sampleRouteWaypoints } from './routeSampler';
import { fetchDrivingRoutes } from './routing';
import {
  evaluateWaypointAtDeparture,
  fetchBatchHourlyWeather,
  fetchUsAlertsAlongRoute,
} from './weather';

export interface CachedRouteData {
  route: RouteAlternative;
  sampledPoints: SampledPoint[];
  hourlyByPoint: HourlyWeatherSeries[];
  alerts: WeatherAlert[];
}

export interface TripPlanResult {
  cachedRoutes: CachedRouteData[];
  analyzedRoutes: AnalyzedRoute[];
}

/**
 * Computes driving route alternatives, samples ETA waypoints, fetches global
 * Open-Meteo forecasts (1 batch per route) + US NWS alerts, and evaluates hazards.
 */
export async function planWeatherAwareTrip(
  origin: LatLon,
  destination: LatLon,
  departureDate: Date
): Promise<TripPlanResult> {
  const routes = await fetchDrivingRoutes(origin, destination);

  // Analyze up to 2 route alternatives in parallel for fast comparison
  const selectedRoutes = routes.slice(0, 2);

  const cachedRoutes = await Promise.all(
    selectedRoutes.map(async (route): Promise<CachedRouteData> => {
      const sampledPoints = sampleRouteWaypoints(route);
      const [hourlyByPoint, alerts] = await Promise.all([
        fetchBatchHourlyWeather(sampledPoints),
        fetchUsAlertsAlongRoute(sampledPoints),
      ]);
      return { route, sampledPoints, hourlyByPoint, alerts };
    })
  );

  const analyzedRoutes = reevaluateTripAtDeparture(cachedRoutes, departureDate);
  return { cachedRoutes, analyzedRoutes };
}

/**
 * Re-evaluates all cached routes for a new departure timestamp instantaneously
 * with zero network calls.
 */
export function reevaluateTripAtDeparture(
  cachedRoutes: CachedRouteData[],
  departureDate: Date
): AnalyzedRoute[] {
  return cachedRoutes.map((cached) => {
    const waypoints = cached.sampledPoints.map((pt, idx) =>
      evaluateWaypointAtDeparture(pt, cached.hourlyByPoint[idx], departureDate)
    );
    return buildAnalyzedRoute(
      cached.route,
      cached.sampledPoints,
      waypoints,
      cached.alerts,
      departureDate
    );
  });
}
