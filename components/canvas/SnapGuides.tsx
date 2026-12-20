"use client";

import { Circle, Layer, Line, Rect } from "react-konva";
import { useEditorStore } from "@/store/editorStore";
import { getEffectiveScale } from "@/lib/geometry/viewport";
import type { Point2D } from "@/types/objects";

export function SnapGuides({ plotCorners }: { plotCorners: Point2D[] }) {
  const guides = useEditorStore((s) => s.activeSnapGuides);
  const endpointSnap = useEditorStore((s) => s.activeEndpointSnap);
  const zoom = useEditorStore((s) => s.zoom);
  const scale = getEffectiveScale(zoom);

  if (guides.length === 0 && !endpointSnap && !plotCorners.length) return null;

  const strokeWidth = 1 / scale;
  const dash = [5 / scale, 4 / scale];
  const markerSize = 8 / scale;

  return (
    <Layer listening={false}>
      {plotCorners.length > 0 && <Line points={plotCorners.flatMap(({ x, y }) => [x, y])}
        closed stroke="#2563EB" strokeWidth={strokeWidth} dash={dash} />}
      {plotCorners.map((point, index) => (
        <Circle key={index} {...point} radius={3 / scale} fill="white" stroke="#2563EB" strokeWidth={strokeWidth} />
      ))}
      {guides.map((g, index) => (
        <Line
          key={`${g.orientation}-${g.positionMm}-${index}`}
          points={
            g.orientation === "vertical"
              ? [g.positionMm, g.startMm, g.positionMm, g.endMm]
              : [g.startMm, g.positionMm, g.endMm, g.positionMm]
          }
          stroke="#2563EB"
          strokeWidth={strokeWidth}
          dash={dash}
        />
      ))}
      {endpointSnap && (
        <Rect
          x={endpointSnap.x - markerSize / 2}
          y={endpointSnap.y - markerSize / 2}
          width={markerSize}
          height={markerSize}
          stroke="#059669"
          strokeWidth={1.5 / scale}
          fill="#D1FAE5"
        />
      )}
    </Layer>
  );
}
