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
  width?: number;
  height?: number;
}

export function SavedRouteWidget({
  snapshot,
  width = 320,
  height = 90,
}: SavedRouteWidgetProps) {
  const isCompactHeight = height < 115;
  const isNarrow = width < 220;

  if (!snapshot) {
    return (
      <FlexWidget
        clickAction="OPEN_APP"
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: '#070D1A',
          borderRadius: 18,
          borderWidth: 1,
          borderColor: '#1E293B',
          paddingHorizontal: 12,
          paddingVertical: 10,
          justifyContent: 'center',
          flexGap: 4,
        }}
      >
        <TextWidget
          text="STORMROUTE · COMMUTE"
          style={{
            fontSize: 9,
            fontWeight: '800',
            color: '#38BDF8',
            letterSpacing: 0.6,
          }}
        />
        <TextWidget
          text="No watched route"
          style={{
            fontSize: 14,
            fontWeight: '800',
            color: '#F8FAFC',
          }}
        />
        {!isCompactHeight && (
          <TextWidget
            text="Tap to open & Pin a route"
            style={{
              fontSize: 11,
              color: '#94A3B8',
            }}
            maxLines={1}
          />
        )}
      </FlexWidget>
    );
  }

  const badgeColor = LEVEL_COLOR[snapshot.severity];
  const badgeText = LEVEL_LABEL[snapshot.severity];
  const segments =
    snapshot.segmentSeverities.length > 0
      ? snapshot.segmentSeverities.slice(0, isNarrow ? 6 : 10)
      : [snapshot.severity];

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#070D1A',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#1E293B',
        paddingHorizontal: 12,
        paddingVertical: isCompactHeight ? 8 : 11,
        justifyContent: 'center',
        flexGap: isCompactHeight ? 5 : 8,
      }}
    >
      {/* Top Row: Route Title (compact) or Kicker + Badge + Refresh */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text={isCompactHeight ? snapshot.routeTitle : 'STORMROUTE · COMMUTE'}
          maxLines={1}
          truncate="END"
          style={
            isCompactHeight
              ? {
                  fontSize: 13,
                  fontWeight: '800',
                  color: '#F8FAFC',
                }
              : {
                  fontSize: 9,
                  fontWeight: '800',
                  color: '#38BDF8',
                  letterSpacing: 0.6,
                }
          }
        />
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 5,
          }}
        >
          <FlexWidget
            style={{
              backgroundColor: badgeColor,
              borderRadius: 999,
              paddingHorizontal: 7,
              paddingVertical: 2,
            }}
          >
            <TextWidget
              text={badgeText}
              style={{
                fontSize: 8.5,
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
              paddingHorizontal: 6,
              paddingVertical: 1,
              borderWidth: 1,
              borderColor: '#1E293B',
            }}
          >
            <TextWidget
              text="↻"
              style={{
                fontSize: 10,
                fontWeight: '800',
                color: '#E2E8F0',
              }}
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>

      {/* Route Title & Meta (shown on taller sizes) */}
      {!isCompactHeight && (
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
          {!isNarrow && (
            <TextWidget
              text={snapshot.metaText}
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: '#94A3B8',
              }}
            />
          )}
        </FlexWidget>
      )}

      {/* Color-Coded Drive Gradient Bar */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          width: 'match_parent',
          height: isCompactHeight ? 6 : 8,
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
            fontSize: isCompactHeight ? 11.5 : 13,
            fontWeight: '800',
            color: badgeColor,
          }}
        />
        {!isNarrow && (
          <TextWidget
            text={snapshot.updatedLabel}
            style={{
              fontSize: 9.5,
              fontWeight: '600',
              color: '#64748B',
            }}
          />
        )}
      </FlexWidget>
    </FlexWidget>
  );
}
