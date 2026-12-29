import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LocalDrivingSnapshot } from '../services/widgetData';
import { MiniSvgPreview } from './MiniSvgPreview';

export interface LocalConditionsCardProps {
  snapshot: LocalDrivingSnapshot | null;
  loading: boolean;
  onRefresh: () => void;
}

const FALLBACK_FIELD_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140">` +
  `<defs><clipPath id="rc"><rect width="140" height="140" rx="22" ry="22"/></clipPath>` +
  `<radialGradient id="bg" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#11203B"/><stop offset="100%" stop-color="#050A14"/></radialGradient></defs>` +
  `<g clip-path="url(#rc)">` +
  `<rect width="140" height="140" fill="url(#bg)"/>` +
  `<circle cx="70" cy="70" r="54" fill="none" stroke="#38BDF8" stroke-width="1" opacity="0.28"/>` +
  `<circle cx="70" cy="70" r="34" fill="none" stroke="#38BDF8" stroke-width="1" opacity="0.32"/>` +
  `<circle cx="70" cy="70" r="15" fill="none" stroke="#38BDF8" stroke-width="1" opacity="0.36"/>` +
  `<line x1="70" y1="12" x2="70" y2="128" stroke="#38BDF8" stroke-width="0.8" opacity="0.22"/>` +
  `<line x1="12" y1="70" x2="128" y2="70" stroke="#38BDF8" stroke-width="0.8" opacity="0.22"/>` +
  `<circle cx="70" cy="70" r="7.5" fill="#38BDF8" opacity="0.28"/>` +
  `<circle cx="70" cy="70" r="4.2" fill="#38BDF8" stroke="#F8FAFC" stroke-width="1.6"/>` +
  `</g></svg>`;

export function LocalConditionsCard({
  snapshot,
  loading,
  onRefresh,
}: LocalConditionsCardProps) {
  if (!snapshot) {
    return (
      <Pressable onPress={onRefresh} style={styles.emptyCard} disabled={loading}>
        <MiniSvgPreview svg={FALLBACK_FIELD_SVG} size={64} />
        <View style={styles.emptyRight}>
          <Text style={styles.kicker}>LOCAL DRIVING ALERT · GPS</Text>
          <Text style={styles.emptyTitle}>
            {loading ? 'Checking local road weather…' : 'Check local driving conditions'}
          </Text>
          <Text style={styles.emptySub}>
            Tap to load your immediate-area Forecast Field & Leave/Wait call.
          </Text>
        </View>
        {loading ? (
          <ActivityIndicator size="small" color="#38BDF8" />
        ) : (
          <View style={styles.enableBtn}>
            <Text style={styles.enableBtnText}>GPS</Text>
          </View>
        )}
      </Pressable>
    );
  }

  const urgent = Boolean(snapshot.urgentLeaveNow);
  const kickerText = snapshot.kickerText || 'LOCAL AREA · GPS';
  const kickerColor = snapshot.kickerColor || '#38BDF8';
  const pillBg = snapshot.actionColor || '#10B981';
  const detailColor = snapshot.detailColor || '#E2E8F0';
  const svg = snapshot.forecastFieldSvg || FALLBACK_FIELD_SVG;

  return (
    <View style={[styles.card, urgent && styles.cardUrgent]}>
      <MiniSvgPreview svg={svg} size={64} />

      <View style={styles.right}>
        <View style={styles.topRow}>
          <Text
            style={[styles.kicker, { color: kickerColor }]}
            numberOfLines={1}
          >
            {kickerText}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.metaText} numberOfLines={1}>
              {snapshot.locationLabel} · {snapshot.tempLabel}
            </Text>
            <Pressable
              onPress={onRefresh}
              disabled={loading}
              style={styles.refreshBtn}
              accessibilityLabel="Refresh local driving conditions"
            >
              {loading ? (
                <ActivityIndicator size="small" color="#38BDF8" />
              ) : (
                <Text style={styles.refreshText}>↻</Text>
              )}
            </Pressable>
          </View>
        </View>

        <View style={[styles.pill, { backgroundColor: pillBg }]}>
          <Text style={styles.pillText} numberOfLines={1}>
            {snapshot.actionCall}
          </Text>
        </View>

        <Text
          style={[styles.detail, { color: detailColor }]}
          numberOfLines={2}
        >
          {snapshot.detailLine}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#0B1324',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 16,
    padding: 10,
  },
  cardUrgent: {
    borderColor: 'rgba(56, 189, 248, 0.6)',
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#0B1324',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 16,
    padding: 10,
  },
  emptyRight: {
    flex: 1,
    gap: 2,
  },
  emptyTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
  },
  emptySub: {
    color: '#94A3B8',
    fontSize: 11,
  },
  enableBtn: {
    backgroundColor: '#162238',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  enableBtnText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
  },
  right: {
    flex: 1,
    gap: 5,
    minWidth: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  kicker: {
    color: '#38BDF8',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  metaText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
    maxWidth: 125,
  },
  refreshBtn: {
    backgroundColor: '#162238',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
    minWidth: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '800',
  },
  pill: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    color: '#04101A',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  detail: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
  },
});
