import { describe, expect, it } from 'vitest';
import { RouteAlternative, HourlyWeatherSeries } from '../../types/weather';
import { buildAnalyzedRoute } from '../departureAdvisor';
import {
  buildRegionalGridPoints,
  computeCellIntensity,
  evaluateForecastFieldAtDeparture,
} from '../forecastGrid';
import { sampleRouteWaypoints } from '../routeSampler';
import { evaluateWaypointAtDeparture, findClosestHourIndex } from '../weather';
import {
  buildLocalForecastFieldSvg,
  describeLocalHazardReason,
  pickLocalDrivingCall,
} from '../widgetData';
import {
  assessResidualRoadHazard,
  classifyDrivingHazard,
} from '../weatherClassifier';

function makeStraightRoute(pointsCount: number, durationSeconds: number): RouteAlternative {
  const coordinates: [number, number][] = [];
  for (let i = 0; i < pointsCount; i++) {
    coordinates.push([41.88 + i * 0.05, -87.63 - i * 0.05]);
  }
  return {
    id: 'test_route',
    index: 0,
    summary: 'I-90 W',
    distanceMeters: 250_000,
    durationSeconds,
    coordinates,
  };
}

describe('sampleRouteWaypoints', () => {
  it('samples waypoints monotonically from start to end with contiguous segments', () => {
    const route = makeStraightRoute(50, 7200); // 2h drive
    const pts = sampleRouteWaypoints(route, { targetIntervalSeconds: 1200, maxPoints: 18 });

    expect(pts.length).toBeGreaterThanOrEqual(3);
    expect(pts.length).toBeLessThanOrEqual(18);
    expect(pts[0].elapsedSeconds).toBe(0);
    expect(pts[pts.length - 1].elapsedSeconds).toBeCloseTo(7200, 1);

    for (let i = 1; i < pts.length; i++) {
      expect(pts[i].elapsedSeconds).toBeGreaterThan(pts[i - 1].elapsedSeconds);
      expect(pts[i].distanceMeters).toBeGreaterThan(pts[i - 1].distanceMeters);
    }

    // All non-terminal waypoints have polyline segments of at least 2 points
    for (let i = 0; i < pts.length - 1; i++) {
      expect(pts[i].segmentCoordinates.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('classifyDrivingHazard', () => {
  it('classifies clear dry conditions as clear', () => {
    const result = classifyDrivingHazard({
      weatherCode: 0,
      temperatureC: 18,
      precipitationMm: 0,
      snowfallCm: 0,
      windSpeedKmh: 12,
      windGustsKmh: 18,
      visibilityMeters: 24000,
    });
    expect(result.severity).toBe('clear');
    expect(result.reasons).toHaveLength(0);
  });

  it('classifies thunderstorms as severe', () => {
    const result = classifyDrivingHazard({
      weatherCode: 95,
      temperatureC: 22,
      precipitationMm: 6,
      snowfallCm: 0,
      windSpeedKmh: 45,
      windGustsKmh: 72,
      visibilityMeters: 4000,
    });
    expect(result.severity).toBe('severe');
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it('flags near-freezing precipitation as black ice hazard', () => {
    const result = classifyDrivingHazard({
      weatherCode: 61,
      temperatureC: 0.0,
      precipitationMm: 2.0,
      snowfallCm: 0,
      windSpeedKmh: 15,
      windGustsKmh: 22,
      visibilityMeters: 10000,
    });
    expect(result.severity).toBe('severe');
    expect(result.reasons.some((r) => r.toLowerCase().includes('ice'))).toBe(true);
  });

  it('elevates low visibility fog to warning/severe', () => {
    const result = classifyDrivingHazard({
      weatherCode: 45,
      temperatureC: 10,
      precipitationMm: 0,
      snowfallCm: 0,
      windSpeedKmh: 5,
      windGustsKmh: 8,
      visibilityMeters: 400,
    });
    expect(result.severity).toBe('severe');
  });
});

describe('departureAdvisor', () => {
  it('recommends shifting departure when severe weather clears later', () => {
    const route = makeStraightRoute(10, 3600);
    const sampled = sampleRouteWaypoints(route, { targetIntervalSeconds: 1800 });

    const baseDate = new Date('2026-12-23T12:00:00Z');
    const times: string[] = [];
    const codes: number[] = [];
    const precip: number[] = [];
    for (let h = 0; h < 24; h++) {
      const d = new Date(baseDate.getTime() + h * 3600 * 1000);
      times.push(d.toISOString().slice(0, 16));
      // Severe storm during hours 0-1, completely clear from hour 2 onward
      if (h < 2) {
        codes.push(95);
        precip.push(12);
      } else {
        codes.push(0);
        precip.push(0);
      }
    }

    const series: HourlyWeatherSeries = {
      time: times,
      temperatureC: new Array(24).fill(15),
      precipitationMm: precip,
      rainMm: precip,
      snowfallCm: new Array(24).fill(0),
      weatherCode: codes,
      windSpeedKmh: new Array(24).fill(15),
      windGustsKmh: new Array(24).fill(20),
      visibilityMeters: new Array(24).fill(20000),
      precipProbability: precip.map((p) => (p > 0 ? 90 : 0)),
    };

    expect(findClosestHourIndex(times, baseDate)).toBe(0);

    const waypoints = sampled.map((pt) =>
      evaluateWaypointAtDeparture(pt, series, baseDate)
    );
    const analyzed = buildAnalyzedRoute(route, sampled, waypoints, [], baseDate);

    expect(analyzed.worstSeverity).toBe('severe');
    expect(analyzed.bestAlternativeDeparture).not.toBeNull();
    expect(analyzed.bestAlternativeDeparture?.worstSeverity).toBe('clear');
    expect(analyzed.bestAlternativeDeparture?.offsetHours).toBe(2);
  });
});

describe('forecastGrid', () => {
  it('builds a padded 5x5 regional grid around the route and updates with departure time', () => {
    const route = makeStraightRoute(10, 3600);
    const sampled = sampleRouteWaypoints(route, { targetIntervalSeconds: 1800 });
    const { bounds, gridPoints } = buildRegionalGridPoints(route, sampled, 5, 5);

    expect(gridPoints).toHaveLength(25);
    expect(bounds[0][0]).toBeLessThan(route.coordinates[0][0]);
    expect(bounds[1][0]).toBeGreaterThan(route.coordinates[9][0]);

    const clearIntensity = computeCellIntensity({
      weatherCode: 0,
      temperatureC: 18,
      precipitationMm: 0,
      snowfallCm: 0,
      windSpeedKmh: 10,
      windGustsKmh: 15,
      visibilityMeters: 24000,
    });
    const stormIntensity = computeCellIntensity({
      weatherCode: 95,
      temperatureC: 14,
      precipitationMm: 9,
      snowfallCm: 0,
      windSpeedKmh: 55,
      windGustsKmh: 88,
      visibilityMeters: 800,
    });
    expect(clearIntensity).toBe(0);
    expect(stormIntensity).toBeGreaterThanOrEqual(0.88);

    const baseDate = new Date('2026-12-23T12:00:00Z');
    const times = ['2026-12-23T12:00', '2026-12-23T13:00', '2026-12-23T14:00', '2026-12-23T15:00'];
    const series: HourlyWeatherSeries = {
      time: times,
      temperatureC: [15, 15, 15, 15],
      precipitationMm: [10, 10, 0, 0],
      rainMm: [10, 10, 0, 0],
      snowfallCm: [0, 0, 0, 0],
      weatherCode: [95, 95, 0, 0],
      windSpeedKmh: [40, 40, 10, 10],
      windGustsKmh: [75, 75, 15, 15],
      visibilityMeters: [1000, 1000, 24000, 24000],
      precipProbability: [95, 95, 0, 0],
    };

    const cachedGrid = {
      bounds,
      rows: 5,
      cols: 5,
      gridPoints,
      hourlyByCell: gridPoints.map(() => series),
    };

    const fieldNow = evaluateForecastFieldAtDeparture(cachedGrid, baseDate, 3600);
    const fieldLater = evaluateForecastFieldAtDeparture(
      cachedGrid,
      new Date(baseDate.getTime() + 2 * 3600 * 1000),
      3600
    );

    expect(fieldNow?.values[0]).toBeGreaterThan(0.8);
    expect(fieldLater?.values[0]).toBe(0);
  });

  it('uses dynamic road-clearing decay by road class & region and notes expected-cleared roads', () => {
    const times: string[] = [];
    for (let h = 0; h < 16; h++) {
      const hh = String(h).padStart(2, '0');
      times.push(`2026-12-23T${hh}:00`);
    }

    // Rain at hours 0-1, then drops below freezing -> refreeze/black ice
    const refreezeSeries: HourlyWeatherSeries = {
      time: times,
      temperatureC: [3, 2, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
      precipitationMm: [4, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      rainMm: [4, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      snowfallCm: new Array(16).fill(0),
      snowDepthMeters: new Array(16).fill(0),
      weatherCode: [63, 61, ...new Array(14).fill(0)],
      windSpeedKmh: new Array(16).fill(10),
      windGustsKmh: new Array(16).fill(15),
      visibilityMeters: new Array(16).fill(24000),
      precipProbability: [90, 80, ...new Array(14).fill(0)],
    };
    const refreeze = assessResidualRoadHazard(refreezeSeries, 4, {
      lat: 32.8, // Dallas TX (low winter readiness)
      lon: -96.8,
      roadClass: 'primary',
    });
    expect(refreeze.severity).toBe('warning');
    expect(refreeze.intensity).toBeGreaterThanOrEqual(0.55);
    expect(refreeze.reason?.toLowerCase()).toContain('black ice');

    // Heavy snow at hours 0-1 (7 cm), dry & -3°C afterward
    const snowSeries: HourlyWeatherSeries = {
      ...refreezeSeries,
      temperatureC: new Array(16).fill(-3),
      precipitationMm: new Array(16).fill(0),
      rainMm: new Array(16).fill(0),
      snowfallCm: [4, 3, ...new Array(14).fill(0)],
      snowDepthMeters: [0.04, 0.07, ...new Array(14).fill(0.07)],
      weatherCode: [75, 73, ...new Array(14).fill(0)],
    };

    // At hour 12 (10h after snow stops): snowbelt Interstate has cleared, southern local road still hazardous
    const mnInterstate = assessResidualRoadHazard(snowSeries, 12, {
      lat: 44.98, // Minneapolis
      lon: -93.26,
      roadClass: 'motorway',
    });
    const txLocal = assessResidualRoadHazard(snowSeries, 12, {
      lat: 32.78, // Dallas
      lon: -96.8,
      roadClass: 'local',
    });

    expect(mnInterstate.severity).toBe('clear');
    expect(mnInterstate.reason?.toLowerCase()).toContain('expected cleared');
    expect(txLocal.severity).toBe('warning');
    expect(txLocal.intensity).toBeGreaterThan(mnInterstate.intensity);

    // Warm rain dries out cleanly without any winter-clearing banner
    const warmRainSeries: HourlyWeatherSeries = {
      ...refreezeSeries,
      temperatureC: new Array(16).fill(14),
    };
    const warmRain = assessResidualRoadHazard(warmRainSeries, 4, {
      lat: 41.8,
      lon: -87.6,
      roadClass: 'motorway',
    });
    expect(warmRain.severity).toBe('clear');
    expect(warmRain.intensity).toBe(0);
    expect(warmRain.reason).toBeNull();
  });

  it('produces Clear All Day vs urgent Leave Now / Wait +Nh calls and valid Forecast Field SVG', () => {
    const clearAllDay = pickLocalDrivingCall([
      { offsetHours: 0, score: 0, severity: 'clear', summary: 'Clear Sky', tempF: 44 },
      { offsetHours: 3, score: 5, severity: 'clear', summary: 'Mostly Clear', tempF: 46 },
      { offsetHours: 12, score: 8, severity: 'clear', summary: 'Partly Cloudy', tempF: 40 },
    ]);
    expect(clearAllDay.actionCall).toBe('CLEAR ALL DAY');
    expect(clearAllDay.urgentLeaveNow).toBe(false);
    expect(clearAllDay.detailLine).toContain('Leave whenever');

    const leaveBeforeStorm = pickLocalDrivingCall([
      { offsetHours: 0, score: 5, severity: 'clear', summary: 'Clear', tempF: 36 },
      { offsetHours: 1, score: 15, severity: 'clear', summary: 'Cloudy', tempF: 35 },
      { offsetHours: 2, score: 70, severity: 'warning', summary: 'Moderate Snow', tempF: 30 },
    ]);
    expect(leaveBeforeStorm.actionCall).toBe('⚡ LEAVE NOW');
    expect(leaveBeforeStorm.urgentLeaveNow).toBe(true);
    expect(leaveBeforeStorm.kickerText).toBe('CLOSING WINDOW · 2H LEFT');
    expect(leaveBeforeStorm.detailLine).toContain('~2h');

    const waitTwoHours = pickLocalDrivingCall([
      { offsetHours: 0, score: 66, severity: 'warning', summary: 'Moderate Snow', tempF: 29 },
      { offsetHours: 1, score: 55, severity: 'warning', summary: 'Snow', tempF: 30 },
      { offsetHours: 2, score: 12, severity: 'clear', summary: 'Partly Cloudy', tempF: 32 },
    ]);
    expect(waitTwoHours.actionCall).toBe('WAIT 2 HRS');

    const svg = buildLocalForecastFieldSvg({
      bounds: [
        [41.5, -88.0],
        [42.2, -87.2],
      ],
      rows: 3,
      cols: 3,
      values: [0, 0.2, 0.5, 0.1, 0.75, 0.9, 0, 0.3, 0.4],
      timeLabel: 'Now',
    });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('radialGradient');

    // Never show "Mostly Clear" when residual snow or wind gusts drive a hazard call
    expect(
      describeLocalHazardReason(
        { severity: 'clear', conditionLabel: 'Mostly Clear', reasons: [] },
        { severity: 'warning', intensity: 0.65, reason: 'Snowpack lingering on highway' }
      )
    ).toBe('Still snow on roads');

    expect(
      describeLocalHazardReason(
        {
          severity: 'warning',
          conditionLabel: 'Mostly Clear',
          reasons: ['Strong crosswind gusts (65 km/h)'],
        },
        { severity: 'clear', intensity: 0, reason: null },
        65
      )
    ).toBe('Strong wind gusts (40 mph)');

    expect(
      describeLocalHazardReason(
        { severity: 'advisory', conditionLabel: 'Mostly Clear', reasons: ['Gusty winds (48 km/h)'] },
        { severity: 'warning', intensity: 0.72, reason: 'Post-storm black ice / refreeze risk' },
        48
      )
    ).toBe('Icy roads / refreeze risk');
  });
});
