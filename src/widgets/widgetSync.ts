import {
  CommuteWidgetSnapshot,
  LocalDrivingSnapshot,
} from '../services/widgetData';

export async function pushSavedRouteWidgetUpdate(
  _snapshot: CommuteWidgetSnapshot | null
): Promise<void> {
  // No-op on non-Android platforms.
}

export async function pushLocalDrivingWidgetUpdate(
  _snapshot: LocalDrivingSnapshot | null
): Promise<void> {
  // No-op on non-Android platforms.
}
