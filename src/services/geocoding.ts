import { LatLon, PlaceSuggestion } from '../types/weather';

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

export async function searchPlaces(
  query: string,
  bias?: LatLon | null,
  signal?: AbortSignal
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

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
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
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
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return [];
    return searchPlacesNominatim(trimmed, signal);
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
        headers: { Accept: 'application/json' },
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

export async function reverseGeocode(lat: number, lon: number): Promise<PlaceSuggestion> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&lang=en`
    );
    if (res.ok) {
      const data = (await res.json()) as PhotonResponse;
      const p = data.features?.[0]?.properties;
      if (p) {
        const name = p.city || p.name || p.state || 'Current Location';
        const subtitle = [p.state, p.country].filter((s) => s && s !== name).join(', ');
        return {
          id: `gps_${lat.toFixed(4)}_${lon.toFixed(4)}`,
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
    // Fallback to raw coordinates
  }

  return {
    id: `gps_${lat.toFixed(4)}_${lon.toFixed(4)}`,
    name: 'Current Location',
    subtitle: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
    displayName: `Current Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
    lat,
    lon,
  };
}
