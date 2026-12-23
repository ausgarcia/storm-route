import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { CommuteWidgetSnapshot } from '../services/widgetData';
import { HazardSeverity } from '../types/weather';

const LEVEL_COLOR: Record<HazardSeverity, `#${string}`> = {
  clear: '#10B981',
  advisory: '#F59E0B',
  warning: '#F97316',
  severe: '#EF4444',
};

const LEVEL_LABEL: Record<HazardSeverity, string> = {
  clear: 'CLEAR',
  advisory: 'CAUTION',
  warning: 'HAZARD',
  severe: 'SEVERE',
};

export interface SavedRouteWidgetProps {
  snapshot: CommuteWidgetSnapshot | null;
}

export function SavedRouteWidget({ snapshot }: SavedRouteWidgetProps) {
  if (!snapshot) {
    return (
      <FlexWidget
        clickAction="OPEN_APP"
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: '#070D1A',
          borderRadius: 20,
          borderWidth: 1,
          borderColor: '#1E293B',
          padding: 14,
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            width: 'match_parent',
          }}
        >
          <TextWidget
            text="STORMROUTE · COMMUTE"
            style={{
              fontSize: 10,
              fontWeight: '800',
              color: '#38BDF8',
              letterSpacing: 0.6,
            }}
          />
          <TextWidget
            text="PIN A ROUTE"
            style={{
              fontSize: 10,
              fontWeight: '800',
              color: '#94A3B8',
            }}
          />
        </FlexWidget>
        <FlexWidget style={{ flexGap: 4 }}>
          <TextWidget
            text="No watched route yet"
            style={{
              fontSize: 16,
              fontWeight: '800',
              color: '#F8FAFC',
            }}
          />
          <TextWidget
            text="Tap to open StormRoute and tap Pin Widget on any route."
            style={{
              fontSize: 12,
              color: '#94A3B8',
            }}
            maxLines={2}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const badgeColor = LEVEL_COLOR[snapshot.severity];
  const badgeText = LEVEL_LABEL[snapshot.severity];
  const segments =
    snapshot.segmentSeverities.length > 0
      ? snapshot.segmentSeverities.slice(0, 12)
      : [snapshot.severity];

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#070D1A',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#1E293B',
        padding: 14,
        justifyContent: 'space-between',
      }}
    >
      {/* Top Row: Label + Hazard Badge + Refresh */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text="STORMROUTE · COMMUTE"
          style={{
            fontSize: 10,
            fontWeight: '800',
            color: '#38BDF8',
            letterSpacing: 0.6,
          }}
        />
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 6,
          }}
        >
          <FlexWidget
            style={{
              backgroundColor: badgeColor,
              borderRadius: 999,
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            <TextWidget
              text={badgeText}
              style={{
                fontSize: 9,
                fontWeight: '900',
                color: '#060A13',
              }}
            />
          </FlexWidget>
          <FlexWidget
            clickAction="REFRESH_COMMUTE"
            accessibilityLabel="Refresh commute weather"
            style={{
              backgroundColor: '#111C33',
              borderRadius: 999,
              paddingHorizontal: 7,
              paddingVertical: 2,
              borderWidth: 1,
              borderColor: '#1E293B',
            }}
          >
            <TextWidget
              text="↻"
              style={{
                fontSize: 11,
                fontWeight: '800',
                color: '#E2E8F0',
              }}
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>

      {/* Route Title & Meta */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text={snapshot.routeTitle}
          maxLines={1}
          truncate="END"
          style={{
            fontSize: 15,
            fontWeight: '800',
            color: '#F8FAFC',
          }}
        />
        <TextWidget
          text={snapshot.metaText}
          style={{
            fontSize: 11,
            fontWeight: '700',
            color: '#94A3B8',
          }}
        />
      </FlexWidget>

      {/* Color-Coded Drive Gradient Bar */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          width: 'match_parent',
          height: 8,
          borderRadius: 4,
          overflow: 'hidden',
          flexGap: 2,
        }}
      >
        {segments.map((lvl, idx) => (
          <FlexWidget
            key={`seg-${idx}`}
            style={{
              flex: 1,
              height: 'match_parent',
              backgroundColor: LEVEL_COLOR[lvl],
              borderRadius: 2,
            }}
          />
        ))}
      </FlexWidget>

      {/* Bottom Row: Actionable Departure Call + Updated Time */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text={snapshot.verdictTitle}
          maxLines={1}
          truncate="END"
          style={{
            fontSize: 13,
            fontWeight: '800',
            color: badgeColor,
          }}
        />
        <TextWidget
          text={snapshot.updatedLabel}
          style={{
            fontSize: 10,
            fontWeight: '600',
            color: '#64748B',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
