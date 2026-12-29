import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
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
import { LocalConditionsCard } from './src/components/LocalConditionsCard';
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
  buildCommuteSnapshotFromAnalysis,
  clearSavedCommuteRoute,
  getCachedCommuteSnapshot,
  getCachedLocalSnapshot,
  getSavedCommuteRoute,
  LocalDrivingSnapshot,
  refreshCommuteWidgetSnapshot,
  refreshLocalDrivingWidgetSnapshot,
  saveCommuteRoute,
  saveCommuteSnapshot,
  SavedCommute,
  saveLastLocation,
} from './src/services/widgetData';
import {
  pushLocalDrivingWidgetUpdate,
  pushSavedRouteWidgetUpdate,
} from './src/widgets/widgetSync';
import {
  AnalyzedRoute,
  LatLon,
  MapLayerMode,
  PlaceSuggestion,
  RadarFrame,
  UnitSystem,
} from './src/types/weather';
import {
  formatClockTime,
  formatDistance,
  formatDuration,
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

  const [searchOpen, setSearchOpen] = useState(true);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [pinDropTarget, setPinDropTarget] = useState<'origin' | 'destination' | null>(null);

  const [departureOffsetHours, setDepartureOffsetHours] = useState(0);
  const [cachedRoutes, setCachedRoutes] = useState<CachedRouteData[]>([]);
  const [analyzedRoutes, setAnalyzedRoutes] = useState<AnalyzedRoute[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [selectedWaypointIndex, setSelectedWaypointIndex] = useState<number | null>(null);
  const [focusWaypointIndex, setFocusWaypointIndex] = useState<number | null>(null);
  const [fitBoundsKey, setFitBoundsKey] = useState('');

  const [loadingRoute, setLoadingRoute] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [savedCommute, setSavedCommute] = useState<SavedCommute | null>(null);
  const [localSnapshot, setLocalSnapshot] = useState<LocalDrivingSnapshot | null>(null);
  const [loadingLocal, setLoadingLocal] = useState(false);

  // Global RainViewer live radar & Forecast Field layer state
  const [radarFrames, setRadarFrames] = useState<RadarFrame[]>([]);
  const [radarFrameIndex, setRadarFrameIndex] = useState(0);
  const [layerMode, setLayerMode] = useState<MapLayerMode>('radar');
  const [radarPlaying, setRadarPlaying] = useState(true);
  const [basemap, setBasemap] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    AsyncStorage.getItem(UNITS_STORAGE_KEY)
      .then((val) => {
        if (val === 'imperial' || val === 'metric') setUnits(val);
      })
      .catch(() => {});
    getSavedCommuteRoute()
      .then((saved) => {
        if (saved) setSavedCommute(saved);
      })
      .catch(() => {});

    // Re-render both Android widgets immediately on launch & resume
    // (Android resets widget RemoteViews to a blank initialLayout after APK updates)
    const syncWidgets = async () => {
      try {
        const cachedLocal = await getCachedLocalSnapshot();
        if (cachedLocal) setLocalSnapshot(cachedLocal);
      } catch {
        // Ignore cache read errors
      }
      if (Platform.OS === 'web') return;
      try {
        const [cachedCommute, cachedLocal] = await Promise.all([
          getCachedCommuteSnapshot(),
          getCachedLocalSnapshot(),
        ]);
        if (cachedLocal) setLocalSnapshot(cachedLocal);
        await Promise.all([
          pushSavedRouteWidgetUpdate(cachedCommute),
          pushLocalDrivingWidgetUpdate(cachedLocal),
        ]);
      } catch {
        // Ignore immediate cache push errors
      }

      // Refresh pinned commute widget in the background
      refreshCommuteWidgetSnapshot()
        .then((fresh) => {
          if (fresh) return pushSavedRouteWidgetUpdate(fresh);
        })
        .catch(() => {});

      // Keep Local Alert widget synced strictly to actual device GPS
      try {
        let perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted' && perm.canAskAgain) {
          perm = await Location.requestForegroundPermissionsAsync();
        }
        if (perm.status !== 'granted') return;
        const pos =
          (await Location.getLastKnownPositionAsync()) ??
          (await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }).catch(() => null));
        if (!pos?.coords) return;
        const { latitude: lat, longitude: lon } = pos.coords;
        setUserLocation({ lat, lon });
        const place = await reverseGeocode(lat, lon).catch(() => null);
        const loc = await saveLastLocation(
          lat,
          lon,
          place?.name || 'Current Area'
        );
        const snap = await refreshLocalDrivingWidgetSnapshot(loc);
        if (snap) setLocalSnapshot(snap);
        await pushLocalDrivingWidgetUpdate(snap);
      } catch {
        // Ignore silent GPS sync failures
      }
    };

    syncWidgets();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncWidgets();
      }
    });
    return () => sub.remove();
  }, []);

  const toggleUnits = useCallback(() => {
    setUnits((prev) => {
      const next = prev === 'imperial' ? 'metric' : 'imperial';
      AsyncStorage.setItem(UNITS_STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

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

  useEffect(() => {
    if (layerMode !== 'radar' || !radarPlaying || radarFrames.length < 2) return;
    const timer = setInterval(() => {
      setRadarFrameIndex((prev) => (prev + 1) % radarFrames.length);
    }, 900);
    return () => clearInterval(timer);
  }, [layerMode, radarPlaying, radarFrames.length]);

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
        saveLastLocation(lat, lon, place.name || 'Current Area')
          .then((loc) => refreshLocalDrivingWidgetSnapshot(loc))
          .then((snap) => {
            if (snap) setLocalSnapshot(snap);
            return pushLocalDrivingWidgetUpdate(snap);
          })
          .catch(() => {});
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
        saveLastLocation(lat, lon, place.name || 'Current Area')
          .then((loc) => refreshLocalDrivingWidgetSnapshot(loc))
          .then((snap) => {
            if (snap) setLocalSnapshot(snap);
            return pushLocalDrivingWidgetUpdate(snap);
          })
          .catch(() => {});
      }
    } catch {
      setErrorText('Could not get current location. Enter a starting city manually.');
    } finally {
      setLocating(false);
    }
  }, []);

  const handleRefreshLocalConditions = useCallback(async () => {
    setLoadingLocal(true);
    try {
      let lat: number | null = null;
      let lon: number | null = null;
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 8000,
          });
        });
        lat = pos.coords.latitude;
        lon = pos.coords.longitude;
      } else {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos =
            (await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            }).catch(() => null)) ??
            (await Location.getLastKnownPositionAsync());
          if (pos?.coords) {
            lat = pos.coords.latitude;
            lon = pos.coords.longitude;
          }
        }
      }

      if (lat != null && lon != null) {
        setUserLocation({ lat, lon });
        const place = await reverseGeocode(lat, lon).catch(() => null);
        const loc = await saveLastLocation(lat, lon, place?.name || 'Current Area');
        const snap = await refreshLocalDrivingWidgetSnapshot(loc);
        if (snap) setLocalSnapshot(snap);
        await pushLocalDrivingWidgetUpdate(snap);
      } else {
        const snap = await refreshLocalDrivingWidgetSnapshot();
        if (snap) setLocalSnapshot(snap);
        await pushLocalDrivingWidgetUpdate(snap);
      }
    } catch {
      // Ignore refresh failure gracefully
    } finally {
      setLoadingLocal(false);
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
        setLayerMode('gradient');
        setSearchOpen(false);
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
      if (clamped > 0 && layerMode === 'radar') {
        setLayerMode('gradient');
      }
      if (cachedRoutes.length > 0) {
        const nextDate = new Date(Date.now() + clamped * 3600 * 1000);
        const updated = reevaluateTripAtDeparture(cachedRoutes, nextDate);
        setAnalyzedRoutes(updated);
      }
    },
    [cachedRoutes, layerMode]
  );

  const handleStartPinDrop = useCallback(
    (target: 'origin' | 'destination') => {
      setPinDropTarget((prev) => {
        const next = prev === target ? null : target;
        if (next && !isWide) {
          setMapExpanded(true);
        }
        return next;
      });
    },
    [isWide]
  );

  const handleMapClick = useCallback(
    async (lat: number, lon: number) => {
      if (!pinDropTarget) return;
      const target = pinDropTarget;
      setPinDropTarget(null);
      if (!isWide) setMapExpanded(false);

      const provisional: PlaceSuggestion = {
        id: `pin_${lat.toFixed(4)}_${lon.toFixed(4)}`,
        name: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
        subtitle: 'Resolving location...',
        displayName: `Pin (${lat.toFixed(3)}, ${lon.toFixed(3)})`,
        lat,
        lon,
      };

      if (target === 'origin') setOrigin(provisional);
      else setDestination(provisional);

      const resolved = await reverseGeocode(lat, lon);
      if (target === 'origin') {
        setOrigin(resolved);
        if (destination) {
          runTripCheck(resolved, destination, departureOffsetHours);
        }
      } else {
        setDestination(resolved);
        if (origin) {
          runTripCheck(origin, resolved, departureOffsetHours);
        }
      }
    },
    [pinDropTarget, isWide, origin, destination, departureOffsetHours, runTripCheck]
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
      layerMode,
      forecastField: activeRoute?.forecastField ?? null,
      radarOpacity: 0.68,
      basemap,
      selectedWaypointIndex,
      focusWaypointIndex,
      fitBoundsKey: `${fitBoundsKey}_${selectedRouteIndex}`,
      center: userLocation ? [userLocation.lat, userLocation.lon] : undefined,
      pinDropTarget,
      draftOrigin: origin ? [origin.lat, origin.lon] : null,
      draftDestination: destination ? [destination.lat, destination.lon] : null,
    };
  }, [
    activeRoute,
    activeRadarFrame,
    layerMode,
    basemap,
    selectedWaypointIndex,
    focusWaypointIndex,
    fitBoundsKey,
    selectedRouteIndex,
    units,
    userLocation,
    pinDropTarget,
    origin,
    destination,
  ]);

  const isPinnedToWidget = useMemo(() => {
    if (!savedCommute || !origin || !destination) return false;
    return (
      Math.abs(savedCommute.origin.lat - origin.lat) < 0.01 &&
      Math.abs(savedCommute.origin.lon - origin.lon) < 0.01 &&
      Math.abs(savedCommute.destination.lat - destination.lat) < 0.01 &&
      Math.abs(savedCommute.destination.lon - destination.lon) < 0.01
    );
  }, [savedCommute, origin, destination]);

  const handleTogglePinWidget = useCallback(async () => {
    if (!origin || !destination || !activeRoute) return;
    if (isPinnedToWidget) {
      await clearSavedCommuteRoute();
      setSavedCommute(null);
      await pushSavedRouteWidgetUpdate(null);
    } else {
      const saved = await saveCommuteRoute(origin, destination);
      setSavedCommute(saved);
      const snap = buildCommuteSnapshotFromAnalysis(origin, destination, activeRoute);
      await saveCommuteSnapshot(snap);
      await pushSavedRouteWidgetUpdate(snap);
    }
  }, [origin, destination, activeRoute, isPinnedToWidget]);

  const handleSelectWaypointFromTimeline = useCallback((idx: number) => {
    setSelectedWaypointIndex(idx);
    setFocusWaypointIndex(idx);
  }, []);

  const handleSelectWaypointFromMap = useCallback((idx: number) => {
    setSelectedWaypointIndex(idx);
  }, []);

  // Compact Tactical HUD Header (Option B + D)
  const hudHeader = (
    <View style={styles.hudHeader}>
      <View style={styles.hudLeft}>
        {activeRoute && origin && destination ? (
          <>
            <Text style={styles.hudTitle} numberOfLines={1}>
              {origin.name} → {destination.name}
            </Text>
            <Text style={styles.hudSub} numberOfLines={1}>
              {formatDuration(activeRoute.route.durationSeconds)} ·{' '}
              {formatDistance(activeRoute.route.distanceMeters, units)} ·{' '}
              {departureOffsetHours === 0
                ? 'Departing Now'
                : `Departing +${departureOffsetHours}h`}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.hudTitle}>StormRoute</Text>
            <Text style={styles.hudSub}>Global Drive-Time Weather & Radar</Text>
          </>
        )}
      </View>

      <View style={styles.hudRight}>
        {activeRoute && (
          <View
            style={[
              styles.hudSevBadge,
              { backgroundColor: SEVERITY_META[activeRoute.worstSeverity].mapColor },
            ]}
          >
            <Text style={styles.hudSevText}>
              {SEVERITY_META[activeRoute.worstSeverity].label.toUpperCase()}
            </Text>
          </View>
        )}
        <Pressable onPress={toggleUnits} style={styles.hudBtn}>
          <Text style={styles.hudBtnText}>
            {units === 'imperial' ? '°F' : '°C'}
          </Text>
        </Pressable>
        {activeRoute && (
          <Pressable
            onPress={() => setSearchOpen((o) => !o)}
            style={[styles.hudBtn, searchOpen && styles.hudBtnActive]}
          >
            <Text style={styles.hudBtnText}>{searchOpen ? 'Done' : 'Change'}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  const searchCard = (searchOpen || !activeRoute) && (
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
        onPickOnMap={() => handleStartPinDrop('origin')}
        pickingOnMap={pinDropTarget === 'origin'}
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
            onPickOnMap={() => handleStartPinDrop('destination')}
            pickingOnMap={pinDropTarget === 'destination'}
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
          <Text style={styles.primaryBtnText}>Analyze Route Weather</Text>
        )}
      </Pressable>

      {errorText && <Text style={styles.errorText}>{errorText}</Text>}
    </View>
  );

  const localFieldSection = (
    <View style={styles.localTopWrap}>
      <LocalConditionsCard
        snapshot={localSnapshot}
        loading={loadingLocal}
        onRefresh={handleRefreshLocalConditions}
      />
    </View>
  );

  const dashboardBody = (
    <ScrollView
      style={styles.panelScroll}
      contentContainerStyle={styles.panelContent}
      keyboardShouldPersistTaps="handled"
    >
      {searchCard}

      {analyzedRoutes.length === 0 && !loadingRoute && (
        <View style={styles.presetsSection}>
          <Text style={styles.presetsLabel}>TRY A GLOBAL SAMPLE DRIVE</Text>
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
            Samples your route every ~20 min of drive time against global hourly
            forecasts, live RainViewer radar, and NOAA severe warnings in the US.
          </Text>
        </View>
      )}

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
          isPinnedToWidget={isPinnedToWidget}
          onTogglePinWidget={handleTogglePinWidget}
        />
      )}
    </ScrollView>
  );

  const mapArea = (
    <View
      style={
        isWide
          ? styles.mapPaneWide
          : mapExpanded
          ? styles.mapPaneExpanded
          : styles.mapPaneMobile
      }
    >
      <RadarMap
        state={mapState}
        onSelectWaypoint={handleSelectWaypointFromMap}
        onMapClick={handleMapClick}
      />
      {pinDropTarget && (
        <View style={styles.pinBannerWrap} pointerEvents="box-none">
          <View style={styles.pinBanner}>
            <Text style={styles.pinBannerText}>
              Tap map to drop {pinDropTarget === 'origin' ? 'Start (A)' : 'Destination (B)'} pin
            </Text>
            <Pressable
              onPress={() => {
                setPinDropTarget(null);
                if (!isWide) setMapExpanded(false);
              }}
              style={styles.pinBannerCancel}
            >
              <Text style={styles.pinBannerCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      )}
      <RadarControlsBar
        layerMode={layerMode}
        onChangeLayerMode={setLayerMode}
        hasForecastField={Boolean(activeRoute?.forecastField)}
        forecastTimeLabel={activeRoute?.forecastField?.timeLabel ?? null}
        departureOffsetHours={departureOffsetHours}
        onStepDepartureHours={(delta) =>
          handleChangeDepartureOffset(departureOffsetHours + delta)
        }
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
        expanded={mapExpanded}
        onToggleExpanded={() => setMapExpanded((e) => !e)}
        showExpandButton={!isWide}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      {hudHeader}
      {isWide ? (
        <View style={styles.wideLayout}>
          <View style={styles.sidebar}>{dashboardBody}</View>
          <View style={styles.mapColumnWide}>
            {localFieldSection}
            {mapArea}
          </View>
        </View>
      ) : (
        <View style={styles.mobileLayout}>
          {!mapExpanded && localFieldSection}
          {mapArea}
          {!mapExpanded && <View style={styles.mobileDashboard}>{dashboardBody}</View>}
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
    backgroundColor: '#060A13',
  },
  hudHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: '#060A13',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    gap: 10,
  },
  hudLeft: {
    flex: 1,
  },
  hudTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  hudSub: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  hudRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hudSevBadge: {
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  hudSevText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  hudBtn: {
    backgroundColor: '#111C33',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  hudBtnActive: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  hudBtnText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '800',
  },
  wideLayout: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 440,
    backgroundColor: '#060A13',
    borderRightWidth: 1,
    borderRightColor: '#1E293B',
  },
  mapColumnWide: {
    flex: 1,
    flexDirection: 'column',
  },
  localTopWrap: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#060A13',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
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
    height: '34%',
    minHeight: 205,
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  mapPaneExpanded: {
    flex: 1,
    position: 'relative',
  },
  mobileDashboard: {
    flex: 1,
    backgroundColor: '#060A13',
  },
  panelScroll: {
    flex: 1,
  },
  panelContent: {
    padding: 12,
    paddingBottom: 32,
    gap: 12,
  },
  searchCard: {
    backgroundColor: '#0E1729',
    borderRadius: 16,
    padding: 11,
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
    height: 42,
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
    fontSize: 13.5,
    fontWeight: '800',
  },
  errorText: {
    color: '#F87171',
    fontSize: 12,
    fontWeight: '600',
  },
  presetsSection: {
    gap: 8,
  },
  presetsLabel: {
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    backgroundColor: '#0E1729',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  presetChipText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyHint: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  pinBannerWrap: {
    position: 'absolute',
    top: 48,
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 30,
  },
  pinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.95)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    elevation: 6,
  },
  pinBannerText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '800',
  },
  pinBannerCancel: {
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pinBannerCancelText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '800',
  },
});
