import React from 'react';
import { Image } from 'react-native';

export interface MiniSvgPreviewProps {
  svg: string;
  size?: number;
}

export const MiniSvgPreview: React.FC<MiniSvgPreviewProps> = ({
  svg,
  size = 64,
}) => {
  return (
    <Image
      source={{
        uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
      }}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.18),
      }}
    />
  );
};
