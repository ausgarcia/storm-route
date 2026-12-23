import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AnalyzedRoute, UnitSystem } from '../types/weather';
import {
  formatClockTime,
  formatDistance,
  formatDuration,
  formatPrecipitation,
  formatTemperature,
  formatVisibility,
  formatWind,
  SEVERITY_META,
} from '../utils/format';

interface HazardSummaryPanelProps {
  analyzedRoutes: AnalyzedRoute[];
  selectedRouteIndex: number;
  onSelectRouteIndex: (idx: number) => void;
  departureOffsetHours: number;
  onChangeDepartureOffset: (hours: number) => void;
  selectedWaypointIndex: number | null;
  onSelectWaypoint: (index: number) => void;
  units: UnitSystem;
}

const DEPARTURE_CHIPS = [0, 1, 2, 3, 6, 12];

export const HazardSummaryPanel: React.FC<HazardSummaryPanelProps> = ({
  analyzedRoutes,
  selectedRouteIndex,
  onSelectRouteIndex,
  departureOffsetHours,
  onChangeDepartureOffset,
  selectedWaypointIndex,
  onSelectWaypoint,
  units,
}) => {
  const active = analyzedRoutes[selectedRouteIndex];
  if (!active) return null;

  const meta = SEVERITY_META[active.worstSeverity];

  return (
    <View style={styles.container}>
      {/* Route alternatives selector */}
      {analyzedRoutes.length > 1 && (
        <View style={styles.altRow}>
          {analyzedRoutes.map((alt, idx) => {
            const altMeta = SEVERITY_META[alt.worstSeverity];
            const isSelected = idx === selectedRouteIndex;
            return (
              <Pressable
                key={alt.route.id}
                onPress={() => onSelectRouteIndex(idx)}
                style={[styles.altCard, isSelected && styles.altCardSelected]}
              >
                <View style={styles.altHeader}>
                  <View style={[styles.dot, { backgroundColor: altMeta.mapColor }]} />
                  <Text style={styles.altTitle} numberOfLines={1}>
                    Route {idx + 1}
                  </Text>
                  <Text style={[styles.altBadge, { color: altMeta.color }]}>
                    {altMeta.label}
                  </Text>
                </View>
                <Text style={styles.altStats}>
                  {formatDuration(alt.route.durationSeconds)} ·{' '}
                  {formatDistance(alt.route.distanceMeters, units)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Main Hazard Verdict Banner */}
      <View
        style={[
          styles.verdictBanner,
          { backgroundColor: meta.bg, borderColor: meta.border },
        ]}
      >
        <View style={styles.verdictTop}>
          <View style={[styles.severityPill, { backgroundColor: meta.mapColor }]}>
            <Text style={styles.severityPillText}>{meta.label.toUpperCase()}</Text>
          </View>
          <Text style={styles.tripMeta}>
            {formatDuration(active.route.durationSeconds)} ·{' '}
            {formatDistance(active.route.distanceMeters, units)}
          </Text>
        </View>
        <Text style={styles.verdictHeadline}>{active.headline}</Text>
        <Text style={styles.verdictSub}>{active.subheadline}</Text>
      </View>

      {/* Departure Time Shift Controls */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>DEPARTURE TIME</Text>
          <Text style={styles.sectionHint}>
            {departureOffsetHours === 0
              ? 'Leaving now'
              : `Leaving in +${departureOffsetHours}h (${formatClockTime(active.departureIso)})`}
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {DEPARTURE_CHIPS.map((hr) => {
            const isActive = departureOffsetHours === hr;
            return (
              <Pressable
                key={hr}
                onPress={() => onChangeDepartureOffset(hr)}
                style={[styles.depChip, isActive && styles.depChipActive]}
              >
                <Text style={[styles.depChipText, isActive && styles.depChipTextActive]}>
                  {hr === 0 ? 'Now' : `+${hr}h`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {active.bestAlternativeDeparture && (
          <Pressable
            onPress={() =>
              onChangeDepartureOffset(
                departureOffsetHours + active.bestAlternativeDeparture!.offsetHours
              )
            }
            style={styles.advisorCard}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.advisorTitle}>Safer departure window available</Text>
              <Text style={styles.advisorText}>
                Leaving +{active.bestAlternativeDeparture.offsetHours}h later (
                {formatClockTime(active.bestAlternativeDeparture.departureIso)}) improves
                conditions to {active.bestAlternativeDeparture.summary.toLowerCase()}.
              </Text>
            </View>
            <View style={styles.advisorBtn}>
              <Text style={styles.advisorBtnText}>Shift</Text>
            </View>
          </Pressable>
        )}
      </View>

      {/* Official NOAA/NWS Alerts (US) */}
      {active.alerts.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            ACTIVE OFFICIAL ALERTS ({active.alerts.length})
          </Text>
          {active.alerts.slice(0, 4).map((alert) => (
            <View key={alert.id} style={styles.alertCard}>
              <Text style={styles.alertEvent}>⚠ {alert.event}</Text>
              <Text style={styles.alertHeadline} numberOfLines={2}>
                {alert.headline}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Chronological Drive Timeline */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>DRIVE WEATHER TIMELINE</Text>
          <Text style={styles.sectionHint}>Tap a leg to zoom map</Text>
        </View>
        {active.waypoints.map((wp) => {
          const wpMeta = SEVERITY_META[wp.severity];
          const isSelected = selectedWaypointIndex === wp.index;
          return (
            <Pressable
              key={wp.index}
              onPress={() => onSelectWaypoint(wp.index)}
              style={[styles.timelineRow, isSelected && styles.timelineRowSelected]}
            >
              <View style={styles.timelineLeft}>
                <Text style={styles.timelineClock}>{formatClockTime(wp.etaIso)}</Text>
                <Text style={styles.timelineOffset}>
                  {wp.index === 0
                    ? 'Start'
                    : wp.index === active.waypoints.length - 1
                    ? 'Arrive'
                    : `+${formatDuration(wp.elapsedSeconds)}`}
                </Text>
                <Text style={styles.timelineDist}>
                  {formatDistance(wp.distanceMeters, units)}
                </Text>
              </View>

              <View style={[styles.timelineBar, { backgroundColor: wpMeta.mapColor }]} />

              <View style={styles.timelineBody}>
                <View style={styles.timelineTitleRow}>
                  <Text style={styles.timelineCond}>
                    {wp.conditionIcon} {wp.conditionLabel}
                  </Text>
                  <Text style={styles.timelineTemp}>
                    {formatTemperature(wp.temperatureC, units)}
                  </Text>
                </View>

                <Text style={styles.timelineMetrics}>
                  Wind {formatWind(wp.windSpeedKmh, units)}
                  {wp.windGustsKmh > wp.windSpeedKmh + 8
                    ? ` (gusts ${formatWind(wp.windGustsKmh, units)})`
                    : ''}
                  {wp.precipitationMm > 0.05
                    ? ` · Precip ${formatPrecipitation(wp.precipitationMm, units)}`
                    : ''}
                  {wp.visibilityMeters < 8000
                    ? ` · Vis ${formatVisibility(wp.visibilityMeters, units)}`
                    : ''}
                </Text>

                {wp.hazardReasons.length > 0 && (
                  <Text style={[styles.timelineReason, { color: wpMeta.color }]}>
                    {wp.hazardReasons.join(' · ')}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  altRow: {
    flexDirection: 'row',
    gap: 8,
  },
  altCard: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  altCardSelected: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
  },
  altHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  altTitle: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  altBadge: {
    fontSize: 10,
    fontWeight: '800',
  },
  altStats: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 4,
  },
  verdictBanner: {
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    gap: 5,
  },
  verdictTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  severityPill: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  severityPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  tripMeta: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  verdictHeadline: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  verdictSub: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 17,
  },
  section: {
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  sectionHint: {
    color: '#64748B',
    fontSize: 11,
  },
  chipRow: {
    gap: 6,
  },
  depChip: {
    backgroundColor: '#1E293B',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  depChipActive: {
    backgroundColor: '#0284C7',
    borderColor: '#38BDF8',
  },
  depChipText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  depChipTextActive: {
    color: '#FFFFFF',
  },
  advisorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
    borderRadius: 12,
    padding: 10,
  },
  advisorTitle: {
    color: '#34D399',
    fontSize: 12,
    fontWeight: '800',
  },
  advisorText: {
    color: '#E2E8F0',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  advisorBtn: {
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  advisorBtnText: {
    color: '#022C22',
    fontSize: 12,
    fontWeight: '800',
  },
  alertCard: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(248, 113, 113, 0.45)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  alertEvent: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '800',
  },
  alertHeadline: {
    color: '#F8FAFC',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#111C31',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 10,
  },
  timelineRowSelected: {
    borderColor: '#38BDF8',
    backgroundColor: '#172540',
  },
  timelineLeft: {
    width: 60,
    justifyContent: 'center',
  },
  timelineClock: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '800',
  },
  timelineOffset: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  timelineDist: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 1,
  },
  timelineBar: {
    width: 4,
    borderRadius: 2,
  },
  timelineBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 3,
  },
  timelineTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timelineCond: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  timelineTemp: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '800',
  },
  timelineMetrics: {
    color: '#94A3B8',
    fontSize: 11,
  },
  timelineReason: {
    fontSize: 11,
    fontWeight: '600',
  },
});
