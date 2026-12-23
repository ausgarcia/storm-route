import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { HazardSummaryPanel } from './src/components/HazardSummaryPanel';
import { PlaceSearchInput } from './src/components/PlaceSearchInput';
import { RadarControlsBar } from './src/components/RadarControlsBar';
import { RadarMap } from './src/components/RadarMap';
import { MapStatePayload } from './src/components/RadarMapHtml';
import { reverseGeocode } from './src/services/geocoding';
import { fetchRadarTimeline } from './src/services/radar';
import {
  CachedRouteData,
  planWeatherAwareTrip,
  reevaluateTripAtDeparture,
} from './src/services/tripPlanner';
import {
  AnalyzedRoute,
  LatLon,
  PlaceSuggestion,
  RadarFrame,
  UnitSystem,
} from './src/types/weather';
import {
  formatClockTime,
  formatTemperature,
  SEVERITY_META,
} from './src/utils/format';

const UNITS_STORAGE_KEY = 'stormroute_units_v1';

interface PresetTrip {
  label: string;
  origin: PlaceSuggestion;
  destination: PlaceSuggestion;
}

const PRESET_TRIPS: PresetTrip[] = [
  {
    label: 'Chicago → Minneapolis',
    origin: {
      id: 'preset_chi',
      name: 'Chicago',
      subtitle: 'Illinois, US',
      displayName: 'Chicago, IL',
      lat: 41.8781,
      lon: -87.6298,
    },
    destination: {
      id: 'preset_msp',
      name: 'Minneapolis',
      subtitle: 'Minnesota, US',
      displayName: 'Minneapolis, MN',
      lat: 44.9778,
      lon: -93.265,
    },
  },
  {
    label: 'Denver → Salt Lake City',
    origin: {
      id: 'preset_den',
      name: 'Denver',
      subtitle: 'Colorado, US',
      displayName: 'Denver, CO',
      lat: 39.7392,
      lon: -104.9903,
    },
    destination: {
      id: 'preset_slc',
      name: 'Salt Lake City',
      subtitle: 'Utah, US',
      displayName: 'Salt Lake City, UT',
      lat: 40.7608,
      lon: -111.891,
    },
  },
  {
    label: 'London → Edinburgh',
    origin: {
      id: 'preset_lon',
      name: 'London',
      subtitle: 'United Kingdom',
      displayName: 'London, UK',
      lat: 51.5074,
      lon: -0.1278,
    },
    destination: {
      id: 'preset_edi',
      name: 'Edinburgh',
      subtitle: 'Scotland, UK',
      displayName: 'Edinburgh, UK',
      lat: 55.9533,
      lon: -3.1883,
    },
  },
];

function StormRouteScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const [units, setUnits] = useState<UnitSystem>('imperial');
  const [origin, setOrigin] = useState<PlaceSuggestion | null>(null);
  const [destination, setDestination] = useState<PlaceSuggestion | null>(null);
  const [userLocation, setUserLocation] = useState<LatLon | null>(null);
  const [locating, setLocating] = useState(false);

  const [departureOffsetHours, setDepartureOffsetHours] = useState(0);
  const [cachedRoutes, setCachedRoutes] = useState<CachedRouteData[]>([]);
  const [analyzedRoutes, setAnalyzedRoutes] = useState<AnalyzedRoute[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [selectedWaypointIndex, setSelectedWaypointIndex] = useState<number | null>(null);
  const [focusWaypointIndex, setFocusWaypointIndex] = useState<number | null>(null);
  const [fitBoundsKey, setFitBoundsKey] = useState('');

  const [loadingRoute, setLoadingRoute] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Global RainViewer live radar state
  const [radarFrames, setRadarFrames] = useState<RadarFrame[]>([]);
  const [radarFrameIndex, setRadarFrameIndex] = useState(0);
  const [radarVisible, setRadarVisible] = useState(true);
  const [radarPlaying, setRadarPlaying] = useState(true);
  const [basemap, setBasemap] = useState<'dark' | 'light'>('dark');

  // Load saved unit preference
  useEffect(() => {
    AsyncStorage.getItem(UNITS_STORAGE_KEY)
      .then((val) => {
        if (val === 'imperial' || val === 'metric') setUnits(val);
      })
      .catch(() => {});
  }, []);

  const toggleUnits = useCallback(() => {
    setUnits((prev) => {
      const next = prev === 'imperial' ? 'metric' : 'imperial';
      AsyncStorage.setItem(UNITS_STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  // Load live RainViewer radar frames on mount & refresh every 10 minutes
  useEffect(() => {
    let active = true;
    const loadRadar = async () => {
      try {
        const timeline = await fetchRadarTimeline();
        if (active && timeline.frames.length > 0) {
          setRadarFrames(timeline.frames);
          setRadarFrameIndex(timeline.frames.length - 1);
        }
      } catch {
        // Radar stays optional if offline
      }
    };
    loadRadar();
    const refreshId = setInterval(loadRadar, 10 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(refreshId);
    };
  }, []);

  // Animate radar loop
  useEffect(() => {
    if (!radarVisible || !radarPlaying || radarFrames.length < 2) return;
    const timer = setInterval(() => {
      setRadarFrameIndex((prev) => (prev + 1) % radarFrames.length);
    }, 900);
    return () => clearInterval(timer);
  }, [radarVisible, radarPlaying, radarFrames.length]);

  const handleUseCurrentLocation = useCallback(async () => {
    setLocating(true);
    setErrorText(null);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 8000,
          });
        });
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setUserLocation({ lat, lon });
        const place = await reverseGeocode(lat, lon);
        setOrigin(place);
      } else {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setErrorText('Location permission denied. Type a starting city instead.');
          return;
        }
        const pos = await Location.getCurrentPositionAsync({});
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setUserLocation({ lat, lon });
        const place = await reverseGeocode(lat, lon);
        setOrigin(place);
      }
    } catch {
      setErrorText('Could not get current location. Enter a starting city manually.');
    } finally {
      setLocating(false);
    }
  }, []);

  const runTripCheck = useCallback(
    async (from: PlaceSuggestion, to: PlaceSuggestion, offsetHours = 0) => {
      setLoadingRoute(true);
      setErrorText(null);
      setSelectedWaypointIndex(null);
      setFocusWaypointIndex(null);

      try {
        const departureDate = new Date(Date.now() + offsetHours * 3600 * 1000);
        const result = await planWeatherAwareTrip(
          { lat: from.lat, lon: from.lon },
          { lat: to.lat, lon: to.lon },
          departureDate
        );
        setCachedRoutes(result.cachedRoutes);
        setAnalyzedRoutes(result.analyzedRoutes);
        setSelectedRouteIndex(0);
        setDepartureOffsetHours(offsetHours);
        setFitBoundsKey(`${from.id}_${to.id}_${Date.now()}`);
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : 'Unable to analyze route weather.'
        );
      } finally {
        setLoadingRoute(false);
      }
    },
    []
  );

  const handleChangeDepartureOffset = useCallback(
    (nextHours: number) => {
      const clamped = Math.max(0, Math.min(48, nextHours));
      setDepartureOffsetHours(clamped);
      if (cachedRoutes.length > 0) {
        const nextDate = new Date(Date.now() + clamped * 3600 * 1000);
        const updated = reevaluateTripAtDeparture(cachedRoutes, nextDate);
        setAnalyzedRoutes(updated);
      }
    },
    [cachedRoutes]
  );

  const handleSwap = useCallback(() => {
    setOrigin(destination);
    setDestination(origin);
  }, [origin, destination]);

  const handlePreset = useCallback(
    (preset: PresetTrip) => {
      setOrigin(preset.origin);
      setDestination(preset.destination);
      runTripCheck(preset.origin, preset.destination, 0);
    },
    [runTripCheck]
  );

  const activeRoute = analyzedRoutes[selectedRouteIndex] ?? null;
  const activeRadarFrame = radarFrames[radarFrameIndex] ?? null;

  const mapState: MapStatePayload = useMemo(() => {
    const segments =
      activeRoute?.waypoints
        .filter((wp) => wp.segmentCoordinates.length >= 2)
        .map((wp) => ({
          coords: wp.segmentCoordinates,
          color: SEVERITY_META[wp.severity].mapColor,
          severity: wp.severity,
        })) ?? [];

    const waypoints =
      activeRoute?.waypoints.map((wp) => ({
        index: wp.index,
        lat: wp.lat,
        lon: wp.lon,
        icon: wp.conditionIcon,
        tempLabel: formatTemperature(wp.temperatureC, units),
        etaLabel: formatClockTime(wp.etaIso),
        conditionLabel: wp.conditionLabel,
        severity: wp.severity,
        color: SEVERITY_META[wp.severity].mapColor,
        reasons: wp.hazardReasons,
      })) ?? [];

    return {
      segments,
      waypoints,
      radarTileUrl: activeRadarFrame?.tileUrlTemplate ?? null,
      radarVisible,
      radarOpacity: 0.68,
      basemap,
      selectedWaypointIndex,
      focusWaypointIndex,
      fitBoundsKey: `${fitBoundsKey}_${selectedRouteIndex}`,
      center: userLocation ? [userLocation.lat, userLocation.lon] : undefined,
    };
  }, [
    activeRoute,
    activeRadarFrame,
    radarVisible,
    basemap,
    selectedWaypointIndex,
    focusWaypointIndex,
    fitBoundsKey,
    selectedRouteIndex,
    units,
    userLocation,
  ]);

  const handleSelectWaypointFromTimeline = useCallback((idx: number) => {
    setSelectedWaypointIndex(idx);
    setFocusWaypointIndex(idx);
  }, []);

  const handleSelectWaypointFromMap = useCallback((idx: number) => {
    setSelectedWaypointIndex(idx);
  }, []);

  const plannerPanel = (
    <ScrollView
      style={styles.panelScroll}
      contentContainerStyle={styles.panelContent}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.brandTitle}>StormRoute</Text>
          <Text style={styles.brandSubtitle}>
            Global Drive-Time Weather & Live Radar
          </Text>
        </View>
        <Pressable onPress={toggleUnits} style={styles.unitToggle}>
          <Text style={styles.unitToggleText}>
            {units === 'imperial' ? '°F · mi' : '°C · km'}
          </Text>
        </Pressable>
      </View>

      {/* Search Box */}
      <View style={styles.searchCard}>
        <PlaceSearchInput
          label="Origin"
          badgeText="A"
          badgeColor="#2563EB"
          placeholder="Starting city or address..."
          value={origin}
          onSelect={setOrigin}
          bias={userLocation}
          onUseCurrentLocation={handleUseCurrentLocation}
          locating={locating}
        />

        <View style={styles.destRow}>
          <View style={{ flex: 1 }}>
            <PlaceSearchInput
              label="Destination"
              badgeText="B"
              badgeColor="#7C3AED"
              placeholder="Destination city or address..."
              value={destination}
              onSelect={setDestination}
              bias={origin ?? userLocation}
            />
          </View>
          <Pressable
            onPress={handleSwap}
            style={styles.swapBtn}
            accessibilityLabel="Swap origin and destination"
          >
            <Text style={styles.swapBtnText}>⇅</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => {
            if (origin && destination) {
              runTripCheck(origin, destination, departureOffsetHours);
            }
          }}
          disabled={!origin || !destination || loadingRoute}
          style={({ pressed }) => [
            styles.primaryBtn,
            (!origin || !destination || loadingRoute) && styles.primaryBtnDisabled,
            pressed && styles.primaryBtnPressed,
          ]}
        >
          {loadingRoute ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Check Route Weather</Text>
          )}
        </Pressable>

        {errorText && <Text style={styles.errorText}>{errorText}</Text>}
      </View>

      {/* Quick Global Demo Routes */}
      {analyzedRoutes.length === 0 && !loadingRoute && (
        <View style={styles.presetsSection}>
          <Text style={styles.presetsLabel}>TRY A SAMPLE DRIVE</Text>
          <View style={styles.presetsWrap}>
            {PRESET_TRIPS.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() => handlePreset(preset)}
                style={styles.presetChip}
              >
                <Text style={styles.presetChipText}>{preset.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.emptyHint}>
            Routes are sampled every ~20 minutes of driving time and checked against
            global hourly forecasts, live precipitation radar, and NOAA severe weather
            alerts in the US.
          </Text>
        </View>
      )}

      {/* Results & Timeline */}
      {analyzedRoutes.length > 0 && (
        <HazardSummaryPanel
          analyzedRoutes={analyzedRoutes}
          selectedRouteIndex={selectedRouteIndex}
          onSelectRouteIndex={(idx) => {
            setSelectedRouteIndex(idx);
            setSelectedWaypointIndex(null);
            setFocusWaypointIndex(null);
          }}
          departureOffsetHours={departureOffsetHours}
          onChangeDepartureOffset={handleChangeDepartureOffset}
          selectedWaypointIndex={selectedWaypointIndex}
          onSelectWaypoint={handleSelectWaypointFromTimeline}
          units={units}
        />
      )}
    </ScrollView>
  );

  const mapArea = (
    <View style={isWide ? styles.mapPaneWide : styles.mapPaneMobile}>
      <RadarMap state={mapState} onSelectWaypoint={handleSelectWaypointFromMap} />
      <RadarControlsBar
        radarVisible={radarVisible}
        onToggleRadar={() => setRadarVisible((v) => !v)}
        isPlaying={radarPlaying}
        onTogglePlay={() => setRadarPlaying((p) => !p)}
        frames={radarFrames}
        frameIndex={radarFrameIndex}
        onStepFrame={(delta) => {
          setRadarPlaying(false);
          setRadarFrameIndex((prev) =>
            radarFrames.length > 0
              ? (prev + delta + radarFrames.length) % radarFrames.length
              : 0
          );
        }}
        basemap={basemap}
        onToggleBasemap={() => setBasemap((b) => (b === 'dark' ? 'light' : 'dark'))}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      {isWide ? (
        <View style={styles.wideLayout}>
          <View style={styles.sidebar}>{plannerPanel}</View>
          {mapArea}
        </View>
      ) : (
        <View style={styles.mobileLayout}>
          {mapArea}
          <View style={styles.mobileSheet}>{plannerPanel}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StormRouteScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0B1120',
  },
  wideLayout: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 420,
    backgroundColor: '#0B1120',
    borderRightWidth: 1,
    borderRightColor: '#1E293B',
  },
  mapPaneWide: {
    flex: 1,
    position: 'relative',
  },
  mobileLayout: {
    flex: 1,
    flexDirection: 'column',
  },
  mapPaneMobile: {
    height: '44%',
    minHeight: 240,
    position: 'relative',
  },
  mobileSheet: {
    flex: 1,
    backgroundColor: '#0B1120',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  panelScroll: {
    flex: 1,
  },
  panelContent: {
    padding: 14,
    paddingBottom: 32,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandTitle: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  brandSubtitle: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 1,
  },
  unitToggle: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  unitToggleText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '800',
  },
  searchCard: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 8,
    zIndex: 30,
  },
  destRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    zIndex: 15,
  },
  swapBtn: {
    width: 40,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapBtnText: {
    color: '#94A3B8',
    fontSize: 18,
    fontWeight: '700',
  },
  primaryBtn: {
    backgroundColor: '#0284C7',
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  primaryBtnDisabled: {
    backgroundColor: '#1E293B',
    opacity: 0.6,
  },
  primaryBtnPressed: {
    backgroundColor: '#0369A1',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  errorText: {
    color: '#F87171',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  presetsSection: {
    gap: 8,
  },
  presetsLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  presetChipText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  emptyHint: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
});
