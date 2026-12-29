import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AnalyzedRoute,
  ForecastFieldOverlay,
  HazardSeverity,
  PlaceSuggestion,
  RouteAlternative,
  SampledPoint,
} from '../types/weather';
import {
  evaluateForecastFieldAtDeparture,
  fetchCachedForecastGrid,
} from './forecastGrid';
import { planWeatherAwareTrip } from './tripPlanner';
import { fetchBatchHourlyWeather, findClosestHourIndex } from './weather';
import {
  assessResidualRoadHazard,
  classifyDrivingHazard,
} from './weatherClassifier';

export const STORAGE_KEYS = {
  SAVED_COMMUTE: 'stormroute:saved_commute',
  LAST_LOCATION: 'stormroute:last_location',
  COMMUTE_SNAPSHOT: 'stormroute:widget_commute_snapshot',
  LOCAL_SNAPSHOT: 'stormroute:widget_local_snapshot',
} as const;

export interface SavedCommute {
  origin: PlaceSuggestion;
  destination: PlaceSuggestion;
  savedAtIso: string;
}

export interface SavedLocation {
  lat: number;
  lon: number;
  label: string;
  updatedAtIso: string;
}

export interface CommuteWidgetSnapshot {
  routeTitle: string;
  metaText: string;
  severity: HazardSeverity;
  verdictTitle: string;
  verdictDetail: string;
  segmentSeverities: HazardSeverity[];
  updatedLabel: string;
}

export interface LocalDrivingSnapshot {
  locationLabel: string;
  severity: HazardSeverity;
  actionCall: string;
  actionColor: string;
  detailLine: string;
  kickerText?: string;
  kickerColor?: string;
  detailColor?: string;
  urgentLeaveNow?: boolean;
  fieldValues?: number[];
  tempLabel: string;
  forecastFieldSvg: string;
  updatedLabel: string;
}

const SEVERITY_SCORE: Record<HazardSeverity, number> = {
  clear: 0,
  advisory: 32,
  warning: 66,
  severe: 95,
};

const SEVERITY_DISPLAY: Record<HazardSeverity, string> = {
  clear: 'Clear',
  advisory: 'Caution',
  warning: 'Hazard',
  severe: 'Severe',
};

function formatShortTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDurationShort(sec: number): string {
  const mins = Math.max(1, Math.round(sec / 60));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export async function saveCommuteRoute(
  origin: PlaceSuggestion,
  destination: PlaceSuggestion
): Promise<SavedCommute> {
  const record: SavedCommute = {
    origin,
    destination,
    savedAtIso: new Date().toISOString(),
  };
  await AsyncStorage.setItem(STORAGE_KEYS.SAVED_COMMUTE, JSON.stringify(record));
  return record;
}

export async function getSavedCommuteRoute(): Promise<SavedCommute | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.SAVED_COMMUTE);
    return raw ? (JSON.parse(raw) as SavedCommute) : null;
  } catch {
    return null;
  }
}

export async function clearSavedCommuteRoute(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEYS.SAVED_COMMUTE);
  await AsyncStorage.removeItem(STORAGE_KEYS.COMMUTE_SNAPSHOT);
}

export async function saveLastLocation(
  lat: number,
  lon: number,
  label: string
): Promise<SavedLocation> {
  const record: SavedLocation = {
    lat,
    lon,
    label,
    updatedAtIso: new Date().toISOString(),
  };
  await AsyncStorage.setItem(STORAGE_KEYS.LAST_LOCATION, JSON.stringify(record));
  return record;
}

export async function getSavedLastLocation(): Promise<SavedLocation | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LAST_LOCATION);
    return raw ? (JSON.parse(raw) as SavedLocation) : null;
  } catch {
    return null;
  }
}

export async function saveCommuteSnapshot(
  snapshot: CommuteWidgetSnapshot
): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_KEYS.COMMUTE_SNAPSHOT,
    JSON.stringify(snapshot)
  );
}

export async function getCachedCommuteSnapshot(): Promise<CommuteWidgetSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.COMMUTE_SNAPSHOT);
    return raw ? (JSON.parse(raw) as CommuteWidgetSnapshot) : null;
  } catch {
    return null;
  }
}

export async function saveLocalSnapshot(
  snapshot: LocalDrivingSnapshot
): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_KEYS.LOCAL_SNAPSHOT,
    JSON.stringify(snapshot)
  );
}

