import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RadarFrame } from '../types/weather';
import { formatRadarTimestamp, SEVERITY_META } from '../utils/format';

interface RadarControlsBarProps {
  radarVisible: boolean;
  onToggleRadar: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  frames: RadarFrame[];
  frameIndex: number;
  onStepFrame: (delta: number) => void;
  basemap: 'dark' | 'light';
  onToggleBasemap: () => void;
}

export const RadarControlsBar: React.FC<RadarControlsBarProps> = ({
  radarVisible,
  onToggleRadar,
  isPlaying,
  onTogglePlay,
  frames,
  frameIndex,
  onStepFrame,
  basemap,
  onToggleBasemap,
}) => {
  const activeFrame = frames[frameIndex];

  return (
    <View style={styles.container} pointerEvents="box-none">
      {/* Legend strip */}
      <View style={styles.legendRow}>
        {(['clear', 'advisory', 'warning', 'severe'] as const).map((sev) => (
          <View key={sev} style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: SEVERITY_META[sev].mapColor }]}
            />
            <Text style={styles.legendText}>{SEVERITY_META[sev].label}</Text>
          </View>
        ))}
      </View>

      {/* Radar controls */}
      <View style={styles.controlsBar}>
        <Pressable
          onPress={onToggleRadar}
          style={[styles.pillBtn, radarVisible && styles.pillBtnActive]}
        >
          <Text style={[styles.pillText, radarVisible && styles.pillTextActive]}>
            {radarVisible ? 'Radar ON' : 'Radar OFF'}
          </Text>
        </Pressable>

        {radarVisible && frames.length > 0 && (
          <View style={styles.playbackGroup}>
            <Pressable onPress={() => onStepFrame(-1)} style={styles.iconBtn}>
              <Text style={styles.iconBtnText}>‹</Text>
            </Pressable>
            <Pressable onPress={onTogglePlay} style={styles.playBtn}>
              <Text style={styles.playBtnText}>{isPlaying ? '❚❚' : '▶'}</Text>
            </Pressable>
            <Pressable onPress={() => onStepFrame(1)} style={styles.iconBtn}>
              <Text style={styles.iconBtnText}>›</Text>
            </Pressable>
            <View style={styles.timeBadge}>
              <Text
                style={[
                  styles.timeTag,
                  activeFrame?.isNowcast && styles.timeTagNowcast,
                ]}
              >
                {activeFrame?.isNowcast ? 'NOWCAST' : 'RADAR'}
              </Text>
              <Text style={styles.timeText}>
                {activeFrame ? formatRadarTimestamp(activeFrame.time) : '--:--'}
              </Text>
            </View>
          </View>
        )}

        <Pressable onPress={onToggleBasemap} style={styles.pillBtn}>
          <Text style={styles.pillText}>{basemap === 'dark' ? 'Light Map' : 'Dark Map'}</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    gap: 6,
  },
  legendRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(11, 17, 32, 0.86)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(51, 65, 85, 0.8)',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: '#CBD5E1',
    fontSize: 10,
    fontWeight: '700',
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  pillBtn: {
    backgroundColor: '#1E293B',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  pillBtnActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    borderColor: '#38BDF8',
  },
  pillText: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
  },
  pillTextActive: {
    color: '#38BDF8',
  },
  playbackGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 18,
  },
  playBtn: {
    width: 30,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  timeBadge: {
    marginLeft: 4,
    alignItems: 'flex-start',
  },
  timeTag: {
    color: '#38BDF8',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  timeTagNowcast: {
    color: '#FBBF24',
  },
  timeText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
});
