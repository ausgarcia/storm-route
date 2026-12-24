import React from 'react';
import * as Location from 'expo-location';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { reverseGeocode } from '../services/geocoding';
import {
  getCachedCommuteSnapshot,
  getCachedLocalSnapshot,
  getSavedLastLocation,
  refreshCommuteWidgetSnapshot,
  refreshLocalDrivingWidgetSnapshot,
  saveLastLocation,
} from '../services/widgetData';
import { LocalDrivingWidget } from './LocalDrivingWidget';
import { SavedRouteWidget } from './SavedRouteWidget';

function movedSignificantly(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number
): boolean {
  const dLat = Math.abs(aLat - bLat);
  const dLon = Math.abs(aLon - bLon);
  return dLat > 0.03 || dLon > 0.03; // ~2 miles
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(null);
      });
  });
}

async function resolveBestLocalLocation() {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status === 'granted') {
      // Prefer instant getLastKnownPositionAsync in background widget tasks so Android never kills the task waiting on GPS
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      const isFresh =
        last?.timestamp != null && Date.now() - last.timestamp < 15 * 60 * 1000;
      let coords: { latitude: number; longitude: number } | null =
        isFresh && last?.coords ? last.coords : null;

      if (!coords) {
        const current = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }),
          4000
        );
        coords = current?.coords ?? last?.coords ?? null;
      }

      if (coords) {
        const prev = await getSavedLastLocation();
        let label = prev?.label || '';
        const shouldLookupLabel =
          !label ||
          label === 'Current Area' ||
          !prev ||
          movedSignificantly(coords.latitude, coords.longitude, prev.lat, prev.lon);

        if (shouldLookupLabel) {
          const place = await withTimeout(
            reverseGeocode(coords.latitude, coords.longitude),
            4000
          );
          if (place?.name) {
            label = place.name;
          }
        }
        return await saveLastLocation(
          coords.latitude,
          coords.longitude,
          label || 'Current Area'
        );
      }
    }
  } catch {
    // Fallback cleanly to cached last GPS location
  }
  return getSavedLastLocation();
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetInfo, widgetAction, renderWidget } = props;
  const { width, height } = widgetInfo;

  if (widgetAction === 'WIDGET_DELETED') {
    return;
  }

  if (widgetInfo.widgetName === 'SavedRouteWidget') {
    const cached = await getCachedCommuteSnapshot();
    renderWidget(
      <SavedRouteWidget snapshot={cached} width={width} height={height} />
    );
    try {
      const fresh = await withTimeout(refreshCommuteWidgetSnapshot(), 12000);
      if (fresh) {
        renderWidget(
          <SavedRouteWidget snapshot={fresh} width={width} height={height} />
        );
      }
    } catch {
      // Cached widget already rendered above
    }
    return;
  }

  if (widgetInfo.widgetName === 'LocalDrivingWidget') {
    const cached = await getCachedLocalSnapshot();
    renderWidget(
      <LocalDrivingWidget snapshot={cached} width={width} height={height} />
    );
    try {
      const loc = await resolveBestLocalLocation();
      const fresh = await withTimeout(
        refreshLocalDrivingWidgetSnapshot(loc),
        12000
      );
      if (fresh) {
        renderWidget(
          <LocalDrivingWidget snapshot={fresh} width={width} height={height} />
        );
      }
    } catch {
      // Cached widget already rendered above
    }
  }
}
