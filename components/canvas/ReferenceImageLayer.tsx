"use client";

import { useEffect, useState } from "react";
import { Image as KonvaImage, Layer } from "react-konva";
import type { PlanReferenceImage } from "@/types/project";

export function ReferenceImageLayer({ image }: { image?: PlanReferenceImage }) {
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!image?.dataUrl || !image.visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadedImage(null);
      return;
    }

    const source = new window.Image();
    source.onload = () => setLoadedImage(source);
    source.onerror = () => setLoadedImage(null);
    source.src = image.dataUrl;
    return () => {
      source.onload = null;
      source.onerror = null;
    };
  }, [image?.dataUrl, image?.visible]);

  if (!image?.visible || !loadedImage || loadedImage.naturalWidth === 0) return null;
  const heightMm = image.widthMm / image.aspectRatio;

  return (
    <Layer listening={false}>
      <KonvaImage
        image={loadedImage}
        x={image.x}
        y={image.y}
        width={image.widthMm}
        height={heightMm}
        opacity={image.opacity}
        listening={false}
      />
    </Layer>
  );
}
