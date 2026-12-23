import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MapLayerMode, RadarFrame } from '../types/weather';
import { formatRadarTimestamp } from '../utils/format';

interface RadarControlsBarProps {
  layerMode: MapLayerMode;
  onChangeLayerMode: (mode: MapLayerMode) => void;
  hasForecastField: boolean;
  forecastTimeLabel: string | null;
  departureOffsetHours: number;
  onStepDepartureHours: (delta: number) => void;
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
  layerMode,
  onChangeLayerMode,
  hasForecastField,
  forecastTimeLabel,
  departureOffsetHours,
  onStepDepartureHours,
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
      {/* Top-left 3-way layer segmented pill + top-right map actions */}
      <View style={styles.topRow} pointerEvents="box-none">
        <View style={styles.layerToggle}>
          <Pressable
            onPress={() => onChangeLayerMode('radar')}
            style={[
              styles.layerOption,
              layerMode === 'radar' && styles.layerOptionActive,
            ]}
          >
            <Text
              style={[
                styles.layerOptionText,
                layerMode === 'radar' && styles.layerOptionTextActive,
              ]}
            >
              Radar
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onChangeLayerMode('gradient')}
            style={[
              styles.layerOption,
              layerMode === 'gradient' && styles.layerOptionGradientActive,
            ]}
          >
            <Text
              style={[
                styles.layerOptionText,
                layerMode === 'gradient' && styles.layerOptionGradientText,
              ]}
            >
              Forecast Field
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onChangeLayerMode('off')}
            style={[
              styles.layerOption,
              layerMode === 'off' && styles.layerOptionActive,
            ]}
          >
            <Text
              style={[
                styles.layerOptionText,
                layerMode === 'off' && styles.layerOptionTextActive,
              ]}
            >
              Off
            </Text>
          </Pressable>
        </View>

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

      {/* Floating vertical severity KEY (left side of map, never looks like a timeline) */}
      {layerMode === 'gradient' && hasForecastField && (
        <View style={styles.verticalKeyCard} pointerEvents="none">
          <Text style={styles.verticalKeyHeader}>KEY</Text>
          <View style={styles.verticalKeyBody}>
            <View style={styles.verticalKeyStrip}>
              <View style={[styles.verticalKeySeg, { backgroundColor: '#E879F9' }]} />
              <View style={[styles.verticalKeySeg, { backgroundColor: '#EF4444' }]} />
              <View style={[styles.verticalKeySeg, { backgroundColor: '#F97316' }]} />
              <View style={[styles.verticalKeySeg, { backgroundColor: '#EAB308' }]} />
              <View style={[styles.verticalKeySeg, { backgroundColor: '#22C55E' }]} />
            </View>
            <View style={styles.verticalKeyLabels}>
              <Text style={[styles.verticalKeyLabel, { color: '#F472B6' }]}>Severe</Text>
              <Text style={[styles.verticalKeyLabel, { color: '#FB923C' }]}>Hazard</Text>
              <Text style={[styles.verticalKeyLabel, { color: '#FACC15' }]}>Caution</Text>
              <Text style={[styles.verticalKeyLabel, { color: '#4ADE80' }]}>Clear</Text>
            </View>
          </View>
        </View>
      )}

      {/* Bottom HUD: Live Radar Scrubber OR Forecast Field Departure Scrubber */}
      {layerMode === 'radar' && frames.length > 0 && (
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

      {layerMode === 'gradient' && (
        <View style={styles.scrubberBar}>
          <Pressable
            onPress={() => onStepDepartureHours(-1)}
            disabled={departureOffsetHours <= 0}
            style={[
              styles.depStepBtn,
              departureOffsetHours <= 0 && styles.depStepBtnDisabled,
            ]}
          >
            <Text style={styles.depStepText}>-1h</Text>
          </Pressable>

          <View style={styles.gradientHudCenter}>
            <View style={styles.scaleRow}>
              <Text style={styles.scaleTitle}>
                {hasForecastField
                  ? departureOffsetHours === 0
                    ? `DEPART NOW`
                    : `DEPART +${departureOffsetHours}H`
                  : 'LOAD A ROUTE FOR FORECAST FIELD'}
              </Text>
              {forecastTimeLabel ? (
                <Text style={styles.scaleWindow}>{forecastTimeLabel}</Text>
              ) : null}
            </View>
          </View>

          <Pressable
            onPress={() => onStepDepartureHours(1)}
            disabled={!hasForecastField || departureOffsetHours >= 48}
            style={[
              styles.depStepBtn,
              (!hasForecastField || departureOffsetHours >= 48) &&
                styles.depStepBtnDisabled,
            ]}
          >
            <Text style={styles.depStepText}>+1h</Text>
          </Pressable>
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
  layerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6, 10, 19, 0.92)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    padding: 2,
    gap: 2,
  },
  layerOption: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  layerOptionActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.22)',
  },
  layerOptionGradientActive: {
    backgroundColor: 'rgba(249, 115, 22, 0.24)',
  },
  layerOptionText: {
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '800',
  },
  layerOptionTextActive: {
    color: '#38BDF8',
  },
  layerOptionGradientText: {
    color: '#FB923C',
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
  depStepBtn: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  depStepBtnDisabled: {
    opacity: 0.4,
  },
  depStepText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '900',
  },
  gradientHudCenter: {
    flex: 1,
    gap: 5,
  },
  scaleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  scaleTitle: {
    color: '#FB923C',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  verticalKeyCard: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(6, 10, 19, 0.88)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 4,
  },
  verticalKeyHeader: {
    color: '#94A3B8',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  verticalKeyBody: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 6,
  },
  verticalKeyStrip: {
    width: 6,
    height: 76,
    borderRadius: 999,
    overflow: 'hidden',
  },
  verticalKeySeg: {
    flex: 1,
  },
  verticalKeyLabels: {
    height: 76,
    justifyContent: 'space-between',
  },
  verticalKeyLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    lineHeight: 11,
  },
  scaleWindow: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
  },
});
