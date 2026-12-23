import { HazardSeverity, HourlyWeatherSeries, RoadClass } from '../types/weather';

export interface WmoDescription {
  label: string;
  icon: string;
  baseSeverity: HazardSeverity;
  roadNote?: string;
}

export function describeWmoCode(code: number): WmoDescription {
  switch (code) {
    case 0:
      return { label: 'Clear Sky', icon: '☀️', baseSeverity: 'clear' };
    case 1:
      return { label: 'Mostly Clear', icon: '🌤️', baseSeverity: 'clear' };
    case 2:
      return { label: 'Partly Cloudy', icon: '⛅', baseSeverity: 'clear' };
    case 3:
      return { label: 'Overcast', icon: '☁️', baseSeverity: 'clear' };
    case 45:
      return {
        label: 'Fog',
        icon: '🌫️',
        baseSeverity: 'warning',
        roadNote: 'Reduced visibility from fog',
      };
    case 48:
      return {
        label: 'Freezing Fog',
        icon: '🌫️',
        baseSeverity: 'warning',
        roadNote: 'Freezing fog & slick bridges',
      };
    case 51:
    case 53:
      return {
        label: 'Light Drizzle',
        icon: '🌦️',
        baseSeverity: 'advisory',
        roadNote: 'Wet pavement',
      };
    case 55:
      return {
        label: 'Dense Drizzle',
        icon: '🌧️',
        baseSeverity: 'advisory',
        roadNote: 'Wet roads & spray',
      };
    case 56:
    case 57:
      return {
        label: 'Freezing Drizzle',
        icon: '🧊',
        baseSeverity: 'severe',
        roadNote: 'Black ice / freezing drizzle hazard',
      };
    case 61:
      return {
        label: 'Light Rain',
        icon: '🌧️',
        baseSeverity: 'advisory',
        roadNote: 'Wet roads',
      };
    case 63:
      return {
        label: 'Moderate Rain',
        icon: '🌧️',
        baseSeverity: 'advisory',
        roadNote: 'Wet roads & reduced traction',
      };
    case 65:
      return {
        label: 'Heavy Rain',
        icon: '⛈️',
        baseSeverity: 'warning',
        roadNote: 'Heavy rain & hydroplaning risk',
      };
    case 66:
    case 67:
      return {
        label: 'Freezing Rain',
        icon: '🧊',
        baseSeverity: 'severe',
        roadNote: 'Ice accumulation on roads',
      };
    case 71:
      return {
        label: 'Light Snow',
        icon: '🌨️',
        baseSeverity: 'advisory',
        roadNote: 'Snow flurries / slick patches',
      };
    case 73:
      return {
        label: 'Moderate Snow',
        icon: '❄️',
        baseSeverity: 'warning',
        roadNote: 'Snow-covered roads',
      };
    case 75:
    case 77:
      return {
        label: 'Heavy Snow',
        icon: '❄️',
        baseSeverity: 'severe',
        roadNote: 'Heavy snow & whiteout risk',
      };
    case 80:
      return {
        label: 'Rain Showers',
        icon: '🌦️',
        baseSeverity: 'advisory',
        roadNote: 'Passing rain showers',
      };
    case 81:
      return {
        label: 'Moderate Showers',
        icon: '🌧️',
        baseSeverity: 'advisory',
        roadNote: 'Moderate rain showers',
      };
    case 82:
      return {
        label: 'Violent Showers',
        icon: '⛈️',
        baseSeverity: 'severe',
        roadNote: 'Torrential downpours & ponding',
      };
    case 85:
      return {
        label: 'Snow Showers',
        icon: '🌨️',
        baseSeverity: 'warning',
        roadNote: 'Brief snow squalls',
      };
    case 86:
      return {
        label: 'Heavy Snow Showers',
        icon: '❄️',
        baseSeverity: 'severe',
        roadNote: 'Heavy snow squalls',
      };
    case 95:
      return {
        label: 'Thunderstorm',
        icon: '⛈️',
        baseSeverity: 'severe',
        roadNote: 'Active thunderstorm along route',
      };
    case 96:
    case 99:
      return {
        label: 'Severe T-Storm & Hail',
        icon: '⛈️',
        baseSeverity: 'severe',
        roadNote: 'Thunderstorm with hail risk',
      };
    default:
      return { label: 'Cloudy', icon: '☁️', baseSeverity: 'clear' };
  }
}

