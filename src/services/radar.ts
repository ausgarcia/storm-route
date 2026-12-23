import { RadarFrame, RadarTimeline } from '../types/weather';

interface RainViewerResponse {
  version?: string;
  generated?: number;
  host?: string;
  radar?: {
    past?: Array<{ time: number; path: string }>;
    nowcast?: Array<{ time: number; path: string }>;
  };
}

/**
 * Fetches global live precipitation radar & nowcast frames from RainViewer (free, no API key).
 */
export async function fetchRadarTimeline(): Promise<RadarTimeline> {
  const res = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`RainViewer returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as RainViewerResponse;
  const host = data.host || 'https://tilecache.rainviewer.com';

  const past = (data.radar?.past ?? []).slice(-8).map<RadarFrame>((f) => ({
    time: f.time,
    path: f.path,
    // Color scheme 6 (NEXRAD-like), smooth=1, snow=1
    tileUrlTemplate: `${host}${f.path}/256/{z}/{x}/{y}/6/1_1.png`,
    isNowcast: false,
  }));

  const nowcast = (data.radar?.nowcast ?? []).map<RadarFrame>((f) => ({
    time: f.time,
    path: f.path,
    tileUrlTemplate: `${host}${f.path}/256/{z}/{x}/{y}/6/1_1.png`,
    isNowcast: true,
  }));

  return {
    host,
    generated: data.generated ?? Math.floor(Date.now() / 1000),
    frames: [...past, ...nowcast],
  };
}
