import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewProps } from 'react-native-webview';

export interface MiniSvgPreviewProps {
  svg: string;
  size?: number;
}

const TypedWebView = WebView as unknown as React.ComponentType<WebViewProps>;

export const MiniSvgPreview: React.FC<MiniSvgPreviewProps> = ({
  svg,
  size = 64,
}) => {
  const html = useMemo(
    () =>
      `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/><style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden;background:#0B1324}svg{width:100%;height:100%;display:block}</style></head><body>${svg}</body></html>`,
    [svg]
  );

  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrap,
        { width: size, height: size, borderRadius: Math.round(size * 0.18) },
      ]}
    >
      <TypedWebView
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        javaScriptEnabled={false}
        androidLayerType="hardware"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#0B1324',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
