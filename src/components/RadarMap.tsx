import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import { buildRadarMapHtml, MapStatePayload } from './RadarMapHtml';

export interface RadarMapProps {
  state: MapStatePayload;
  onSelectWaypoint: (index: number) => void;
  onMapClick?: (lat: number, lon: number) => void;
}

const TypedWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<{ injectJavaScript: (script: string) => void }> }
>;

export const RadarMap: React.FC<RadarMapProps> = ({
  state,
  onSelectWaypoint,
  onMapClick,
}) => {
  const webViewRef = useRef<{ injectJavaScript: (script: string) => void } | null>(null);
  const [ready, setReady] = useState(false);
  const html = useMemo(() => buildRadarMapHtml(), []);

  useEffect(() => {
    if (!ready || !webViewRef.current) return;
    const serialized = JSON.stringify(state);
    webViewRef.current.injectJavaScript(
      `window.__updateStormRouteMap && window.__updateStormRouteMap(${serialized}); true;`
    );
  }, [ready, state]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'ready') {
        setReady(true);
      } else if (msg.type === 'selectWaypoint' && typeof msg.index === 'number') {
        onSelectWaypoint(msg.index);
      } else if (
        msg.type === 'mapClick' &&
        typeof msg.lat === 'number' &&
        typeof msg.lon === 'number'
      ) {
        onMapClick?.(msg.lat, msg.lon);
      }
    } catch {
      // ignore malformed messages
    }
  };

  return (
    <View style={styles.container}>
      <TypedWebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        style={styles.webview}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1120',
  },
  webview: {
    flex: 1,
    backgroundColor: '#0B1120',
  },
});
