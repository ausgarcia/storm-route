import {
  ForecastFieldOverlay,
  HourlyWeatherSeries,
  RouteAlternative,
  SampledPoint,
} from '../types/weather';
import { formatClockTime } from '../utils/format';
import { fetchBatchHourlyWeather, findClosestHourIndex } from './weather';
import {
  assessResidualRoadHazard,
  classifyDrivingHazard,
} from './weatherClassifier';

export interface CachedForecastGrid {
  bounds: [[number, number], [number, number]];
  rows: number;
  cols: number;
  gridPoints: SampledPoint[];
  hourlyByCell: HourlyWeatherSeries[];
}

const GRID_ROWS = 5;
const GRID_COLS = 5;

/**
 * Builds a padded 5x5 regional coordinate grid around a driving route.
 * Each cell inherits the elapsedSeconds of the nearest route waypoint so the
 * 2D weather field is time-synced to when the driver actually passes that corridor.
 */
export function buildRegionalGridPoints(
  route: RouteAlternative,
  routeWaypoints: SampledPoint[],
  rows = GRID_ROWS,
  cols = GRID_COLS
): { bounds: [[number, number], [number, number]]; gridPoints: SampledPoint[] } {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  const sourceCoords =
    route.coordinates.length > 0
      ? route.coordinates
      : routeWaypoints.map((w) => [w.lat, w.lon] as [number, number]);

  for (const [lat, lon] of sourceCoords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }

  const latSpan = Math.max(0.5, maxLat - minLat);
  const lonSpan = Math.max(0.5, maxLon - minLon);
  const padLat = Math.max(0.65, latSpan * 0.42);
  const padLon = Math.max(0.75, lonSpan * 0.42);

  const south = Math.max(-85, minLat - padLat);
  const north = Math.min(85, maxLat + padLat);
  const west = Math.max(-179.5, minLon - padLon);
  const east = Math.min(179.5, maxLon + padLon);

  const gridPoints: SampledPoint[] = [];
  let idx = 0;

  for (let r = 0; r < rows; r++) {
    const lat = south + ((north - south) * r) / Math.max(1, rows - 1);
    for (let c = 0; c < cols; c++) {
      const lon = west + ((east - west) * c) / Math.max(1, cols - 1);

      // Match cell to nearest route waypoint ETA so storm position matches drive time
      let nearestElapsed = route.durationSeconds / 2;
      let bestDistSq = Infinity;
      for (const wp of routeWaypoints) {
        const dLat = wp.lat - lat;
        const dLon = wp.lon - lon;
        const distSq = dLat * dLat + dLon * dLon;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          nearestElapsed = wp.elapsedSeconds;
        }
      }

      gridPoints.push({
        index: idx++,
        lat,
        lon,
        distanceMeters: 0,
        elapsedSeconds: nearestElapsed,
        segmentCoordinates: [[lat, lon]],
      });
    }
  }

  return {
    bounds: [
      [south, west],
      [north, east],
    ],
    gridPoints,
  };
}

/**
 * Fetches hourly forecasts for the entire 5x5 regional grid in one batch Open-Meteo call.
 */
export async function fetchCachedForecastGrid(
  route: RouteAlternative,
  routeWaypoints: SampledPoint[]
): Promise<CachedForecastGrid | null> {
  try {
    const { bounds, gridPoints } = buildRegionalGridPoints(route, routeWaypoints);
    const hourlyByCell = await fetchBatchHourlyWeather(gridPoints);
    return {
      bounds,
      rows: GRID_ROWS,
      cols: GRID_COLS,
      gridPoints,
      hourlyByCell,
    };
  } catch {
    return null;
  }
}

/**
 * Maps a single cell's weather metrics into a continuous [0, 1] storm intensity
 * suitable for smooth Windy/NEXRAD-style gradient visualization.
 */
export function computeCellIntensity(params: {
  weatherCode: number;
  temperatureC: number;
  precipitationMm: number;
  snowfallCm: number;
  windSpeedKmh: number;
  windGustsKmh: number;
  visibilityMeters: number;
}): number {
  const {
    weatherCode,
    temperatureC,
    precipitationMm,
    snowfallCm,
    windSpeedKmh,
    windGustsKmh,
    visibilityMeters,
  } = params;

  let intensity = 0;

  // Precipitation rate signal (rain/mix)
  if (precipitationMm > 0.05) {
    const precipScore = Math.min(1, Math.pow(precipitationMm / 8.5, 0.62));
    intensity = Math.max(intensity, 0.16 + precipScore * 0.84);
  }

  // Snowfall signal
  if (snowfallCm > 0.05) {
    const snowScore = Math.min(1, Math.pow(snowfallCm / 2.2, 0.65));
    intensity = Math.max(intensity, 0.25 + snowScore * 0.75);
  }

  // Wind gusts signal
  const peakWind = Math.max(windSpeedKmh, windGustsKmh);
  if (peakWind >= 40) {
    const windScore = Math.min(1, (peakWind - 38) / 52);
    intensity = Math.max(intensity, 0.18 + windScore * 0.72);
  }

  // Visibility / fog signal
  if (visibilityMeters > 0 && visibilityMeters < 4500) {
    const visScore = Math.min(1, (4500 - visibilityMeters) / 4000);
    intensity = Math.max(intensity, 0.22 + visScore * 0.62);
  }

  // Guarantee severity floor matches route classification
  const classified = classifyDrivingHazard(params);
  if (classified.severity === 'severe') intensity = Math.max(intensity, 0.88);
  else if (classified.severity === 'warning') intensity = Math.max(intensity, 0.62);
  else if (classified.severity === 'advisory') intensity = Math.max(intensity, 0.34);

  return Math.max(0, Math.min(1, Number(intensity.toFixed(3))));
}

/**
 * Evaluates the cached 2D regional grid at any departure time (zero network calls).
 */
export function evaluateForecastFieldAtDeparture(
  grid: CachedForecastGrid | null,
  departureDate: Date,
  durationSeconds: number
): ForecastFieldOverlay | null {
  if (!grid) return null;

  const values = grid.gridPoints.map((pt, i) => {
    const series = grid.hourlyByCell[i];
    if (!series || series.time.length === 0) return 0;
    const etaDate = new Date(departureDate.getTime() + pt.elapsedSeconds * 1000);
    const idx = findClosestHourIndex(series.time, etaDate);

    const activeIntensity = computeCellIntensity({
      weatherCode: series.weatherCode[idx] ?? 0,
      temperatureC: series.temperatureC[idx] ?? 15,
      precipitationMm: series.precipitationMm[idx] ?? 0,
      snowfallCm: series.snowfallCm[idx] ?? 0,
      windSpeedKmh: series.windSpeedKmh[idx] ?? 0,
      windGustsKmh: series.windGustsKmh[idx] ?? 0,
      visibilityMeters: series.visibilityMeters[idx] ?? 24000,
    });
    const residual = assessResidualRoadHazard(series, idx, {
      lat: pt.lat,
      lon: pt.lon,
      roadClass: 'primary',
    });
    return Math.max(activeIntensity, residual.intensity);
  });

  const arrivalIso = new Date(
    departureDate.getTime() + durationSeconds * 1000
  ).toISOString();

  return {
    bounds: grid.bounds,
    rows: grid.rows,
    cols: grid.cols,
    values,
    timeLabel: `${formatClockTime(departureDate.toISOString())} – ${formatClockTime(
      arrivalIso
    )}`,
  };
}