const RANK: Record<HazardSeverity, number> = {
  clear: 0,
  advisory: 1,
  warning: 2,
  severe: 3,
};

export function elevateSeverity(
  current: HazardSeverity,
  candidate: HazardSeverity
): HazardSeverity {
  return RANK[candidate] > RANK[current] ? candidate : current;
}

function elevate(current: HazardSeverity, candidate: HazardSeverity): HazardSeverity {
  return elevateSeverity(current, candidate);
}

export interface ResidualRoadContext {
  lat?: number;
  lon?: number;
  roadClass?: RoadClass;
}

export interface ResidualRoadHazard {
  severity: HazardSeverity;
  intensity: number;
  reason: string | null;
}

const BASE_CLEARING_RATE: Record<RoadClass, number> = {
  motorway: 0.28,
  primary: 0.17,
  local: 0.10,
};

const ROAD_CLASS_LABEL: Record<RoadClass, string> = {
  motorway: 'Interstate/motorway',
  primary: 'highway',
  local: 'local/rural road',
};

const SNOW_DEPTH_ROAD_WEIGHT: Record<RoadClass, number> = {
  motorway: 0.12,
  primary: 0.30,
  local: 0.65,
};

/**
 * Estimates regional winter-maintenance readiness from latitude:
 * northern/snowbelt corridors have dense plow & salt fleets; southern regions clear much slower.
 */
export function getRegionalWinterReadiness(lat?: number): number {
  if (lat == null || Number.isNaN(lat)) return 0.75;
  const absLat = Math.abs(lat);
  if (absLat >= 41) return 1.0;
  if (absLat >= 36) return 0.65;
  return 0.35;
}

/**
 * Simulates hour-by-hour post-storm road snowpack & refreeze/black-ice decay
 * over the prior 24 hours based on road class (OSRM), regional winter readiness,
 * temperature melt, and approximate daytime solar warming.
 *
 * When a recent winter event has decayed to clear by arrival, returns severity 'clear'
 * with an explanatory note ("Post-storm ... expected cleared by arrival") so drivers
 * know residual conditions were accounted for.
 */
