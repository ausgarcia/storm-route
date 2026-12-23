import {
  HourlyWeatherSeries,
  SampledPoint,
  WeatherAlert,
  WaypointForecast,
} from '../types/weather';
import {
  assessResidualRoadHazard,
  classifyDrivingHazard,
  elevateSeverity,
} from './weatherClassifier';

interface OpenMeteoLocationPayload {
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation?: number[];
    rain?: number[];
    snowfall?: number[];
    snow_depth?: number[];
    weather_code?: number[];
    wind_speed_10m?: number[];
    wind_gusts_10m?: number[];
    visibility?: number[];
    precipitation_probability?: number[];
  };
}

/**
 * Fetches global hourly forecasts for all sampled route points in a SINGLE
 * batched Open-Meteo request (no API key required).
 */
export async function fetchBatchHourlyWeather(
  points: SampledPoint[]
): Promise<HourlyWeatherSeries[]> {
  if (points.length === 0) return [];

  const lats = points.map((p) => p.lat.toFixed(4)).join(',');
  const lons = points.map((p) => p.lon.toFixed(4)).join(',');

  const params = new URLSearchParams({
    latitude: lats,
    longitude: lons,
    hourly: [
      'temperature_2m',
      'precipitation',
      'rain',
      'snowfall',
      'snow_depth',
      'weather_code',
      'wind_speed_10m',
      'wind_gusts_10m',
      'visibility',
      'precipitation_probability',
    ].join(','),
    timezone: 'GMT',
    past_hours: '24',
    forecast_days: '4',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });

  if (!res.ok) {
    throw new Error(`Weather service returned HTTP ${res.status}`);
  }

  const raw = (await res.json()) as OpenMeteoLocationPayload | OpenMeteoLocationPayload[];
  const list = Array.isArray(raw) ? raw : [raw];

  return points.map((_, idx) => {
    const h = list[idx]?.hourly ?? {};
    return {
      time: h.time ?? [],
      temperatureC: h.temperature_2m ?? [],
      precipitationMm: h.precipitation ?? [],
      rainMm: h.rain ?? [],
      snowfallCm: h.snowfall ?? [],
      snowDepthMeters: h.snow_depth ?? [],
      weatherCode: h.weather_code ?? [],
      windSpeedKmh: h.wind_speed_10m ?? [],
      windGustsKmh: h.wind_gusts_10m ?? [],
      visibilityMeters: h.visibility ?? [],
      precipProbability: h.precipitation_probability ?? [],
    };
  });
}

/**
 * Finds the hourly index closest to a given UTC Date in an Open-Meteo GMT time array.
 */
