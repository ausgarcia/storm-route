import React from 'react';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { LocalDrivingSnapshot } from '../services/widgetData';

export interface LocalDrivingWidgetProps {
  snapshot: LocalDrivingSnapshot | null;
}

const FALLBACK_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">` +
  `<rect width="140" height="140" rx="18" ry="18" fill="#0B1528"/>` +
  `<circle cx="70" cy="70" r="52" fill="none" stroke="#38BDF8" stroke-width="1.2" opacity="0.3"/>` +
  `<circle cx="70" cy="70" r="32" fill="none" stroke="#38BDF8" stroke-width="1.2" opacity="0.35"/>` +
  `<circle cx="70" cy="70" r="4.5" fill="#38BDF8" stroke="#F8FAFC" stroke-width="1.6"/>` +
  `</svg>`;

export function LocalDrivingWidget({ snapshot }: LocalDrivingWidgetProps) {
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
          padding: 12,
          flexDirection: 'row',
          alignItems: 'center',
          flexGap: 12,
        }}
      >
        <SvgWidget
          svg={FALLBACK_SVG}
          style={{
            width: 88,
            height: 88,
          }}
        />
        <FlexWidget
          style={{
            flex: 1,
            justifyContent: 'center',
            flexGap: 4,
          }}
        >
          <TextWidget
            text="LOCAL DRIVING"
            style={{
              fontSize: 10,
              fontWeight: '800',
              color: '#38BDF8',
              letterSpacing: 0.6,
            }}
          />
          <TextWidget
            text="Open StormRoute"
            style={{
              fontSize: 15,
              fontWeight: '800',
              color: '#F8FAFC',
            }}
          />
          <TextWidget
            text="Set your location once to enable live local Forecast Field alerts."
            maxLines={2}
            style={{
              fontSize: 11,
              color: '#94A3B8',
            }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const callColor = (snapshot.actionColor || '#38BDF8') as `#${string}`;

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
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
        flexGap: 12,
      }}
    >
      {/* Left: Local Forecast Field Mini-Map */}
      <SvgWidget
        svg={snapshot.forecastFieldSvg || FALLBACK_SVG}
        style={{
          width: 96,
          height: 96,
        }}
      />

      {/* Right: Leave Now / Wait Verdict + Area Details */}
      <FlexWidget
        style={{
          flex: 1,
          height: 'match_parent',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: 'match_parent',
          }}
        >
          <TextWidget
            text="LOCAL FIELD"
            style={{
              fontSize: 9,
              fontWeight: '800',
              color: '#38BDF8',
              letterSpacing: 0.6,
            }}
          />
          <FlexWidget
            clickAction="REFRESH_LOCAL"
            accessibilityLabel="Refresh local driving weather"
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

        {/* Big Bold Action Verdict Pill */}
        <FlexWidget
          style={{
            backgroundColor: callColor,
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 4,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextWidget
            text={snapshot.actionCall}
            maxLines={1}
            style={{
              fontSize: 14,
              fontWeight: '900',
              color: '#060A13',
              letterSpacing: 0.4,
            }}
          />
        </FlexWidget>

        {/* Condition Detail */}
        <TextWidget
          text={snapshot.detailLine}
          maxLines={2}
          truncate="END"
          style={{
            fontSize: 11,
            fontWeight: '700',
            color: '#E2E8F0',
          }}
        />

        {/* Location + Temp + Updated */}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: 'match_parent',
          }}
        >
          <TextWidget
            text={`${snapshot.locationLabel} · ${snapshot.tempLabel}`}
            maxLines={1}
            truncate="END"
            style={{
              fontSize: 10,
              fontWeight: '600',
              color: '#94A3B8',
            }}
          />
          <TextWidget
            text={snapshot.updatedLabel}
            style={{
              fontSize: 9,
              color: '#64748B',
            }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
