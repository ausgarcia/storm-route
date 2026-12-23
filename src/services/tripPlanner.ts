import {
  AnalyzedRoute,
  HourlyWeatherSeries,
  LatLon,
  RouteAlternative,
  SampledPoint,
  WeatherAlert,
} from '../types/weather';
import { buildAnalyzedRoute } from './departureAdvisor';
import {
  CachedForecastGrid,
  evaluateForecastFieldAtDeparture,
  fetchCachedForecastGrid,
} from './forecastGrid';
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
  forecastGrid: CachedForecastGrid | null;
}

export interface TripPlanResult {
  cachedRoutes: CachedRouteData[];
  analyzedRoutes: AnalyzedRoute[];
}

/**
 * Computes driving route alternatives, samples ETA waypoints, fetches global
 * Open-Meteo forecasts (route + 2D regional corridor grid) + US NWS alerts,
 * and evaluates hazards.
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
    selectedRoutes.map(async (route, index): Promise<CachedRouteData> => {
      const sampledPoints = sampleRouteWaypoints(route);
      const [hourlyByPoint, alerts, forecastGrid] = await Promise.all([
        fetchBatchHourlyWeather(sampledPoints),
        fetchUsAlertsAlongRoute(sampledPoints),
        // Fetch 2D regional forecast grid for primary route (shared across alternatives)
        index === 0 ? fetchCachedForecastGrid(route, sampledPoints) : Promise.resolve(null),
      ]);
      return { route, sampledPoints, hourlyByPoint, alerts, forecastGrid };
    })
  );

  // Share primary regional grid with alternate routes so switching routes keeps the field instant
  const sharedGrid = cachedRoutes[0]?.forecastGrid ?? null;
  for (const cached of cachedRoutes) {
    if (!cached.forecastGrid) cached.forecastGrid = sharedGrid;
  }

  const analyzedRoutes = reevaluateTripAtDeparture(cachedRoutes, departureDate);
  return { cachedRoutes, analyzedRoutes };
}

/**
 * Re-evaluates all cached routes AND the 2D regional forecast field for a new
 * departure timestamp instantaneously with zero network calls.
 */
export function reevaluateTripAtDeparture(
  cachedRoutes: CachedRouteData[],
  departureDate: Date
): AnalyzedRoute[] {
  return cachedRoutes.map((cached) => {
    const waypoints = cached.sampledPoints.map((pt, idx) =>
      evaluateWaypointAtDeparture(pt, cached.hourlyByPoint[idx], departureDate)
    );
    const analyzed = buildAnalyzedRoute(
      cached.route,
      cached.sampledPoints,
      waypoints,
      cached.alerts,
      departureDate
    );
    analyzed.forecastField = evaluateForecastFieldAtDeparture(
      cached.forecastGrid,
      departureDate,
      cached.route.durationSeconds
    );
    return analyzed;
  });
}
