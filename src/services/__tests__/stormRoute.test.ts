import { describe, expect, it } from 'vitest';
import { RouteAlternative, HourlyWeatherSeries } from '../../types/weather';
import { buildAnalyzedRoute } from '../departureAdvisor';
import { sampleRouteWaypoints } from '../routeSampler';
import { evaluateWaypointAtDeparture, findClosestHourIndex } from '../weather';
import { classifyDrivingHazard } from '../weatherClassifier';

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
