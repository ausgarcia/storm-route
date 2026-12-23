import React from 'react';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { LocalDrivingSnapshot } from '../services/widgetData';

export interface LocalDrivingWidgetProps {
  snapshot: LocalDrivingSnapshot | null;
  width?: number;
  height?: number;
}

const FALLBACK_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">` +
  `<defs><clipPath id="rc"><rect width="140" height="140" rx="22" ry="22"/></clipPath></defs>` +
  `<g clip-path="url(#rc)">` +
  `<rect width="140" height="140" fill="#0B1528"/>` +
  `<circle cx="70" cy="70" r="52" fill="none" stroke="#38BDF8" stroke-width="1.2" opacity="0.3"/>` +
  `<circle cx="70" cy="70" r="32" fill="none" stroke="#38BDF8" stroke-width="1.2" opacity="0.35"/>` +
  `<circle cx="70" cy="70" r="4.5" fill="#38BDF8" stroke="#F8FAFC" stroke-width="1.6"/>` +
  `<rect x="0.75" y="0.75" width="138.5" height="138.5" rx="21.5" ry="21.5" fill="none" stroke="#1E293B" stroke-width="1.5"/>` +
  `</g></svg>`;

export function LocalDrivingWidget({
  snapshot,
  width = 320,
  height = 96,
}: LocalDrivingWidgetProps) {
  const isCompactHeight = height < 115;
  const isNarrow = width < 210;
  const mapSize = isCompactHeight ? 58 : isNarrow ? 72 : 96;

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
          padding: 10,
          flexDirection: 'row',
          alignItems: 'center',
          flexGap: 10,
        }}
      >
        <SvgWidget
          svg={FALLBACK_SVG}
          style={{
            width: mapSize,
            height: mapSize,
          }}
        />
        <FlexWidget
          style={{
            flex: 1,
            justifyContent: 'center',
            flexGap: 3,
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
          <TextWidget
            text="Open StormRoute"
            style={{
              fontSize: 13.5,
              fontWeight: '800',
              color: '#F8FAFC',
            }}
          />
          {!isCompactHeight && (
            <TextWidget
              text="Set your location once for live local alerts."
              maxLines={2}
              style={{
                fontSize: 10.5,
                color: '#94A3B8',
              }}
            />
          )}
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
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#1E293B',
        paddingHorizontal: 11,
        paddingVertical: isCompactHeight ? 8 : 11,
        flexDirection: 'row',
        alignItems: 'center',
        flexGap: 11,
      }}
    >
      {/* Left: Rounded Local Forecast Field Mini-Map */}
      {!isNarrow && (
        <SvgWidget
          svg={snapshot.forecastFieldSvg || FALLBACK_SVG}
          style={{
            width: mapSize,
            height: mapSize,
          }}
        />
      )}

      {/* Right: Tightly stacked Leave Now / Wait Verdict + Area Details */}
      <FlexWidget
        style={{
          flex: 1,
          justifyContent: 'center',
          flexGap: isCompactHeight ? 4 : 6,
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
            text={
              isCompactHeight
                ? `${snapshot.locationLabel} · ${snapshot.tempLabel}`
                : 'LOCAL FIELD'
            }
            maxLines={1}
            truncate="END"
            style={{
              fontSize: 9.5,
              fontWeight: '800',
              color: '#38BDF8',
              letterSpacing: 0.5,
            }}
          />
          <FlexWidget
            clickAction="REFRESH_LOCAL"
            accessibilityLabel="Refresh local driving weather"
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

        {/* Full-Width Bold Action Verdict Pill */}
        <FlexWidget
          style={{
            width: 'match_parent',
            backgroundColor: callColor,
            borderRadius: 9,
            paddingHorizontal: 10,
            paddingVertical: isCompactHeight ? 3 : 5,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <TextWidget
            text={snapshot.actionCall}
            maxLines={1}
            style={{
              fontSize: isCompactHeight ? 12.5 : 14,
              fontWeight: '900',
              color: '#060A13',
              letterSpacing: 0.4,
            }}
          />
        </FlexWidget>

        {/* Condition Detail */}
        <TextWidget
          text={snapshot.detailLine}
          maxLines={isCompactHeight ? 1 : 2}
          truncate="END"
          style={{
            fontSize: 11,
            fontWeight: '700',
            color: '#E2E8F0',
          }}
        />

        {/* Location + Temp + Updated (on taller sizes) */}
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
        )}
      </FlexWidget>
    </FlexWidget>
  );
}
