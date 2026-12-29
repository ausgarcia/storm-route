import React from 'react';
import { View } from 'react-native';

export interface MiniSvgPreviewProps {
  svg: string;
  size?: number;
}

function toBase64SvgUri(svg: string): string {
  try {
    if (typeof btoa === 'function') {
      const encoded = btoa(unescape(encodeURIComponent(svg)));
      return `data:image/svg+xml;base64,${encoded}`;
    }
  } catch {
    // fallback below
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const MiniSvgPreview: React.FC<MiniSvgPreviewProps> = ({
  svg,
  size = 64,
}) => {
  const radius = Math.round(size * 0.18);
  const uri = toBase64SvgUri(svg);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        backgroundColor: '#0B1324',
        flexShrink: 0,
      }}
    >
      <img
        src={uri}
        alt="Local Forecast Field"
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          display: 'block',
          borderRadius: radius,
        }}
      />
    </View>
  );
};
