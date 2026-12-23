import {
  AnalyzedRoute,
  DepartureOption,
  HazardSeverity,
  RouteAlternative,
  SampledPoint,
  WeatherAlert,
  WaypointForecast,
} from '../types/weather';
import { formatDuration, SEVERITY_ORDER } from '../utils/format';
import { evaluateWaypointAtDeparture } from './weather';

const SEVERITY_WEIGHT: Record<HazardSeverity, number> = {
  clear: 0,
  advisory: 1,
  warning: 3,
  severe: 7,
};

export function summarizeWaypoints(waypoints: WaypointForecast[]): {
  worstSeverity: HazardSeverity;
  hazardScore: number;
  severeCount: number;
  warningCount: number;
  advisoryCount: number;
} {
  let worstSeverity: HazardSeverity = 'clear';
  let hazardScore = 0;
  let severeCount = 0;
  let warningCount = 0;
  let advisoryCount = 0;

  for (const wp of waypoints) {
    if (SEVERITY_ORDER[wp.severity] > SEVERITY_ORDER[worstSeverity]) {
      worstSeverity = wp.severity;
    }
    hazardScore += SEVERITY_WEIGHT[wp.severity];
    if (wp.severity === 'severe') severeCount++;
    else if (wp.severity === 'warning') warningCount++;
    else if (wp.severity === 'advisory') advisoryCount++;
  }

  return { worstSeverity, hazardScore, severeCount, warningCount, advisoryCount };
}

export function buildTripHeadline(
  route: RouteAlternative,
  waypoints: WaypointForecast[],
  alerts: WeatherAlert[]
): { headline: string; subheadline: string; worstSeverity: HazardSeverity } {
  const { worstSeverity, severeCount, warningCount, advisoryCount } =
    summarizeWaypoints(waypoints);

  const extremeAlert = alerts.find(
    (a) => a.severity === 'Extreme' || a.severity === 'Severe'
  );

  const effectiveWorst: HazardSeverity =
    extremeAlert && SEVERITY_ORDER[worstSeverity] < SEVERITY_ORDER.severe
      ? 'severe'
      : worstSeverity;

  if (effectiveWorst === 'clear') {
    return {
      worstSeverity: 'clear',
      headline: `Clear weather expected for your ${formatDuration(route.durationSeconds)} drive`,
      subheadline: 'No significant rain, snow, fog, or high-wind hazards along the route.',
    };
  }

  const firstWorst =
    waypoints.find((w) => w.severity === worstSeverity) ?? waypoints[0];
  const etaNote =
    firstWorst && firstWorst.elapsedSeconds > 300
      ? `${formatDuration(firstWorst.elapsedSeconds)} into your drive`
      : 'near departure';

  if (effectiveWorst === 'severe') {
    if (severeCount > 0 && firstWorst) {
      return {
        worstSeverity: 'severe',
        headline: `Severe weather (${firstWorst.conditionLabel}) ${etaNote}`,
        subheadline:
          firstWorst.hazardReasons[0] ||
          `${severeCount} severe segment${severeCount > 1 ? 's' : ''} detected along your route.`,
      };
    }
    return {
      worstSeverity: 'severe',
      headline: `Active ${extremeAlert?.event ?? 'Severe Weather Alert'} along route`,
      subheadline: extremeAlert?.headline || 'Check active alerts before departing.',
    };
  }

  if (effectiveWorst === 'warning') {
    return {
      worstSeverity: 'warning',
      headline: `Hazardous weather (${firstWorst.conditionLabel}) ${etaNote}`,
      subheadline:
        firstWorst.hazardReasons[0] ||
        `${warningCount} hazardous segment${warningCount > 1 ? 's' : ''} along the route.`,
    };
  }

  return {
    worstSeverity: 'advisory',
    headline: `Light inclement weather (${firstWorst.conditionLabel}) ${etaNote}`,
    subheadline:
      firstWorst.hazardReasons[0] ||
      `${advisoryCount} segment${advisoryCount > 1 ? 's' : ''} with wet roads or gusty winds.`,
  };
}

const CANDIDATE_OFFSETS = [0, 1, 2, 3, 4, 6, 9, 12];

/**
 * Evaluates departure shifts (+0h through +12h) using the already-fetched hourly series
 * (zero extra API calls) and recommends a safer departure window if available.
 */
export function buildAnalyzedRoute(
  route: RouteAlternative,
  sampledPoints: SampledPoint[],
  waypoints: WaypointForecast[],
  alerts: WeatherAlert[],
  departureDate: Date
): AnalyzedRoute {
  const { hazardScore } = summarizeWaypoints(waypoints);
  const { headline, subheadline, worstSeverity } = buildTripHeadline(
    route,
    waypoints,
    alerts
  );

  const departureOptions: DepartureOption[] = CANDIDATE_OFFSETS.map((offsetHours) => {
    const shiftedDate = new Date(departureDate.getTime() + offsetHours * 3600 * 1000);
    const shiftedWaypoints =
      offsetHours === 0
        ? waypoints
        : sampledPoints.map((pt, idx) =>
            evaluateWaypointAtDeparture(pt, waypoints[idx].hourlySeries, shiftedDate)
          );

    const stats = summarizeWaypoints(shiftedWaypoints);
    const summary =
      stats.worstSeverity === 'clear'
        ? 'Clear route'
        : stats.severeCount > 0
        ? `${stats.severeCount} severe`
        : stats.warningCount > 0
        ? `${stats.warningCount} hazardous`
        : `${stats.advisoryCount} caution`;

    return {
      offsetHours,
      departureIso: shiftedDate.toISOString(),
      worstSeverity: stats.worstSeverity,
      hazardScore: stats.hazardScore,
      severeCount: stats.severeCount,
      warningCount: stats.warningCount,
      advisoryCount: stats.advisoryCount,
      summary,
    };
  });

  // Recommend an alternative departure only if current departure has hazards
  // and a later departure meaningfully lowers the hazard score
  let bestAlternativeDeparture: DepartureOption | null = null;
  if (hazardScore > 0) {
    const better = departureOptions
      .filter((opt) => opt.offsetHours > 0 && opt.hazardScore < hazardScore)
      .sort((a, b) => {
        if (a.hazardScore !== b.hazardScore) return a.hazardScore - b.hazardScore;
        return a.offsetHours - b.offsetHours;
      });
    if (better.length > 0) {
      bestAlternativeDeparture = better[0];
    }
  }

  return {
    route,
    departureIso: departureDate.toISOString(),
    waypoints,
    alerts,
    worstSeverity,
    hazardScore,
    headline,
    subheadline,
    departureOptions,
    bestAlternativeDeparture,
    forecastField: null,
  };
}
