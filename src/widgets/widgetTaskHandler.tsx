import React from 'react';
import * as Location from 'expo-location';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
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

async function resolveBestLocalLocation() {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status === 'granted') {
      const last = await Location.getLastKnownPositionAsync();
      if (last?.coords) {
        const prev = await getSavedLastLocation();
        const label = prev?.label || 'Current Area';
        return await saveLastLocation(
          last.coords.latitude,
          last.coords.longitude,
          label
        );
      }
    }
  } catch {
    // Fallback cleanly to cached last location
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
