import { HazardSeverity } from '../types/weather';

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

function elevate(current: HazardSeverity, candidate: HazardSeverity): HazardSeverity {
  return RANK[candidate] > RANK[current] ? candidate : current;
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
