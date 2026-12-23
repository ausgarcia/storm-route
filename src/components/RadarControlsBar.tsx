import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RadarFrame } from '../types/weather';
import { formatRadarTimestamp } from '../utils/format';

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
  expanded: boolean;
  onToggleExpanded: () => void;
  showExpandButton: boolean;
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
  expanded,
  onToggleExpanded,
  showExpandButton,
}) => {
  const activeFrame = frames[frameIndex];
  const progressPct =
    frames.length > 1 ? Math.round((frameIndex / (frames.length - 1)) * 100) : 100;

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      {/* Top-left live status pill + top-right map actions */}
      <View style={styles.topRow} pointerEvents="box-none">
        <Pressable onPress={onToggleRadar} style={styles.livePill}>
          <View
            style={[
              styles.liveDot,
              { backgroundColor: radarVisible ? '#38BDF8' : '#64748B' },
            ]}
          />
          <Text style={styles.livePillText}>
            {radarVisible
              ? activeFrame?.isNowcast
                ? 'NOWCAST RADAR'
                : 'LIVE RADAR'
              : 'RADAR OFF'}
          </Text>
        </Pressable>

        <View style={styles.topRightGroup}>
          <Pressable onPress={onToggleBasemap} style={styles.topActionBtn}>
            <Text style={styles.topActionText}>
              {basemap === 'dark' ? 'Light' : 'Dark'}
            </Text>
          </Pressable>
          {showExpandButton && (
            <Pressable onPress={onToggleExpanded} style={styles.topActionBtn}>
              <Text style={styles.topActionText}>
                {expanded ? 'Collapse ✕' : 'Expand ⤢'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Bottom tactical HUD radar scrubber */}
      {radarVisible && frames.length > 0 && (
        <View style={styles.scrubberBar}>
          <Pressable onPress={onTogglePlay} style={styles.playBtn}>
            <Text style={styles.playBtnText}>{isPlaying ? '❚❚' : '▶'}</Text>
          </Pressable>

          <Pressable onPress={() => onStepFrame(-1)} style={styles.stepBtn}>
            <Text style={styles.stepText}>‹</Text>
          </Pressable>

          <View style={styles.trackWrap}>
            <View style={styles.trackBg}>
              <View style={[styles.trackFill, { width: `${progressPct}%` }]} />
            </View>
          </View>

          <Pressable onPress={() => onStepFrame(1)} style={styles.stepBtn}>
            <Text style={styles.stepText}>›</Text>
          </Pressable>

          <View style={styles.timeBox}>
            <Text
              style={[
                styles.timeTag,
                activeFrame?.isNowcast && styles.timeTagNowcast,
              ]}
            >
              {activeFrame?.isNowcast ? 'NOWCAST' : 'RADAR'}
            </Text>
            <Text style={styles.timeVal}>
              {activeFrame ? formatRadarTimestamp(activeFrame.time) : '--:--'}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
    padding: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(6, 10, 19, 0.88)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  livePillText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topActionBtn: {
    backgroundColor: 'rgba(6, 10, 19, 0.9)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  topActionText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
  },
  scrubberBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(6, 10, 19, 0.92)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  playBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  stepBtn: {
    width: 22,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    color: '#CBD5E1',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 17,
  },
  trackWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  trackBg: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#38BDF8',
  },
  timeBox: {
    minWidth: 56,
    alignItems: 'flex-end',
  },
  timeTag: {
    color: '#38BDF8',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  timeTagNowcast: {
    color: '#FBBF24',
  },
  timeVal: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
  },
});
