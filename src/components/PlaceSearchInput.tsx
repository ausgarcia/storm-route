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
}) => {
  const [query, setQuery] = useState(value?.displayName ?? '');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const nextText = value?.displayName ?? '';
    if (nextText !== query) {
      skipNextFetchRef.current = true;
      setQuery(nextText);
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
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query, focused, bias]);

  const handleSelect = (item: PlaceSuggestion) => {
    skipNextFetchRef.current = true;
    setQuery(item.displayName);
    setSuggestions([]);
    setFocused(false);
    onSelect(item);
  };

  return (
    <View style={styles.wrapper}>
      <View style={[styles.inputRow, focused && styles.inputRowFocused]}>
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
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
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
              onSelect(null);
            }}
            style={styles.actionBtn}
            accessibilityLabel="Clear"
          >
            <Text style={styles.clearText}>✕</Text>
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
    paddingVertical: 9,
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
});
