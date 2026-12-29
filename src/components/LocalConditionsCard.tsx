import React from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LocalDrivingSnapshot } from '../services/widgetData';

export interface LocalConditionsCardProps {
  snapshot: LocalDrivingSnapshot | null;
  loading: boolean;
  onRefresh: () => void;
}

function intensityStyle(v: number): { color: string; opacity: number } | null {
  if (v < 0.14) return null;
  if (v < 0.36) return { color: '#22C55E', opacity: 0.45 };
  if (v < 0.56) return { color: '#EAB308', opacity: 0.58 };
  if (v < 0.74) return { color: '#F97316', opacity: 0.7 };
  if (v < 0.88) return { color: '#EF4444', opacity: 0.8 };
  return { color: '#E879F9', opacity: 0.86 };
}

function NativeMiniForecastField({ values }: { values?: number[] }) {
  const size = 64;
  const pad = 8;
  const inner = size - pad * 2;
  const rows = 5;
  const cols = 5;
  const cells = values && values.length >= 25 ? values : [];

  return (
    <View style={styles.miniMapBox}>
      {cells.map((val, idx) => {
        const st = intensityStyle(val);
        if (!st) return null;
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const cx = pad + (c / (cols - 1)) * inner;
        const cy = pad + ((rows - 1 - r) / (rows - 1)) * inner;
        const radius = 11 + val * 8;
        return (
          <View
            key={`cell-${idx}`}
            style={{
              position: 'absolute',
              left: cx - radius,
              top: cy - radius,
              width: radius * 2,
              height: radius * 2,
              borderRadius: radius,
              backgroundColor: st.color,
              opacity: st.opacity * 0.6,
            }}
          />
        );
      })}
      {/* Radar rings */}
      <View style={[styles.ring, { width: 50, height: 50, borderRadius: 25, left: 7, top: 7 }]} />
      <View style={[styles.ring, { width: 32, height: 32, borderRadius: 16, left: 16, top: 16 }]} />
      <View style={[styles.ring, { width: 14, height: 14, borderRadius: 7, left: 25, top: 25 }]} />
      {/* Crosshairs */}
      <View style={styles.crossV} />
      <View style={styles.crossH} />
      {/* Center GPS dot */}
      <View style={styles.centerHalo} />
      <View style={styles.centerDot} />
    </View>
  );
}

export function LocalConditionsCard({
  snapshot,
  loading,
  onRefresh,
}: LocalConditionsCardProps) {
  if (!snapshot) {
    return (
      <Pressable onPress={onRefresh} style={styles.emptyCard} disabled={loading}>
        <NativeMiniForecastField />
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
  const useWebSvg = Platform.OS === 'web' && Boolean(snapshot.forecastFieldSvg);

  return (
    <View
      style={[
        styles.card,
        urgent && styles.cardUrgent,
      ]}
    >
      {useWebSvg ? (
        <Image
          source={{
            uri: `data:image/svg+xml;utf8,${encodeURIComponent(snapshot.forecastFieldSvg)}`,
          }}
          style={styles.webSvgImg}
        />
      ) : (
        <NativeMiniForecastField values={snapshot.fieldValues} />
      )}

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
  webSvgImg: {
    width: 64,
    height: 64,
    borderRadius: 12,
  },
  miniMapBox: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#091428',
    overflow: 'hidden',
    position: 'relative',
  },
  ring: {
    position: 'absolute',
    borderWidth: 0.8,
    borderColor: 'rgba(56, 189, 248, 0.32)',
  },
  crossV: {
    position: 'absolute',
    left: 31.5,
    top: 6,
    width: 1,
    height: 52,
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
  },
  crossH: {
    position: 'absolute',
    top: 31.5,
    left: 6,
    height: 1,
    width: 52,
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
  },
  centerHalo: {
    position: 'absolute',
    left: 26,
    top: 26,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.3)',
  },
  centerDot: {
    position: 'absolute',
    left: 29,
    top: 29,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#38BDF8',
    borderWidth: 1.2,
    borderColor: '#F8FAFC',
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