export function assessResidualRoadHazard(
  series: HourlyWeatherSeries,
  targetIdx: number,
  context?: ResidualRoadContext
): ResidualRoadHazard {
  if (!series || series.time.length === 0 || targetIdx < 0) {
    return { severity: 'clear', intensity: 0, reason: null };
  }

  const roadClass: RoadClass = context?.roadClass ?? 'primary';
  const readiness = getRegionalWinterReadiness(context?.lat);
  const lon = context?.lon ?? 0;
  const currentTempC = series.temperatureC[targetIdx] ?? 15;
  const snowDepthCm = (series.snowDepthMeters?.[targetIdx] ?? 0) * 100;

  const lookbackStart = Math.max(0, targetIdx - 24);
  let snowLoad = 0;
  let iceLoad = 0;
  let wetLoad = 0;
  let hadWinterEvent = false;

  for (let i = lookbackStart; i < targetIdx; i++) {
    const temp = series.temperatureC[i] ?? 15;
    const snow = Math.max(0, series.snowfallCm[i] ?? 0);
    const precip = Math.max(0, series.precipitationMm[i] ?? 0);
    const rain = Math.max(0, series.rainMm[i] ?? (snow > 0 ? 0 : precip));

    if (snow > 0.1) {
      snowLoad += snow;
      hadWinterEvent = true;
    }
    if (rain > 0.1 || (precip > 0.1 && snow === 0)) {
      wetLoad += Math.max(rain, precip);
    }

    // Wet road refreezing when temps drop to/below freezing
    if (temp <= 0.5 && wetLoad > 0.2) {
      iceLoad += wetLoad * 0.72;
      wetLoad *= 0.28;
      hadWinterEvent = true;
    }

    // Base plow/salt clearing rate for this road class & region
    let clearRate = BASE_CLEARING_RATE[roadClass] * readiness;
    // Bitter cold weakens road salt
    if (temp <= -8) {
      clearRate *= 0.55;
    }
    // Above-freezing melt accelerates clearing
    if (temp > 1.0) {
      clearRate += (temp - 1.0) * 0.13;
    }
    // Approximate local solar daytime boost (10:00–16:00 local)
    const timeStr = series.time[i];
    if (timeStr && temp > -2) {
      const hourMatch = timeStr.match(/T(\d{2}):/);
      if (hourMatch) {
        const utcHour = Number(hourMatch[1]);
        const localHour = ((utcHour + Math.round(lon / 15)) % 24 + 24) % 24;
        if (localHour >= 10 && localHour <= 16) {
          clearRate += 0.05;
        }
      }
    }

    clearRate = Math.max(0.03, Math.min(0.88, clearRate));
    snowLoad *= 1 - clearRate;
    iceLoad *= 1 - clearRate * 0.82;
    wetLoad *= 1 - (temp > 2 ? 0.45 : 0.18);
  }

  // Also check if wet load freezes right at arrival hour
  if (currentTempC <= 0.5 && wetLoad > 0.3) {
    iceLoad += wetLoad * 0.7;
    hadWinterEvent = true;
  }

  // Ground snow-depth floor weighted by road class (interstates get plowed; local roads stay packed)
  const effectiveSnowDepth =
    currentTempC <= 1.5 ? snowDepthCm * SNOW_DEPTH_ROAD_WEIGHT[roadClass] * 0.35 : 0;
  const effectiveSnow = Math.max(snowLoad, effectiveSnowDepth);

  const roadLabel = ROAD_CLASS_LABEL[roadClass];
  const slowRegionNote = readiness <= 0.4 ? ', slow regional clearing est.' : ` est.`;

  // Refreeze / black ice hazard
  if (iceLoad >= 1.1 && currentTempC <= 0.5) {
    const intensity = Math.min(0.72, 0.58 + Math.min(0.14, (iceLoad - 1.1) * 0.05));
    return {
      severity: 'warning',
      intensity: Number(intensity.toFixed(3)),
      reason: `Lingering refreeze / black ice risk (${roadLabel}${slowRegionNote})`,
    };
  }

  // Residual snowpack warning
  if (effectiveSnow >= 2.2 && currentTempC <= 1.5) {
    const intensity = Math.min(0.7, 0.56 + Math.min(0.14, (effectiveSnow - 2.2) * 0.03));
    return {
      severity: 'warning',
      intensity: Number(intensity.toFixed(3)),
      reason: `Lingering snowpack on roads (${roadLabel}${slowRegionNote})`,
    };
  }

  // Moderate lingering slush / slick patches
  if (
    (iceLoad >= 0.4 && currentTempC <= 1.5) ||
    (effectiveSnow >= 0.7 && currentTempC <= 2.5)
  ) {
    const loadSignal = Math.max(iceLoad / 1.1, effectiveSnow / 2.2);
    const intensity = Math.min(0.5, 0.26 + Math.min(0.24, loadSignal * 0.24));
    return {
      severity: 'advisory',
      intensity: Number(intensity.toFixed(3)),
      reason:
        iceLoad >= 0.4 && currentTempC <= 1.5
          ? `Residual slick / icy patches possible (${roadLabel}${slowRegionNote})`
          : `Lingering slush / wet snow on roads (${roadLabel}${slowRegionNote})`,
    };
  }

  // Smooth tail decay for Forecast Field even as roads approach clear
  if (hadWinterEvent) {
    const tailIntensity =
      currentTempC <= 2.5
        ? Math.min(0.22, Math.max(iceLoad * 0.25, effectiveSnow * 0.14))
        : 0;
    return {
      severity: 'clear',
      intensity: Number(tailIntensity.toFixed(3)),
      reason: `Post-storm ${roadLabel} expected cleared by arrival (est.)`,
    };
  }

  return { severity: 'clear', intensity: 0, reason: null };
}

