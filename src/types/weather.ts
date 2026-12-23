export type UnitSystem = 'imperial' | 'metric';

export type HazardSeverity = 'clear' | 'advisory' | 'warning' | 'severe';

export type MapLayerMode = 'radar' | 'gradient' | 'off';

export type RoadClass = 'motorway' | 'primary' | 'local';

export interface RouteRoadSegment {
  endDistanceMeters: number;
  roadClass: RoadClass;
}

export interface ForecastFieldOverlay {
  /** [[southLat, westLon], [northLat, eastLon]] */
  bounds: [[number, number], [number, number]];
  rows: number;
  cols: number;
  /** Row-major intensities in [0, 1] from south-to-north, west-to-east */
  values: number[];
  /** Human-readable time window label for the HUD */
  timeLabel: string;
}

export interface LatLon {
  lat: number;
  lon: number;
}

export interface PlaceSuggestion {
  id: string;
  name: string;
  subtitle: string;
  displayName: string;
  lat: number;
  lon: number;
  countryCode?: string;
}

export interface RouteAlternative {
  id: string;
  index: number;
  summary: string;
  distanceMeters: number;
  durationSeconds: number;
  /** Polyline coordinates as [lat, lon] pairs */
  coordinates: [number, number][];
  /** Optional road-class segments from OSRM steps for dynamic plow/clearing estimates */
  roadSegments?: RouteRoadSegment[];
}

export interface SampledPoint {
  index: number;
  lat: number;
  lon: number;
  /** Distance from start in meters */
  distanceMeters: number;
  /** Elapsed driving time from departure in seconds */
  elapsedSeconds: number;
  /** Segment polyline [lat, lon][] starting at this waypoint */
  segmentCoordinates: [number, number][];
  /** Road class at this waypoint (motorway / primary / local) */
  roadClass?: RoadClass;
}

export interface HourlyWeatherSeries {
  /** ISO UTC timestamps (e.g. "2026-12-23T15:00") */
  time: string[];
  temperatureC: number[];
  precipitationMm: number[];
  rainMm: number[];
  snowfallCm: number[];
  snowDepthMeters?: number[];
  weatherCode: number[];
  windSpeedKmh: number[];
  windGustsKmh: number[];
  visibilityMeters: number[];
  precipProbability: number[];
}

export interface WaypointForecast {
  index: number;
  lat: number;
  lon: number;
  distanceMeters: number;
  elapsedSeconds: number;
  etaIso: string;
  segmentCoordinates: [number, number][];
  temperatureC: number;
  precipitationMm: number;
  rainMm: number;
  snowfallCm: number;
  weatherCode: number;
  conditionLabel: string;
  conditionIcon: string;
  windSpeedKmh: number;
  windGustsKmh: number;
  visibilityMeters: number;
  precipProbability: number;
  severity: HazardSeverity;
  hazardReasons: string[];
  /** Raw hourly series cached for instant departure-time shifting */
  hourlySeries: HourlyWeatherSeries;
}

export interface WeatherAlert {
  id: string;
  event: string;
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
  headline: string;
  areaDesc: string;
  onset?: string;
  expires?: string;
}

export interface DepartureOption {
  offsetHours: number;
  departureIso: string;
  worstSeverity: HazardSeverity;
  hazardScore: number;
  severeCount: number;
  warningCount: number;
  advisoryCount: number;
  summary: string;
}

export interface AnalyzedRoute {
  route: RouteAlternative;
  departureIso: string;
  waypoints: WaypointForecast[];
  alerts: WeatherAlert[];
  worstSeverity: HazardSeverity;
  hazardScore: number;
  headline: string;
  subheadline: string;
  departureOptions: DepartureOption[];
  bestAlternativeDeparture: DepartureOption | null;
  forecastField: ForecastFieldOverlay | null;
}

export interface RadarFrame {
  time: number;
  path: string;
  tileUrlTemplate: string;
  isNowcast: boolean;
}

export interface RadarTimeline {
  host: string;
  generated: number;
  frames: RadarFrame[];
}
