"use client";

import { memo } from "react";
import { Circle, Layer, Shape } from "react-konva";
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

  if (!visible || viewportWidth <= 0 || viewportHeight <= 0) return null;

  let step = Math.max(1, gridSizeMm);
  while (step * scale < 12) step *= 2;
  const left = -pan.x / scale;
  const top = -pan.y / scale;
  const right = (viewportWidth - pan.x) / scale;
  const bottom = (viewportHeight - pan.y) / scale;
  const originStroke = 1.25 / scale;

  return (
    <Layer listening={false}>
      {/* Batch grid lines by stroke instead of updating a node for every line on pan. */}
      <Shape sceneFunc={(ctx) => {
        const lineKind = (index: number) => index === 0 ? 2 : index % 5 === 0 ? 1 : 0;
        ["#ECEEF2", "#DDE1E8", "#93C5FD"].forEach((color, kind) => {
          ctx.beginPath();
          ctx.setAttr("strokeStyle", color);
          ctx.setAttr("lineWidth", kind === 2 ? originStroke : 1 / scale);
          for (let i = Math.floor(left / step); i <= Math.ceil(right / step); i++) {
            if (lineKind(i) !== kind) continue;
            ctx.moveTo(i * step, top);
            ctx.lineTo(i * step, bottom);
          }
          for (let i = Math.floor(top / step); i <= Math.ceil(bottom / step); i++) {
            if (lineKind(i) !== kind) continue;
            ctx.moveTo(left, i * step);
            ctx.lineTo(right, i * step);
          }
          ctx.stroke();
        });
      }} />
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
