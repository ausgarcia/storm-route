import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { buildRadarMapHtml, MapStatePayload } from './RadarMapHtml';

export interface RadarMapProps {
  state: MapStatePayload;
  onSelectWaypoint: (index: number) => void;
}

export const RadarMap: React.FC<RadarMapProps> = ({ state, onSelectWaypoint }) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const html = useMemo(() => buildRadarMapHtml(), []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      try {
        const msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (msg?.type === 'ready') {
          setReady(true);
        } else if (msg?.type === 'selectWaypoint' && typeof msg.index === 'number') {
          onSelectWaypoint(msg.index);
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSelectWaypoint]);

  useEffect(() => {
    if (!ready || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      JSON.stringify({ type: 'updateState', state }),
      '*'
    );
  }, [ready, state]);

  return (
    <View style={styles.container}>
      <iframe
        ref={iframeRef}
        srcDoc={html}
        title="StormRoute Weather Radar Map"
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          backgroundColor: '#0B1120',
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1120',
  },
});
