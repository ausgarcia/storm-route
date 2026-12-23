import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LatLon, PlaceSuggestion } from '../types/weather';
import { searchPlaces } from '../services/geocoding';

interface PlaceSearchInputProps {
  label: string;
  badgeText: string;
  badgeColor: string;
  placeholder: string;
  value: PlaceSuggestion | null;
  onSelect: (place: PlaceSuggestion | null) => void;
  bias?: LatLon | null;
  onUseCurrentLocation?: () => void;
  locating?: boolean;
  onPickOnMap?: () => void;
  pickingOnMap?: boolean;
}

export const PlaceSearchInput: React.FC<PlaceSearchInputProps> = ({
  badgeText,
  badgeColor,
  placeholder,
  value,
  onSelect,
  bias,
  onUseCurrentLocation,
  locating,
  onPickOnMap,
  pickingOnMap,
}) => {
  const [query, setQuery] = useState(value?.displayName ?? '');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const skipNextFetchRef = useRef(false);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync external value changes (presets, GPS, Swap, Map Pin) without wiping user typing
  useEffect(() => {
    if (value) {
      if (value.displayName !== query) {
        skipNextFetchRef.current = true;
        setQuery(value.displayName);
      }
      setSuggestions([]);
      setHasSearched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.id, value?.displayName]);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    if (!focused || query.trim().length < 2) {
      setSuggestions([]);
      setLoading(false);
      setHasSearched(false);
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      const hits = await searchPlaces(query, bias, ctrl.signal);
      if (!ctrl.signal.aborted) {
        setSuggestions(hits);
        setLoading(false);
        setHasSearched(true);
      }
    }, 260);

    return () => clearTimeout(timer);
  }, [query, focused, bias]);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const handleSelect = (item: PlaceSuggestion) => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    skipNextFetchRef.current = true;
    setQuery(item.displayName);
    setSuggestions([]);
    setHasSearched(false);
    setFocused(false);
    onSelect(item);
  };

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.inputRow,
          focused && styles.inputRowFocused,
          pickingOnMap && styles.inputRowPinning,
        ]}
      >
        <View style={[styles.badge, { backgroundColor: badgeColor }]}>
          <Text style={styles.badgeText}>{badgeText}</Text>
        </View>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={(txt) => {
            setQuery(txt);
            if (value && txt !== value.displayName) {
              onSelect(null);
            }
          }}
          onFocus={() => {
            if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
            setFocused(true);
          }}
          onBlur={() => {
            blurTimerRef.current = setTimeout(() => setFocused(false), 320);
          }}
          placeholder={placeholder}
          placeholderTextColor="#64748B"
          autoCorrect={false}
          returnKeyType="search"
        />
        {loading && <ActivityIndicator size="small" color="#38BDF8" style={styles.iconPad} />}
        {query.length > 0 && !loading && (
          <Pressable
            onPress={() => {
              setQuery('');
              setSuggestions([]);
              setHasSearched(false);
              onSelect(null);
            }}
            style={styles.actionBtn}
            accessibilityLabel="Clear"
          >
            <Text style={styles.clearText}>✕</Text>
          </Pressable>
        )}
        {onPickOnMap && (
          <Pressable
            onPress={() => {
              setFocused(false);
              setSuggestions([]);
              onPickOnMap();
            }}
            style={[styles.pinBtn, pickingOnMap && styles.pinBtnActive]}
            accessibilityLabel="Drop pin on map"
          >
            <Text style={[styles.pinText, pickingOnMap && styles.pinTextActive]}>
              Pin
            </Text>
          </Pressable>
        )}
        {onUseCurrentLocation && (
          <Pressable
            onPress={onUseCurrentLocation}
            style={styles.gpsBtn}
            disabled={locating}
            accessibilityLabel="Use current location"
          >
            {locating ? (
              <ActivityIndicator size="small" color="#38BDF8" />
            ) : (
              <Text style={styles.gpsText}>GPS</Text>
            )}
          </Pressable>
        )}
      </View>

      {focused && suggestions.length > 0 && (
        <View style={styles.dropdown}>
          {suggestions.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => handleSelect(item)}
              style={({ pressed }) => [
                styles.suggestionItem,
                pressed && styles.suggestionPressed,
              ]}
            >
              <Text style={styles.suggestionName} numberOfLines={1}>
                {item.name}
              </Text>
              {item.subtitle ? (
                <Text style={styles.suggestionSub} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      )}

      {focused && !loading && hasSearched && suggestions.length === 0 && query.trim().length >= 2 && (
        <View style={styles.dropdown}>
          <View style={styles.emptyRow}>
            <Text style={styles.emptyText}>No matches found — try a city name or tap Pin</Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    zIndex: 20,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    height: 44,
  },
  inputRowFocused: {
    borderColor: '#38BDF8',
  },
  inputRowPinning: {
    borderColor: '#F59E0B',
  },
  badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  input: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 14,
    paddingVertical: 6,
  },
  iconPad: {
    marginHorizontal: 6,
  },
  actionBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  clearText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '700',
  },
  pinBtn: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 4,
  },
  pinBtnActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#FBBF24',
  },
  pinText: {
    color: '#FBBF24',
    fontSize: 11,
    fontWeight: '800',
  },
  pinTextActive: {
    color: '#0F172A',
  },
  gpsBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 4,
  },
  gpsText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
  },
  dropdown: {
    marginTop: 4,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  suggestionItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1E293B',
  },
  suggestionPressed: {
    backgroundColor: '#1E293B',
  },
  suggestionName: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '600',
  },
  suggestionSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 1,
  },
  emptyRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 12,
  },
});
