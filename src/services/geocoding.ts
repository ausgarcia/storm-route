import { Platform } from 'react-native';
import { LatLon, PlaceSuggestion } from '../types/weather';

// Photon and Nominatim reject Android's default okhttp User-Agent with HTTP 403.
// On web browsers, setting User-Agent is forbidden by Fetch spec, so only set on native.
const NATIVE_HEADERS: Record<string, string> =
  Platform.OS === 'web'
    ? { Accept: 'application/json' }
    : {
        Accept: 'application/json',
        'User-Agent': 'StormRoute/0.3 (https://github.com/ausgarcia/storm-route)',
      };

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    name?: string;
    city?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    street?: string;
    housenumber?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface OpenMeteoGeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country?: string;
  country_code?: string;
}

export async function searchPlaces(
  query: string,
  bias?: LatLon | null,
  signal?: AbortSignal
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // 1. Try Photon (great for full addresses, cities, and POIs globally)
  const photonHits = await searchPlacesPhoton(trimmed, bias, signal);
  if (photonHits.length > 0 || signal?.aborted) return photonHits;

  // 2. Fallback to Nominatim (addresses + cities)
  const nomHits = await searchPlacesNominatim(trimmed, signal);
  if (nomHits.length > 0 || signal?.aborted) return nomHits;

  // 3. Final fallback to Open-Meteo Geocoding (fast, never blocks mobile clients)
  return searchPlacesOpenMeteo(trimmed, signal);
}

async function searchPlacesPhoton(
  trimmed: string,
  bias?: LatLon | null,
  signal?: AbortSignal
): Promise<PlaceSuggestion[]> {
  const params = new URLSearchParams({
    q: trimmed,
    limit: '6',
    lang: 'en',
  });
  if (bias) {
    params.set('lat', bias.lat.toFixed(4));
    params.set('lon', bias.lon.toFixed(4));
  }

  try {
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
      headers: NATIVE_HEADERS,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as PhotonResponse;
    const features = data.features ?? [];

    const seen = new Set<string>();
    const results: PlaceSuggestion[] = [];

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const coords = f.geometry?.coordinates;
      const p = f.properties;
      if (!coords || coords.length < 2 || !p) continue;

      const [lon, lat] = coords;
      const primary =
        p.name ||
        [p.housenumber, p.street].filter(Boolean).join(' ') ||
        p.city ||
        p.state ||
        p.country ||
        `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

      const subtitleParts = [p.city, p.state, p.country].filter(
        (part): part is string => Boolean(part) && part !== primary
      );
      const uniqueSubtitle = Array.from(new Set(subtitleParts)).join(', ');
      const displayName = uniqueSubtitle ? `${primary}, ${uniqueSubtitle}` : primary;

      const dedupeKey = `${displayName.toLowerCase()}_${lat.toFixed(2)}_${lon.toFixed(2)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        id: `${p.osm_type ?? 'p'}_${p.osm_id ?? i}_${lat.toFixed(4)}`,
        name: primary,
        subtitle: uniqueSubtitle,
        displayName,
        lat,
        lon,
        countryCode: p.countrycode,
      });
    }

    return results;
  } catch {
    return [];
  }
}

async function searchPlacesNominatim(
  query: string,
  signal?: AbortSignal
): Promise<PlaceSuggestion[]> {
  try {
    const params = new URLSearchParams({
      q: query,
      format: 'json',
      limit: '5',
      addressdetails: '1',
    });
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        signal,
        headers: NATIVE_HEADERS,
      }
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      place_id: number;
      display_name: string;
      lat: string;
      lon: string;
    }>;

    return rows.map((row) => {
      const parts = row.display_name.split(',').map((s) => s.trim());
      return {
        id: `nom_${row.place_id}`,
        name: parts[0] || row.display_name,
        subtitle: parts.slice(1, 3).join(', '),
        displayName: parts.slice(0, 3).join(', '),
        lat: Number(row.lat),
        lon: Number(row.lon),
      };
    });
  } catch {
    return [];
  }
}

async function searchPlacesOpenMeteo(
  query: string,
  signal?: AbortSignal
): Promise<PlaceSuggestion[]> {
  try {
    const params = new URLSearchParams({
      name: query,
      count: '6',
      language: 'en',
      format: 'json',
    });
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`,
      {
        signal,
        headers: { Accept: 'application/json' },
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: OpenMeteoGeoResult[] };
    return (data.results ?? []).map((r) => {
      const subtitle = [r.admin1, r.country].filter(Boolean).join(', ');
      return {
        id: `om_${r.id}`,
        name: r.name,
        subtitle,
        displayName: subtitle ? `${r.name}, ${subtitle}` : r.name,
        lat: r.latitude,
        lon: r.longitude,
        countryCode: r.country_code,
      };
    });
  } catch {
    return [];
  }
}

export async function reverseGeocode(lat: number, lon: number): Promise<PlaceSuggestion> {
  // 1. Try Photon reverse
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&lang=en`,
      { headers: NATIVE_HEADERS }
    );
    if (res.ok) {
      const data = (await res.json()) as PhotonResponse;
      const p = data.features?.[0]?.properties;
      if (p) {
        const name = p.city || p.name || p.state || 'Pinned Location';
        const subtitle = [p.state, p.country].filter((s) => s && s !== name).join(', ');
        return {
          id: `pin_${lat.toFixed(4)}_${lon.toFixed(4)}`,
          name,
          subtitle,
          displayName: subtitle ? `${name}, ${subtitle}` : name,
          lat,
          lon,
          countryCode: p.countrycode,
        };
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  // 2. Fallback to Nominatim reverse
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&format=json`,
      { headers: NATIVE_HEADERS }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        display_name?: string;
        address?: {
          city?: string;
          town?: string;
          village?: string;
          county?: string;
          state?: string;
          country?: string;
        };
      };
      const addr = data.address;
      const name =
        addr?.city ||
        addr?.town ||
        addr?.village ||
        addr?.county ||
        data.display_name?.split(',')[0]?.trim() ||
        'Pinned Location';
      const subtitle = [addr?.state, addr?.country]
        .filter((s): s is string => Boolean(s) && s !== name)
        .join(', ');
      return {
        id: `pin_${lat.toFixed(4)}_${lon.toFixed(4)}`,
        name,
        subtitle,
        displayName: subtitle ? `${name}, ${subtitle}` : name,
        lat,
        lon,
      };
    }
  } catch {
    // Fallback to raw coordinates
  }

  return {
    id: `pin_${lat.toFixed(4)}_${lon.toFixed(4)}`,
    name: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
    subtitle: 'Pinned on map',
    displayName: `Pin (${lat.toFixed(3)}, ${lon.toFixed(3)})`,
    lat,
    lon,
  };
}
