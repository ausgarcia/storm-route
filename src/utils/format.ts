import { HazardSeverity, UnitSystem } from '../types/weather';

export const SEVERITY_ORDER: Record<HazardSeverity, number> = {
  clear: 0,
  advisory: 1,
  warning: 2,
  severe: 3,
};

export const SEVERITY_META: Record<
  HazardSeverity,
  { label: string; color: string; bg: string; border: string; mapColor: string }
> = {
  clear: {
    label: 'Clear',
    color: '#34D399',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(52, 211, 153, 0.45)',
    mapColor: '#10B981',
  },
  advisory: {
    label: 'Caution',
    color: '#FBBF24',
    bg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(251, 191, 36, 0.5)',
    mapColor: '#F59E0B',
  },
  warning: {
    label: 'Hazard',
    color: '#FB923C',
    bg: 'rgba(249, 115, 22, 0.18)',
    border: 'rgba(251, 146, 60, 0.55)',
    mapColor: '#F97316',
  },
  severe: {
    label: 'Severe',
    color: '#F87171',
    bg: 'rgba(239, 68, 68, 0.2)',
    border: 'rgba(248, 113, 113, 0.6)',
    mapColor: '#EF4444',
  },
};

export function formatTemperature(tempC: number, units: UnitSystem): string {
  if (units === 'imperial') {
    const f = (tempC * 9) / 5 + 32;
    return `${Math.round(f)}°F`;
  }
  return `${Math.round(tempC)}°C`;
}

export function formatWind(kmh: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${Math.round(kmh * 0.621371)} mph`;
  }
  return `${Math.round(kmh)} km/h`;
}

export function formatDistance(meters: number, units: UnitSystem): string {
  if (units === 'imperial') {
    const miles = meters / 1609.344;
    return miles >= 10 ? `${Math.round(miles)} mi` : `${miles.toFixed(1)} mi`;
  }
  const km = meters / 1000;
  return km >= 10 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

export function formatVisibility(meters: number, units: UnitSystem): string {
  if (units === 'imperial') {
    const miles = meters / 1609.344;
    return miles >= 10 ? '10+ mi' : `${miles.toFixed(1)} mi`;
  }
  const km = meters / 1000;
  return km >= 16 ? '16+ km' : `${km.toFixed(1)} km`;
}

export function formatPrecipitation(mm: number, units: UnitSystem): string {
  if (mm <= 0.05) return '0';
  if (units === 'imperial') {
    const inches = mm / 25.4;
    return `${inches.toFixed(2)} in/h`;
  }
  return `${mm.toFixed(1)} mm/h`;
}

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatClockTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatRadarTimestamp(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