export interface WeatherConditionsInput {
  weatherCode: number;
  temperatureC: number;
  precipitationMm: number;
  snowfallCm: number;
  windSpeedKmh: number;
  windGustsKmh: number;
  visibilityMeters: number;
}

export interface HazardClassification {
  severity: HazardSeverity;
  conditionLabel: string;
  conditionIcon: string;
  reasons: string[];
}

export function classifyDrivingHazard(input: WeatherConditionsInput): HazardClassification {
  const wmo = describeWmoCode(input.weatherCode);
  let severity: HazardSeverity = wmo.baseSeverity;
  const reasons: string[] = [];

  if (wmo.roadNote && wmo.baseSeverity !== 'clear') {
    reasons.push(wmo.roadNote);
  }

  // Freezing precipitation / black ice risk
  if (input.temperatureC <= 0.5 && input.precipitationMm >= 0.2) {
    severity = elevate(severity, input.precipitationMm >= 1.5 ? 'severe' : 'warning');
    if (!reasons.some((r) => r.toLowerCase().includes('ice'))) {
      reasons.push('Near-freezing temp with precipitation (ice risk)');
    }
  }

  // Heavy rainfall rates
  if (input.precipitationMm >= 10) {
    severity = elevate(severity, 'severe');
    reasons.push(`Torrential rain (${input.precipitationMm.toFixed(1)} mm/h)`);
  } else if (input.precipitationMm >= 4) {
    severity = elevate(severity, 'warning');
    reasons.push(`Heavy precipitation (${input.precipitationMm.toFixed(1)} mm/h)`);
  } else if (input.precipitationMm >= 0.5 && severity === 'clear') {
    severity = elevate(severity, 'advisory');
    reasons.push(`Light precipitation (${input.precipitationMm.toFixed(1)} mm/h)`);
  }

  // Snowfall intensity
  if (input.snowfallCm >= 2.0) {
    severity = elevate(severity, 'severe');
    reasons.push(`Heavy snow (${input.snowfallCm.toFixed(1)} cm/h)`);
  } else if (input.snowfallCm >= 0.5) {
    severity = elevate(severity, 'warning');
    reasons.push(`Accumulating snow (${input.snowfallCm.toFixed(1)} cm/h)`);
  }

  // Wind & crosswind gusts
  const peakWind = Math.max(input.windSpeedKmh, input.windGustsKmh);
  if (peakWind >= 85) {
    severity = elevate(severity, 'severe');
    reasons.push(`Damaging wind gusts (${Math.round(peakWind)} km/h)`);
  } else if (peakWind >= 60) {
    severity = elevate(severity, 'warning');
    reasons.push(`Strong crosswind gusts (${Math.round(peakWind)} km/h)`);
  } else if (peakWind >= 45) {
    severity = elevate(severity, 'advisory');
    reasons.push(`Gusty winds (${Math.round(peakWind)} km/h)`);
  }

  // Visibility
  if (input.visibilityMeters > 0 && input.visibilityMeters < 600) {
    severity = elevate(severity, 'severe');
    reasons.push(`Very low visibility (${Math.round(input.visibilityMeters)} m)`);
  } else if (input.visibilityMeters > 0 && input.visibilityMeters < 2000) {
    severity = elevate(severity, 'warning');
    reasons.push(`Low visibility (${(input.visibilityMeters / 1000).toFixed(1)} km)`);
  } else if (input.visibilityMeters > 0 && input.visibilityMeters < 5000) {
    severity = elevate(severity, 'advisory');
    reasons.push(`Hazy visibility (${(input.visibilityMeters / 1000).toFixed(1)} km)`);
  }

  return {
    severity,
    conditionLabel: wmo.label,
    conditionIcon: wmo.icon,
    reasons: Array.from(new Set(reasons)),
  };
}