export async function getCachedLocalSnapshot(): Promise<LocalDrivingSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LOCAL_SNAPSHOT);
    return raw ? (JSON.parse(raw) as LocalDrivingSnapshot) : null;
  } catch {
    return null;
  }
}

export function buildCommuteSnapshotFromAnalysis(
  origin: PlaceSuggestion,
  destination: PlaceSuggestion,
  analysis: AnalyzedRoute
): CommuteWidgetSnapshot {
  const originShort = origin.name || origin.displayName.split(',')[0];
  const destShort = destination.name || destination.displayName.split(',')[0];
  const miles = Math.round(analysis.route.distanceMeters / 1609.344);
  const dur = formatDurationShort(analysis.route.durationSeconds);
  const best = analysis.bestAlternativeDeparture;

  let verdictTitle = 'Leave now · Clear';
  let verdictDetail = analysis.headline;

  if (analysis.worstSeverity === 'clear') {
    verdictTitle = 'Leave now · Clear';
    verdictDetail = 'No significant weather along your route';
  } else if (best && best.offsetHours > 0) {
    const target =
      best.worstSeverity === 'clear'
        ? 'Clears out'
        : `Drops to ${SEVERITY_DISPLAY[best.worstSeverity]}`;
    verdictTitle = `Wait +${best.offsetHours}h · ${target}`;
    verdictDetail = analysis.headline;
  } else if (analysis.worstSeverity === 'advisory') {
    verdictTitle = 'Drive with caution';
  } else if (analysis.worstSeverity === 'warning') {
    verdictTitle = 'Hazardous drive now';
  } else {
    verdictTitle = 'Severe weather · Delay';
  }

  const segmentSeverities = analysis.waypoints.map((w) => w.severity);

  return {
    routeTitle: `${originShort} → ${destShort}`,
    metaText: `${dur} · ${miles} mi`,
    severity: analysis.worstSeverity,
    verdictTitle,
    verdictDetail,
    segmentSeverities:
      segmentSeverities.length > 0 ? segmentSeverities : [analysis.worstSeverity],
    updatedLabel: formatShortTime(new Date()),
  };
}

export async function refreshCommuteWidgetSnapshot(): Promise<CommuteWidgetSnapshot | null> {
  const saved = await getSavedCommuteRoute();
  if (!saved) return null;

  const plan = await planWeatherAwareTrip(
    { lat: saved.origin.lat, lon: saved.origin.lon },
    { lat: saved.destination.lat, lon: saved.destination.lon },
    new Date()
  );
  const active = plan.analyzedRoutes[0];
  if (!active) return null;

  const snapshot = buildCommuteSnapshotFromAnalysis(
    saved.origin,
    saved.destination,
    active
  );
  await saveCommuteSnapshot(snapshot);
  return snapshot;
}

function intensityColor(v: number): { color: string; opacity: number } | null {
  if (v < 0.08) return null;
  if (v < 0.25) return { color: '#22C55E', opacity: 0.35 + v * 1.1 };
  if (v < 0.45) return { color: '#EAB308', opacity: 0.52 + (v - 0.25) * 0.9 };
  if (v < 0.68) return { color: '#F97316', opacity: 0.68 + (v - 0.45) * 0.7 };
  if (v < 0.85) return { color: '#EF4444', opacity: 0.82 };
  return { color: '#D946EF', opacity: 0.9 };
}

/**
 * Generates a crisp standalone SVG mini-map of the local 5x5 Forecast Field
 * with concentric radar rings and a centered GPS dot for Android SvgWidget.
 */
