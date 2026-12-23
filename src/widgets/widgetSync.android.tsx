import React from 'react';
import { requestWidgetUpdate } from 'react-native-android-widget';
import {
  CommuteWidgetSnapshot,
  LocalDrivingSnapshot,
} from '../services/widgetData';
import { LocalDrivingWidget } from './LocalDrivingWidget';
import { SavedRouteWidget } from './SavedRouteWidget';

export async function pushSavedRouteWidgetUpdate(
  snapshot: CommuteWidgetSnapshot | null
): Promise<void> {
  try {
    await requestWidgetUpdate({
      widgetName: 'SavedRouteWidget',
      renderWidget: (info) => (
        <SavedRouteWidget
          snapshot={snapshot}
          width={info.width}
          height={info.height}
        />
      ),
      widgetNotFound: () => {
        // User has not added the widget to their home screen yet.
      },
    });
  } catch {
    // Ignore when running outside native Android widget host.
  }
}

export async function pushLocalDrivingWidgetUpdate(
  snapshot: LocalDrivingSnapshot | null
): Promise<void> {
  try {
    await requestWidgetUpdate({
      widgetName: 'LocalDrivingWidget',
      renderWidget: (info) => (
        <LocalDrivingWidget
          snapshot={snapshot}
          width={info.width}
          height={info.height}
        />
      ),
      widgetNotFound: () => {
        // User has not added the widget to their home screen yet.
      },
    });
  } catch {
    // Ignore when running outside native Android widget host.
  }
}