export function findClosestHourIndex(times: string[], targetDate: Date): number {
  if (times.length === 0) return 0;
  const targetMs = targetDate.getTime();
  let bestIdx = 0;
  let bestDiff = Infinity;

  for (let i = 0; i < times.length; i++) {
    // Open-Meteo returns "YYYY-MM-DDTHH:00" in GMT when timezone=GMT
    const ms = Date.parse(times[i].endsWith('Z') ? times[i] : `${times[i]}Z`);
    if (Number.isNaN(ms)) continue;
    const diff = Math.abs(ms - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function evaluateWaypointAtDeparture(
  point: SampledPoint,
  series: HourlyWeatherSeries,
  departureDate: Date
): WaypointForecast {
  const etaDate = new Date(departureDate.getTime() + point.elapsedSeconds * 1000);
  const idx = findClosestHourIndex(series.time, etaDate);

  const temperatureC = series.temperatureC[idx] ?? 15;
  const precipitationMm = series.precipitationMm[idx] ?? 0;
  const rainMm = series.rainMm[idx] ?? 0;
  const snowfallCm = series.snowfallCm[idx] ?? 0;
  const weatherCode = series.weatherCode[idx] ?? 0;
  const windSpeedKmh = series.windSpeedKmh[idx] ?? 0;
  const windGustsKmh = series.windGustsKmh[idx] ?? windSpeedKmh;
  const visibilityMeters = series.visibilityMeters[idx] ?? 24000;
  const precipProbability = series.precipProbability[idx] ?? 0;

  const classified = classifyDrivingHazard({
    weatherCode,
    temperatureC,
    precipitationMm,
    snowfallCm,
    windSpeedKmh,
    windGustsKmh,
    visibilityMeters,
  });

  const residual = assessResidualRoadHazard(series, idx, {
    lat: point.lat,
    lon: point.lon,
    roadClass: point.roadClass,
  });
  const finalSeverity = elevateSeverity(classified.severity, residual.severity);
  const finalReasons =
    residual.reason && !classified.reasons.includes(residual.reason)
      ? [...classified.reasons, residual.reason]
      : classified.reasons;

  return {
    index: point.index,
    lat: point.lat,
    lon: point.lon,
    distanceMeters: point.distanceMeters,
    elapsedSeconds: point.elapsedSeconds,
    etaIso: etaDate.toISOString(),
    segmentCoordinates: point.segmentCoordinates,
    temperatureC,
    precipitationMm,
    rainMm,
    snowfallCm,
    weatherCode,
    conditionLabel: classified.conditionLabel,
    conditionIcon: classified.conditionIcon,
    windSpeedKmh,
    windGustsKmh,
    visibilityMeters,
    precipProbability,
    severity: finalSeverity,
    hazardReasons: finalReasons,
    hourlySeries: series,
  };
}

/** Rough bounding check for US territories where NOAA/NWS alerts API applies. */
function isRoughlyInUS(lat: number, lon: number): boolean {
  const continental = lat >= 24.0 && lat <= 49.6 && lon >= -125.0 && lon <= -66.5;
  const alaska = lat >= 51.0 && lat <= 71.5 && lon >= -179.0 && lon <= -129.0;
  const hawaii = lat >= 18.8 && lat <= 22.4 && lon >= -160.5 && lon <= -154.5;
  return continental || alaska || hawaii;
}

interface NwsFeature {
  id?: string;
  properties?: {
    id?: string;
    event?: string;
    severity?: WeatherAlert['severity'];
    headline?: string;
    areaDesc?: string;
    onset?: string;
    expires?: string;
  };
}

/**
 * Fetches official NOAA/NWS severe weather alerts for US waypoints (up to 5 spread samples).
 * Returns [] silently outside the US or if NWS is temporarily unreachable.
 */
export async function fetchUsAlertsAlongRoute(
  points: SampledPoint[]
): Promise<WeatherAlert[]> {
  const usPoints = points.filter((p) => isRoughlyInUS(p.lat, p.lon));
  if (usPoints.length === 0) return [];

  // Sample up to 5 evenly spaced US points to keep latency low
  const step = Math.max(1, Math.floor(usPoints.length / 5));
  const selected: SampledPoint[] = [];
  for (let i = 0; i < usPoints.length && selected.length < 5; i += step) {
    selected.push(usPoints[i]);
  }

  const responses = await Promise.allSettled(
    selected.map(async (pt) => {
      const url = `https://api.weather.gov/alerts/active?point=${pt.lat.toFixed(
        3
      )},${pt.lon.toFixed(3)}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/geo+json',
        },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { features?: NwsFeature[] };
      return data.features ?? [];
    })
  );

  const byId = new Map<string, WeatherAlert>();
  for (const r of responses) {
    if (r.status !== 'fulfilled') continue;
    for (const feat of r.value) {
      const p = feat.properties;
      if (!p?.event) continue;
      const id = p.id || feat.id || `${p.event}_${p.headline ?? ''}`;
      if (byId.has(id)) continue;
      byId.set(id, {
        id,
        event: p.event,
        severity: p.severity || 'Unknown',
        headline: p.headline || p.event,
        areaDesc: p.areaDesc || '',
        onset: p.onset,
        expires: p.expires,
      });
    }
  }

  const rank: Record<WeatherAlert['severity'], number> = {
    Extreme: 4,
    Severe: 3,
    Moderate: 2,
    Minor: 1,
    Unknown: 0,
  };

  return Array.from(byId.values()).sort(
    (a, b) => (rank[b.severity] ?? 0) - (rank[a.severity] ?? 0)
  );
}