export function buildLocalForecastFieldSvg(
  overlay: ForecastFieldOverlay
): string {
  const size = 140;
  const pad = 16;
  const inner = size - pad * 2;
  const defs: string[] = [];
  const blobs: string[] = [];

  for (let r = 0; r < overlay.rows; r++) {
    for (let c = 0; c < overlay.cols; c++) {
      const val = overlay.values[r * overlay.cols + c] ?? 0;
      const styled = intensityColor(val);
      if (!styled) continue;
      // Row 0 in overlay is south, row rows-1 is north -> invert Y for SVG
      const cx = pad + (c / Math.max(1, overlay.cols - 1)) * inner;
      const cy =
        pad + ((overlay.rows - 1 - r) / Math.max(1, overlay.rows - 1)) * inner;
      const radius = 26 + val * 14;
      const gradId = `g${r}_${c}`;
      defs.push(
        `<radialGradient id="${gradId}" cx="50%" cy="50%" r="50%">` +
          `<stop offset="0%" stop-color="${styled.color}" stop-opacity="${styled.opacity.toFixed(2)}"/>` +
          `<stop offset="60%" stop-color="${styled.color}" stop-opacity="${(styled.opacity * 0.45).toFixed(2)}"/>` +
          `<stop offset="100%" stop-color="${styled.color}" stop-opacity="0"/>` +
          `</radialGradient>`
      );
      blobs.push(
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${radius.toFixed(1)}" fill="url(#${gradId})"/>`
      );
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
    `<defs>` +
    `<clipPath id="roundClip"><rect width="${size}" height="${size}" rx="22" ry="22"/></clipPath>` +
    `<radialGradient id="bg" cx="50%" cy="50%" r="70%">` +
    `<stop offset="0%" stop-color="#11203B"/>` +
    `<stop offset="100%" stop-color="#050A14"/>` +
    `</radialGradient>` +
    defs.join('') +
    `</defs>` +
    `<g clip-path="url(#roundClip)">` +
    `<rect width="${size}" height="${size}" fill="url(#bg)"/>` +
    blobs.join('') +
    `<circle cx="70" cy="70" r="54" fill="none" stroke="#38BDF8" stroke-width="1" opacity="0.28"/>` +
    `<circle cx="70" cy="70" r="34" fill="none" stroke="#38BDF8" stroke-width="1" opacity="0.32"/>` +
    `<circle cx="70" cy="70" r="15" fill="none" stroke="#38BDF8" stroke-width="1" opacity="0.36"/>` +
    `<line x1="70" y1="12" x2="70" y2="128" stroke="#38BDF8" stroke-width="0.8" opacity="0.22"/>` +
    `<line x1="12" y1="70" x2="128" y2="70" stroke="#38BDF8" stroke-width="0.8" opacity="0.22"/>` +
    `<circle cx="70" cy="70" r="7.5" fill="#38BDF8" opacity="0.28"/>` +
    `<circle cx="70" cy="70" r="4.2" fill="#38BDF8" stroke="#F8FAFC" stroke-width="1.6"/>` +
    `</g>` +
    `</svg>`
  );
}

const GENERIC_SKY_LABELS = new Set([
  'Clear Sky',
  'Mostly Clear',
  'Partly Cloudy',
  'Overcast',
]);

/**
 * Produces a concrete, driver-friendly explanation for the Local Alert widget
 * so WAIT / DELAY DRIVE / USE CAUTION never displays a confusing "Mostly Clear".
 */
export function describeLocalHazardReason(
  active: {
    severity: HazardSeverity;
    conditionLabel: string;
    reasons: string[];
  },
  residual: {
    severity: HazardSeverity;
    intensity: number;
    reason: string | null;
  },
  peakWindKmh = 0
): string {
  const residualRank = SEVERITY_SCORE[residual.severity];
  const activeRank = SEVERITY_SCORE[active.severity];

  const residualLabel = (): string => {
    const text = (residual.reason ?? '').toLowerCase();
    if (text.includes('ice') || text.includes('refreez')) {
      return 'Icy roads / refreeze risk';
    }
    if (text.includes('snow')) {
      return 'Still snow on roads';
    }
    return 'Slick post-storm roads';
  };

  // Residual post-storm road conditions are the primary driver
  if (
    residual.severity !== 'clear' &&
    (residualRank > activeRank ||
      (residualRank === activeRank && GENERIC_SKY_LABELS.has(active.conditionLabel)))
  ) {
    return residualLabel();
  }

  // Active hazard is present
  if (active.severity !== 'clear') {
    // If WMO sky code is generic ("Mostly Clear", "Overcast", etc.), surface the actual hazard driver
    if (GENERIC_SKY_LABELS.has(active.conditionLabel)) {
      const joined = active.reasons.join(' ').toLowerCase();
      if (joined.includes('ice') || joined.includes('freez')) {
        return 'Icy roads / freezing risk';
      }
      if (joined.includes('snow')) {
        return 'Accumulating snow on roads';
      }
      if (joined.includes('visibility')) {
        return 'Low visibility';
      }
      if (joined.includes('wind')) {
        const mph = Math.round(peakWindKmh * 0.621371);
        return mph >= 25 ? `Strong wind gusts (${mph} mph)` : 'Strong wind gusts';
      }
      if (joined.includes('rain') || joined.includes('precip')) {
        return 'Heavy rain on roads';
      }
      if (active.reasons[0]) {
        return active.reasons[0];
      }
      if (residual.intensity >= 0.18) {
        return residualLabel();
      }
    }
    return active.conditionLabel;
  }

  // Clear active weather, but lingering residual intensity still noticeable
  if (residual.intensity >= 0.18) {
    return residualLabel();
  }

  return active.conditionLabel;
}

export interface LocalWindowEvaluation {
  offsetHours: number;
  score: number;
  severity: HazardSeverity;
  summary: string;
  tempF: number;
}

export function pickLocalDrivingCall(windows: LocalWindowEvaluation[]): {
  actionCall: string;
  actionColor: string;
  detailLine: string;
  kickerText: string;
  kickerColor: string;
  detailColor: string;
  urgentLeaveNow: boolean;
  severity: HazardSeverity;
} {
  const now = windows[0];
  if (!now) {
    return {
      actionCall: 'CHECK APP',
      actionColor: '#38BDF8',
      detailLine: 'Tap to load local driving weather',
      kickerText: 'LOCAL FIELD',
      kickerColor: '#38BDF8',
      detailColor: '#E2E8F0',
      urgentLeaveNow: false,
      severity: 'clear',
    };
  }

  // Case 1: Clear right now — differentiate urgent closing window vs. clear all day
  if (now.score < 22) {
    const incomingSoon = windows
      .slice(1)
      .find((w) => w.offsetHours <= 6 && w.score >= 42);
    if (incomingSoon) {
      return {
        actionCall: '⚡ LEAVE NOW',
        actionColor: '#38BDF8',
        detailLine: `Beat incoming ${incomingSoon.summary} (~${incomingSoon.offsetHours}h)`,
        kickerText: `CLOSING WINDOW · ${incomingSoon.offsetHours}H LEFT`,
        kickerColor: '#FACC15',
        detailColor: '#FDE047',
        urgentLeaveNow: true,
        severity: 'clear',
      };
    }
    const incomingLater = windows
      .slice(1)
      .find((w) => w.offsetHours > 6 && w.score >= 42);
    if (incomingLater) {
      return {
        actionCall: 'CLEAR FOR NOW',
        actionColor: '#10B981',
        detailLine: `Clear now · ${incomingLater.summary} in ~${incomingLater.offsetHours}h`,
        kickerText: 'LOCAL FIELD',
        kickerColor: '#38BDF8',
        detailColor: '#CBD5E1',
        urgentLeaveNow: false,
        severity: 'clear',
      };
    }
    return {
      actionCall: 'CLEAR ALL DAY',
      actionColor: '#10B981',
      detailLine: 'Clear roads all day · Leave whenever',
      kickerText: 'LOCAL FIELD',
      kickerColor: '#38BDF8',
      detailColor: '#CBD5E1',
      urgentLeaveNow: false,
      severity: 'clear',
    };
  }

  // Case 2: Currently inclement — look for a cleaner window in +1h..+6h
  const better = windows
    .slice(1)
    .find((w) => w.offsetHours <= 6 && w.score <= Math.max(18, now.score - 22));

  if (better) {
    const waitLabel =
      better.offsetHours === 1 ? 'WAIT 1 HR' : `WAIT ${better.offsetHours} HRS`;
    const color = now.severity === 'severe' ? '#EF4444' : '#F59E0B';
    return {
      actionCall: waitLabel,
      actionColor: color,
      detailLine: `${now.summary} now · Better in +${better.offsetHours}h`,
      kickerText: 'LOCAL FIELD',
      kickerColor: '#38BDF8',
      detailColor: '#E2E8F0',
      urgentLeaveNow: false,
      severity: now.severity,
    };
  }

  // Case 3: Persistent hazard over next 6h
  if (now.severity === 'severe' || now.severity === 'warning') {
    return {
      actionCall: 'DELAY DRIVE',
      actionColor: '#EF4444',
      detailLine: `${now.summary} · Persists next 6h`,
      kickerText: 'LOCAL FIELD',
      kickerColor: '#38BDF8',
      detailColor: '#E2E8F0',
      urgentLeaveNow: false,
      severity: now.severity,
    };
  }

  return {
    actionCall: 'USE CAUTION',
    actionColor: '#F59E0B',
    detailLine: `${now.summary} · Steady next few hrs`,
    kickerText: 'LOCAL FIELD',
    kickerColor: '#38BDF8',
    detailColor: '#E2E8F0',
    urgentLeaveNow: false,
    severity: now.severity,
  };
}

export async function refreshLocalDrivingWidgetSnapshot(
  overrideLocation?: SavedLocation | null
): Promise<LocalDrivingSnapshot | null> {
  const loc = overrideLocation ?? (await getSavedLastLocation());
  if (!loc) return null;

  // Build a synthetic ~25-mile local route box so fetchCachedForecastGrid samples a 5x5 regional field around the user
  const dLat = 0.25;
  const dLon = 0.25 / Math.max(0.35, Math.cos((loc.lat * Math.PI) / 180));
  const syntheticRoute: RouteAlternative = {
    id: 'local_area',
    index: 0,
    summary: loc.label,
    distanceMeters: 40000,
    durationSeconds: 1800,
    coordinates: [
      [loc.lat - dLat, loc.lon - dLon],
      [loc.lat, loc.lon],
      [loc.lat + dLat, loc.lon + dLon],
    ],
  };
  const syntheticWaypoint: SampledPoint = {
    index: 0,
    lat: loc.lat,
    lon: loc.lon,
    distanceMeters: 0,
    elapsedSeconds: 0,
    segmentCoordinates: [[loc.lat, loc.lon]],
    roadClass: 'primary',
  };

  const grid = await fetchCachedForecastGrid(syntheticRoute, [syntheticWaypoint]);
  const centerIdx = grid ? Math.floor(grid.hourlyByCell.length / 2) : 0;
  const centerForecast =
    grid?.hourlyByCell[centerIdx] ??
    (await fetchBatchHourlyWeather([syntheticWaypoint]))[0];

  const nowDate = new Date();
  const offsets = [0, 1, 2, 3, 4, 6, 9, 12];
  const windows: LocalWindowEvaluation[] = offsets.map((offsetHours) => {
    const targetDate = new Date(nowDate.getTime() + offsetHours * 3600_000);
    const bestIdx = findClosestHourIndex(centerForecast.time, targetDate);

    const active = classifyDrivingHazard({
      weatherCode: centerForecast.weatherCode[bestIdx] ?? 0,
      temperatureC: centerForecast.temperatureC[bestIdx] ?? 15,
      precipitationMm: centerForecast.precipitationMm[bestIdx] ?? 0,
      snowfallCm: centerForecast.snowfallCm[bestIdx] ?? 0,
      windSpeedKmh: centerForecast.windSpeedKmh[bestIdx] ?? 0,
      windGustsKmh: centerForecast.windGustsKmh[bestIdx] ?? 0,
      visibilityMeters: centerForecast.visibilityMeters[bestIdx] ?? 10000,
    });
    const residual = assessResidualRoadHazard(centerForecast, bestIdx, {
      lat: loc.lat,
      lon: loc.lon,
      roadClass: 'primary',
    });

    const combinedSeverity: HazardSeverity =
      SEVERITY_SCORE[residual.severity] > SEVERITY_SCORE[active.severity]
        ? residual.severity
        : active.severity;
    const baseScore = SEVERITY_SCORE[combinedSeverity];
    const score = Math.max(baseScore, Math.round(residual.intensity * 90));
    const peakWindKmh = Math.max(
      centerForecast.windSpeedKmh[bestIdx] ?? 0,
      centerForecast.windGustsKmh[bestIdx] ?? 0
    );
    const summary = describeLocalHazardReason(active, residual, peakWindKmh);

    const tempF = Math.round(
      ((centerForecast.temperatureC[bestIdx] ?? 15) * 9) / 5 + 32
    );
    return {
      offsetHours,
      score,
      severity: combinedSeverity,
      summary,
      tempF,
    };
  });

  const call = pickLocalDrivingCall(windows);
  const overlay = evaluateForecastFieldAtDeparture(grid, nowDate, 1800);
  const svg = overlay ? buildLocalForecastFieldSvg(overlay) : '';

  const snapshot: LocalDrivingSnapshot = {
    locationLabel: loc.label,
    severity: call.severity,
    actionCall: call.actionCall,
    actionColor: call.actionColor,
    detailLine: call.detailLine,
    kickerText: call.kickerText,
    kickerColor: call.kickerColor,
    detailColor: call.detailColor,
    urgentLeaveNow: call.urgentLeaveNow,
    fieldValues: overlay?.values ? [...overlay.values] : undefined,
    tempLabel: `${windows[0]?.tempF ?? '--'}°F`,
    forecastFieldSvg: svg,
    updatedLabel: formatShortTime(nowDate),
  };
  await saveLocalSnapshot(snapshot);
  return snapshot;
}
