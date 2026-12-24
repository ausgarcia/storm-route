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

async function resolveBestLocalLocation() {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status === 'granted') {
      let coords: { latitude: number; longitude: number } | null = null;
      try {
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        coords = current?.coords ?? null;
      } catch {
        // Fallback to last known GPS fix when background/timeout restricts active fix
      }
      if (!coords) {
        const last = await Location.getLastKnownPositionAsync();
        coords = last?.coords ?? null;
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
          try {
            const place = await reverseGeocode(coords.latitude, coords.longitude);
            if (place?.name) {
              label = place.name;
            }
          } catch {
            // Keep existing label or fallback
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
    if (cached && widgetAction !== 'WIDGET_CLICK') {
      renderWidget(
        <SavedRouteWidget snapshot={cached} width={width} height={height} />
      );
    }
    try {
      const fresh = await refreshCommuteWidgetSnapshot();
      renderWidget(
        <SavedRouteWidget
          snapshot={fresh ?? cached}
          width={width}
          height={height}
        />
      );
    } catch {
      renderWidget(
        <SavedRouteWidget snapshot={cached} width={width} height={height} />
      );
    }
    return;
  }

  if (widgetInfo.widgetName === 'LocalDrivingWidget') {
    const cached = await getCachedLocalSnapshot();
    if (cached && widgetAction !== 'WIDGET_CLICK') {
      renderWidget(
        <LocalDrivingWidget snapshot={cached} width={width} height={height} />
      );
    }
    try {
      const loc = await resolveBestLocalLocation();
      const fresh = await refreshLocalDrivingWidgetSnapshot(loc);
      renderWidget(
        <LocalDrivingWidget
          snapshot={fresh ?? cached}
          width={width}
          height={height}
        />
      );
    } catch {
      renderWidget(
        <LocalDrivingWidget snapshot={cached} width={width} height={height} />
      );
    }
  }
}
