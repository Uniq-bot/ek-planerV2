"use client";

import { memo, useMemo } from "react";
import { Circle, Layer, Line } from "react-konva";
import { getEffectiveScale } from "@/lib/geometry/viewport";
import type { Point2D } from "@/types/objects";

interface GridProps {
  visible: boolean;
  gridSizeMm: number;
  zoom: number;
  pan: Point2D;
  viewportWidth: number;
  viewportHeight: number;
}

export const Grid = memo(function Grid({
  visible,
  gridSizeMm,
  zoom,
  pan,
  viewportWidth,
  viewportHeight,
}: GridProps) {
  const scale = getEffectiveScale(zoom);

  const lines = useMemo(() => {
    if (!visible || viewportWidth <= 0 || viewportHeight <= 0) return [];

    // Adapt minor step when zoomed out so lines remain clean and legible
    let minorStep = Math.max(10, gridSizeMm);
    while (minorStep * scale < 12) {
      minorStep *= 2;
    }
    const majorEvery = 5;

    const minWorldX = -pan.x / scale;
    const maxWorldX = (viewportWidth - pan.x) / scale;
    const minWorldY = -pan.y / scale;
    const maxWorldY = (viewportHeight - pan.y) / scale;

    const startXi = Math.floor(minWorldX / minorStep) - 1;
    const endXi = Math.ceil(maxWorldX / minorStep) + 1;
    const startYi = Math.floor(minWorldY / minorStep) - 1;
    const endYi = Math.ceil(maxWorldY / minorStep) + 1;

    const result: Array<{
      key: string;
      points: number[];
      isMajor: boolean;
      isOrigin: boolean;
    }> = [];

    for (let i = startXi; i <= endXi; i++) {
      const x = i * minorStep;
      const isOrigin = i === 0;
      const isMajor = i % majorEvery === 0;
      result.push({
        key: `vx-${i}`,
        points: [x, minWorldY, x, maxWorldY],
        isMajor,
        isOrigin,
      });
    }

    for (let j = startYi; j <= endYi; j++) {
      const y = j * minorStep;
      const isOrigin = j === 0;
      const isMajor = j % majorEvery === 0;
      result.push({
        key: `hy-${j}`,
        points: [minWorldX, y, maxWorldX, y],
        isMajor,
        isOrigin,
      });
    }

    return result;
  }, [visible, gridSizeMm, scale, pan.x, pan.y, viewportWidth, viewportHeight]);

  if (!visible) return null;

  const thinStroke = 1 / scale;
  const originStroke = 1.25 / scale;

  return (
    <Layer listening={false}>
      {lines.map((line) => (
        <Line
          key={line.key}
          points={line.points}
          stroke={
            line.isOrigin
              ? "#93C5FD"
              : line.isMajor
              ? "#DDE1E8"
              : "#ECEEF2"
          }
          strokeWidth={line.isOrigin ? originStroke : thinStroke}
        />
      ))}
      {/* Subtle origin (0,0) marker */}
      <Circle
        x={0}
        y={0}
        radius={5 / scale}
        stroke="#2563EB"
        strokeWidth={1.25 / scale}
        fill="#EFF6FF"
      />
    </Layer>
  );
});
