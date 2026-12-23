import React, { useMemo, useState } from 'react';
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
  SEVERITY_ORDER,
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
  isPinnedToWidget?: boolean;
  onTogglePinWidget?: () => void;
}

const CHART_OFFSETS = [0, 1, 2, 3, 6, 9];

export const HazardSummaryPanel: React.FC<HazardSummaryPanelProps> = ({
  analyzedRoutes,
  selectedRouteIndex,
  onSelectRouteIndex,
  departureOffsetHours,
  onChangeDepartureOffset,
  selectedWaypointIndex,
  onSelectWaypoint,
  units,
  isPinnedToWidget,
  onTogglePinWidget,
}) => {
  const [showFullTimeline, setShowFullTimeline] = useState(false);
  const active = analyzedRoutes[selectedRouteIndex];

  const telemetry = useMemo(() => {
    if (!active || active.waypoints.length === 0) return null;
    let peakPrecipMm = 0;
    let maxGustKmh = 0;
    let minVisM = Infinity;
    let minTempC = Infinity;
    let maxTempC = -Infinity;
    let worstWp = active.waypoints[0];

    for (const wp of active.waypoints) {
      if (wp.precipitationMm > peakPrecipMm) peakPrecipMm = wp.precipitationMm;
      const gust = Math.max(wp.windSpeedKmh, wp.windGustsKmh);
      if (gust > maxGustKmh) maxGustKmh = gust;
      if (wp.visibilityMeters > 0 && wp.visibilityMeters < minVisM) {
        minVisM = wp.visibilityMeters;
      }
      if (wp.temperatureC < minTempC) minTempC = wp.temperatureC;
      if (wp.temperatureC > maxTempC) maxTempC = wp.temperatureC;
      if (SEVERITY_ORDER[wp.severity] > SEVERITY_ORDER[worstWp.severity]) {
        worstWp = wp;
      }
    }

    return {
      peakPrecipMm,
      maxGustKmh,
      minVisM: Number.isFinite(minVisM) ? minVisM : 24000,
      minTempC,
      maxTempC,
      worstWp,
    };
  }, [active]);

  if (!active || !telemetry) return null;

  const meta = SEVERITY_META[active.worstSeverity];
  const arrivalWp = active.waypoints[active.waypoints.length - 1];
  const startWp = active.waypoints[0];

  // Pick 6 departure chart options (Now, +1h, +2h, +3h, +6h, +9h relative to current departure)
  const chartOptions = CHART_OFFSETS.map((off) =>
    active.departureOptions.find((o) => o.offsetHours === off)
  ).filter((o): o is NonNullable<typeof o> => Boolean(o));

  const maxScore = Math.max(
    1,
    ...chartOptions.map((o) => o.hazardScore)
  );

  // Alternate route (if OSRM returned 2 routes)
  const altIndex = analyzedRoutes.length > 1 ? (selectedRouteIndex === 0 ? 1 : 0) : -1;
  const altRoute = altIndex >= 0 ? analyzedRoutes[altIndex] : null;
  const altTimeDeltaSec = altRoute
    ? altRoute.route.durationSeconds - active.route.durationSeconds
    : 0;

  return (
    <View style={styles.container}>
      {/* =======================================================
          OPTION D: HERO DRIVE HAZARD GRADIENT TIMELINE CARD
      ======================================================= */}
      <View
        style={[
          styles.heroCard,
          { borderColor: meta.border, backgroundColor: '#0E172A' },
        ]}
      >
        <View style={styles.heroTop}>
          <View style={[styles.heroBadge, { backgroundColor: meta.bg, borderColor: meta.border }]}>
            <Text style={[styles.heroBadgeText, { color: meta.color }]}>
              {active.worstSeverity === 'clear'
                ? 'CLEAR ROUTE'
                : `${meta.label.toUpperCase()} ON ROUTE`}
            </Text>
          </View>
          {onTogglePinWidget ? (
            <Pressable
              onPress={onTogglePinWidget}
              style={[
                styles.pinWidgetBtn,
                isPinnedToWidget && styles.pinWidgetBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.pinWidgetText,
                  isPinnedToWidget && styles.pinWidgetTextActive,
                ]}
              >
                {isPinnedToWidget ? '★ Widget Pinned' : '☆ Pin to Widget'}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.heroEta}>
              ETA {arrivalWp ? formatClockTime(arrivalWp.etaIso) : '--:--'}
            </Text>
          )}
        </View>

        <Text style={styles.heroHeadline}>{active.headline}</Text>

        {/* Prominent Selected Departure Banner */}
        <View style={styles.departureBanner}>
          <View style={styles.departureBannerLeft}>
            <Text style={styles.departureBannerKicker}>SELECTED DEPARTURE</Text>
            <Text style={styles.departureBannerTime}>
              {departureOffsetHours === 0
                ? `Now · ${startWp ? formatClockTime(startWp.etaIso) : ''}`
                : `+${departureOffsetHours}h · ${startWp ? formatClockTime(startWp.etaIso) : ''}`}
            </Text>
          </View>
          <View style={styles.departureBannerRight}>
            <Text style={styles.departureBannerKicker}>ARRIVAL</Text>
            <Text style={styles.departureBannerEta}>
              {arrivalWp ? formatClockTime(arrivalWp.etaIso) : '--:--'}
            </Text>
          </View>
        </View>

        {/* Above-the-Fold Primary Recommendation Action Banner */}
        {active.bestAlternativeDeparture ? (
          <Pressable
            onPress={() =>
              onChangeDepartureOffset(
                departureOffsetHours + active.bestAlternativeDeparture!.offsetHours
              )
            }
            style={styles.recHeroBanner}
          >
            <View style={styles.recHeroLeft}>
              <Text style={styles.recHeroKicker}>★ RECOMMENDED</Text>
              <Text style={styles.recHeroTitle}>
                Leave +{active.bestAlternativeDeparture.offsetHours}h later ·{' '}
                {formatClockTime(active.bestAlternativeDeparture.departureIso)}
              </Text>
              <Text style={styles.recHeroSub} numberOfLines={1}>
                {active.bestAlternativeDeparture.summary}
              </Text>
            </View>
            <View style={styles.recHeroCta}>
              <Text style={styles.recHeroCtaText}>
                Apply +{active.bestAlternativeDeparture.offsetHours}h →
              </Text>
            </View>
          </Pressable>
        ) : active.worstSeverity === 'clear' ? (
          <View style={styles.recHeroOptimal}>
            <Text style={styles.recHeroOptimalText}>
              ✓ RECOMMENDED · Leave now — best departure window
            </Text>
          </View>
        ) : (
          <View style={styles.recHeroDelay}>
            <Text style={styles.recHeroDelayText}>
              ⚠ RECOMMENDED · Delay travel if possible (no clearer window in 12h)
            </Text>
          </View>
        )}

        {/* Proportional Color-Coded Drive Gradient Bar */}
        <View style={styles.gradientWrap}>
          <View style={styles.gradientBar}>
            {active.waypoints.map((wp) => (
              <Pressable
                key={wp.index}
                onPress={() => onSelectWaypoint(wp.index)}
                style={[
                  styles.gradientSeg,
                  { backgroundColor: SEVERITY_META[wp.severity].mapColor },
                ]}
              />
            ))}
          </View>
          <View style={styles.gradientLabels}>
            <Text style={styles.gradLbl}>
              {startWp ? formatClockTime(startWp.etaIso) : 'Start'}
            </Text>
            {active.worstSeverity !== 'clear' && telemetry.worstWp && (
              <Text style={[styles.gradLbl, { color: meta.color, fontWeight: '800' }]}>
                Peak: {formatClockTime(telemetry.worstWp.etaIso)} (+
                {formatDuration(telemetry.worstWp.elapsedSeconds)})
              </Text>
            )}
            <Text style={styles.gradLbl}>
              {arrivalWp ? formatClockTime(arrivalWp.etaIso) : 'Arrive'}
            </Text>
          </View>
        </View>

        <View style={[styles.calloutBox, { backgroundColor: meta.bg }]}>
          <Text style={[styles.calloutText, { color: '#E2E8F0' }]}>
            {active.subheadline}
          </Text>
        </View>
      </View>

      {/* =======================================================
          OPTION B: 4-METRIC HAZARD TELEMETRY STRIP
      ======================================================= */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>PEAK PRECIP</Text>
          <Text
            style={[
              styles.kpiVal,
              { color: telemetry.peakPrecipMm >= 4 ? '#F87171' : telemetry.peakPrecipMm > 0.2 ? '#FBBF24' : '#34D399' },
            ]}
          >
            {telemetry.peakPrecipMm > 0.05
              ? formatPrecipitation(telemetry.peakPrecipMm, units)
              : 'Dry'}
          </Text>
          <Text style={styles.kpiSub}>max rate</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>MAX GUST</Text>
          <Text
            style={[
              styles.kpiVal,
              { color: telemetry.maxGustKmh >= 60 ? '#FB923C' : telemetry.maxGustKmh >= 45 ? '#FBBF24' : '#38BDF8' },
            ]}
          >
            {formatWind(telemetry.maxGustKmh, units)}
          </Text>
          <Text style={styles.kpiSub}>crosswind</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>MIN VIS</Text>
          <Text
            style={[
              styles.kpiVal,
              { color: telemetry.minVisM < 2000 ? '#F87171' : telemetry.minVisM < 5000 ? '#FBBF24' : '#34D399' },
            ]}
          >
            {formatVisibility(telemetry.minVisM, units)}
          </Text>
          <Text style={styles.kpiSub}>lowest</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>TEMP</Text>
          <Text
            style={[
              styles.kpiVal,
              { color: telemetry.minTempC <= 0.5 ? '#60A5FA' : '#E2E8F0' },
            ]}
          >
            {formatTemperature(telemetry.minTempC, units).replace(/[°FC]/g, '')}–
            {formatTemperature(telemetry.maxTempC, units)}
          </Text>
          <Text style={styles.kpiSub}>
            {telemetry.minTempC <= 0.5 ? 'freeze risk' : 'above 32°F'}
          </Text>
        </View>
      </View>

      {/* =======================================================
          OPTION B: INTERACTIVE DEPARTURE RISK BAR CHART BY HOUR
      ======================================================= */}
      <View style={styles.chartCard}>
        <View style={styles.chartHeader}>
          <Text style={styles.sectionTitle}>DEPARTURE RISK BY HOUR</Text>
          <Text style={styles.chartHint}>
            {active.bestAlternativeDeparture
              ? `Best: +${active.bestAlternativeDeparture.offsetHours}h (${active.bestAlternativeDeparture.summary})`
              : departureOffsetHours === 0
              ? 'Tap a bar to shift'
              : `Shifted +${departureOffsetHours}h`}
          </Text>
        </View>

        <View style={styles.barsRow}>
          {chartOptions.map((opt) => {
            const barMeta = SEVERITY_META[opt.worstSeverity];
            const isBest =
              active.bestAlternativeDeparture?.offsetHours === opt.offsetHours;
            const isCurrent = opt.offsetHours === 0;
            const barHeight =
              opt.hazardScore === 0
                ? 10
                : Math.max(16, Math.round((opt.hazardScore / maxScore) * 44));

            return (
              <Pressable
                key={opt.offsetHours}
                onPress={() =>
                  onChangeDepartureOffset(departureOffsetHours + opt.offsetHours)
                }
                style={styles.barCol}
              >
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: barHeight,
                        backgroundColor: barMeta.mapColor,
                        opacity: isCurrent ? 1 : 0.72,
                      },
                      isCurrent && styles.barFillActive,
                    ]}
                  />
                </View>
                <View style={isCurrent ? styles.barLabelPillActive : undefined}>
                  <Text
                    style={[
                      styles.barLabel,
                      isCurrent && styles.barLabelActive,
                      isBest && !isCurrent && styles.barLabelBest,
                    ]}
                  >
                    {opt.offsetHours === 0
                      ? departureOffsetHours === 0
                        ? 'Now'
                        : `+${departureOffsetHours}h`
                      : `+${departureOffsetHours + opt.offsetHours}h`}
                    {isBest ? ' ★' : ''}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {departureOffsetHours > 0 && (
          <Pressable
            onPress={() => onChangeDepartureOffset(0)}
            style={styles.resetDepBtn}
          >
            <Text style={styles.resetDepText}>Reset to Leave Now</Text>
          </Pressable>
        )}
      </View>

      {/* =======================================================
          OPTION D: SMART AVOIDANCE CARDS (SHIFT vs ALT ROUTE)
      ======================================================= */}
      {(active.bestAlternativeDeparture || altRoute) && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SMART WAYS TO AVOID WEATHER</Text>
          <View style={styles.avoidGrid}>
            {active.bestAlternativeDeparture && (
              <Pressable
                onPress={() =>
                  onChangeDepartureOffset(
                    departureOffsetHours + active.bestAlternativeDeparture!.offsetHours
                  )
                }
                style={[styles.avoidCard, styles.avoidCardGood]}
              >
                <Text style={[styles.avoidTag, { color: '#34D399' }]}>RECOMMENDED</Text>
                <Text style={styles.avoidTitle}>
                  Leave +{active.bestAlternativeDeparture.offsetHours}h Later
                </Text>
                <Text style={styles.avoidDesc}>
                  Depart {formatClockTime(active.bestAlternativeDeparture.departureIso)} ·{' '}
                  {active.bestAlternativeDeparture.summary}
                </Text>
                <View style={styles.avoidPillGood}>
                  <Text style={styles.avoidPillGoodText}>Shift Departure</Text>
                </View>
              </Pressable>
            )}

            {altRoute && (
              <Pressable
                onPress={() => onSelectRouteIndex(altIndex)}
                style={styles.avoidCard}
              >
                <Text
                  style={[
                    styles.avoidTag,
                    { color: SEVERITY_META[altRoute.worstSeverity].color },
                  ]}
                >
                  ALT ROUTE {altIndex + 1}
                </Text>
                <Text style={styles.avoidTitle} numberOfLines={1}>
                  {altRoute.route.summary || `Route ${altIndex + 1}`}
                </Text>
                <Text style={styles.avoidDesc}>
                  {altTimeDeltaSec >= 0 ? '+' : '-'}
                  {formatDuration(Math.abs(altTimeDeltaSec))} ·{' '}
                  {formatDistance(altRoute.route.distanceMeters, units)}
                </Text>
                <View
                  style={[
                    styles.avoidPillAlt,
                    {
                      backgroundColor: SEVERITY_META[altRoute.worstSeverity].bg,
                      borderColor: SEVERITY_META[altRoute.worstSeverity].border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.avoidPillAltText,
                      { color: SEVERITY_META[altRoute.worstSeverity].color },
                    ]}
                  >
                    {SEVERITY_META[altRoute.worstSeverity].label} · Switch
                  </Text>
                </View>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* =======================================================
          ACTIVE OFFICIAL NOAA/NWS ALERTS STRIP
      ======================================================= */}
      {active.alerts.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            OFFICIAL SEVERE ALERTS ({active.alerts.length})
          </Text>
          {active.alerts.slice(0, 3).map((alert) => (
            <View key={alert.id} style={styles.alertStrip}>
              <Text style={styles.alertEvent}>⚠ {alert.event}</Text>
              <Text style={styles.alertHeadline} numberOfLines={2}>
                {alert.headline}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* =======================================================
          OPTION B: HORIZONTAL UPCOMING ROUTE SEGMENTS STRIP
      ======================================================= */}
      <View style={styles.section}>
        <View style={styles.chartHeader}>
          <Text style={styles.sectionTitle}>ROUTE SEGMENTS</Text>
          <Pressable onPress={() => setShowFullTimeline((v) => !v)}>
            <Text style={styles.toggleTimelineText}>
              {showFullTimeline
                ? 'Hide full list ▲'
                : `Full timeline (${active.waypoints.length}) ▼`}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.segStrip}
        >
          {active.waypoints.map((wp) => {
            const wpMeta = SEVERITY_META[wp.severity];
            const isSelected = selectedWaypointIndex === wp.index;
            return (
              <Pressable
                key={wp.index}
                onPress={() => onSelectWaypoint(wp.index)}
                style={[
                  styles.miniCard,
                  { borderTopColor: wpMeta.mapColor },
                  isSelected && styles.miniCardSelected,
                ]}
              >
                <Text style={[styles.mcEta, { color: wpMeta.color }]}>
                  {formatClockTime(wp.etaIso)}
                </Text>
                <Text style={styles.mcDist}>
                  {wp.index === 0
                    ? 'Start'
                    : wp.index === active.waypoints.length - 1
                    ? 'Arrive'
                    : formatDistance(wp.distanceMeters, units)}
                </Text>
                <Text style={styles.mcIcon}>{wp.conditionIcon}</Text>
                <Text style={styles.mcTemp}>
                  {formatTemperature(wp.temperatureC, units)}
                </Text>
                <Text style={styles.mcCond} numberOfLines={1}>
                  {wp.conditionLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Expandable detailed vertical timeline */}
      {showFullTimeline && (
        <View style={styles.section}>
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
                      ? ` · ${formatPrecipitation(wp.precipitationMm, units)}`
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
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 11,
  },
  heroCard: {
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    gap: 9,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  heroEta: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '800',
  },
  pinWidgetBtn: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pinWidgetBtnActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    borderColor: '#38BDF8',
  },
  pinWidgetText: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
  },
  pinWidgetTextActive: {
    color: '#7DD3FC',
    fontWeight: '800',
  },
  heroHeadline: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '900',
    lineHeight: 21,
  },
  departureBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  departureBannerLeft: {
    gap: 1,
  },
  departureBannerRight: {
    alignItems: 'flex-end',
    gap: 1,
  },
  departureBannerKicker: {
    color: '#7DD3FC',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  departureBannerTime: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  departureBannerEta: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '800',
  },
  recHeroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderColor: '#10B981',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  recHeroLeft: {
    flex: 1,
    gap: 2,
  },
  recHeroKicker: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  recHeroTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  recHeroSub: {
    color: '#A7F3D0',
    fontSize: 11.5,
    fontWeight: '700',
  },
  recHeroCta: {
    backgroundColor: '#10B981',
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  recHeroCtaText: {
    color: '#04110B',
    fontSize: 12,
    fontWeight: '900',
  },
  recHeroOptimal: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.45)',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  recHeroOptimalText: {
    color: '#34D399',
    fontSize: 12,
    fontWeight: '800',
  },
  recHeroDelay: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.5)',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  recHeroDelayText: {
    color: '#FBBF24',
    fontSize: 12,
    fontWeight: '800',
  },
  gradientWrap: {
    gap: 5,
  },
  gradientBar: {
    height: 14,
    borderRadius: 999,
    overflow: 'hidden',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  gradientSeg: {
    flex: 1,
  },
  gradientLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  gradLbl: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
  },
  calloutBox: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  calloutText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 7,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#0E1729',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  kpiLabel: {
    color: '#64748B',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  kpiVal: {
    fontSize: 13,
    fontWeight: '900',
    marginTop: 3,
  },
  kpiSub: {
    color: '#94A3B8',
    fontSize: 9,
    marginTop: 1,
  },
  chartCard: {
    backgroundColor: '#0E1729',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 14,
    padding: 11,
    gap: 8,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  chartHint: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '800',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    height: 64,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  barTrack: {
    width: '100%',
    height: 46,
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
  },
  barFillActive: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  barLabelPillActive: {
    backgroundColor: '#38BDF8',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  barLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
  },
  barLabelActive: {
    color: '#060A13',
    fontSize: 11,
    fontWeight: '900',
  },
  barLabelBest: {
    color: '#34D399',
    fontWeight: '900',
  },
  resetDepBtn: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
  },
  resetDepText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
  },
  section: {
    gap: 7,
  },
  avoidGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  avoidCard: {
    flex: 1,
    backgroundColor: '#0E1729',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 14,
    padding: 11,
    gap: 4,
  },
  avoidCardGood: {
    borderColor: 'rgba(52, 211, 153, 0.48)',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  avoidTag: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  avoidTitle: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '900',
  },
  avoidDesc: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 15,
  },
  avoidPillGood: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  avoidPillGoodText: {
    color: '#022C22',
    fontSize: 11,
    fontWeight: '900',
  },
  avoidPillAlt: {
    marginTop: 4,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  avoidPillAltText: {
    fontSize: 11,
    fontWeight: '800',
  },
  alertStrip: {
    backgroundColor: 'rgba(239, 68, 68, 0.13)',
    borderColor: 'rgba(248, 113, 113, 0.45)',
    borderWidth: 1,
    borderRadius: 12,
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
  toggleTimelineText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
  },
  segStrip: {
    gap: 8,
    paddingRight: 8,
  },
  miniCard: {
    width: 106,
    backgroundColor: '#0E1729',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderTopWidth: 3,
    borderRadius: 12,
    padding: 9,
    gap: 2,
  },
  miniCardSelected: {
    borderColor: '#38BDF8',
    backgroundColor: '#162440',
  },
  mcEta: {
    fontSize: 10.5,
    fontWeight: '900',
  },
  mcDist: {
    color: '#64748B',
    fontSize: 9.5,
    fontWeight: '700',
  },
  mcIcon: {
    fontSize: 20,
    marginVertical: 3,
  },
  mcTemp: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '900',
  },
  mcCond: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#0E1729',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 10,
  },
  timelineRowSelected: {
    borderColor: '#38BDF8',
    backgroundColor: '#162440',
  },
  timelineLeft: {
    width: 58,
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
