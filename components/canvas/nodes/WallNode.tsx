"use client";

import { Group, Line, Text } from "react-konva";
import type { Point2D, WallMaterial, WallObject } from "@/types/objects";
import type { MeasurementUnit } from "@/types/project";
import { rotatePoint } from "@/lib/geometry/math";
import type {
  WallRenderGeometry,
  WallSubSegmentGeometry,
} from "@/lib/geometry/wallJoins";
import { getWallArcLength } from "@/lib/geometry/wallArc";
import { formatWallDimension as formatLength } from "@/lib/measurements/wallDimensions";
import { DEFAULT_WALL_COLOR } from "@/lib/wallTextures/assignment";

const MATERIAL_STYLES: Record<
  WallMaterial,
  { fill: string; stroke: string }
> = {
  concrete: { fill: DEFAULT_WALL_COLOR, stroke: "#334155" },
  brick: { fill: "#FECACA", stroke: "#7F1D1D" },
  drywall: { fill: "#F1F5F9", stroke: "#334155" },
  wood: { fill: "#FDE68A", stroke: "#78350F" },
  stone: { fill: "#D6D3D1", stroke: "#292524" },
  glass: { fill: "#BAE6FD", stroke: "#0369A1" },
};

interface WallNodeProps {
  obj: WallObject;
  scale: number;
  unit: MeasurementUnit;
  isSelected: boolean;
  renderGeometry?: WallRenderGeometry;
  showWallDimensions?: boolean;
}

function worldToLocalWall(pt: Point2D, obj: WallObject): Point2D {
  return rotatePoint(
    { x: pt.x - obj.x, y: pt.y - obj.y },
    -obj.rotation,
    { x: 0, y: 0 }
  );
}

export function WallNode({
  obj,
  scale,
  unit,
  isSelected,
  renderGeometry,
  showWallDimensions = true,
}: WallNodeProps) {
  const style = MATERIAL_STYLES[obj.material] ?? MATERIAL_STYLES.concrete;
  const strokeColor = isSelected ? "#2563EB" : style.stroke;
  const strokeW = (isSelected ? 1.9 : 1.35) / scale;
  const halfW = obj.width / 2;
  const halfD = obj.depth / 2;
  const fontSize = 11 / Math.max(scale, 0.01);
  const fillColor = isSelected
    ? "#BFDBFE"
    : obj.wallMaterial?.colorTint ?? obj.color ?? style.fill;

  const segments: WallSubSegmentGeometry[] =
    renderGeometry && renderGeometry.subSegments.length > 0
      ? renderGeometry.subSegments
      : [
          {
            subId: obj.id,
            parentWallId: obj.id,
            start: { x: -halfW, y: 0 },
            end: { x: halfW, y: 0 },
            polyPoints: [
              { x: -halfW, y: -halfD },
              { x: halfW, y: -halfD },
              { x: halfW, y: halfD },
              { x: -halfW, y: halfD },
            ],
            fillPolygon: [
              { x: -halfW, y: -halfD },
              { x: halfW, y: -halfD },
              { x: halfW, y: halfD },
              { x: -halfW, y: halfD },
            ],
            startConnected: false,
            endConnected: false,
            startJunction: false,
            endJunction: false,
            leftLengthMm: obj.width,
            rightLengthMm: obj.width,
          },
        ];

  const isLocalFallback =
    !renderGeometry || renderGeometry.subSegments.length === 0;

  return (
    <Group>
      {/* 1. Render seamless fills across all sub-segments (with 0.6px matching stroke to seal subpixel seams at T/X crossings) */}
      {segments.map((seg) => {
        const localFill = isLocalFallback
          ? seg.fillPolygon
          : seg.fillPolygon.map((pt) => worldToLocalWall(pt, obj));
        return (
          <Line
            key={`fill-${seg.subId}`}
            points={localFill.flatMap((p) => [p.x, p.y])}
            closed
            fill={fillColor}
            stroke={fillColor}
            strokeWidth={0.75 / scale}
            opacity={isSelected ? 0.92 : 1}
          />
        );
      })}

      {/* 2. Render crisp outer/inner borders (never across the end of a connected wall) */}
      {segments.map((seg) => {
        if (seg.outlineEdges) {
          return <Group key={`edge-${seg.subId}`} listening={false}>
            {seg.outlineEdges.map(([a, b], index) => {
              const start = worldToLocalWall(a, obj), end = worldToLocalWall(b, obj);
              return <Line key={index} points={[start.x, start.y, end.x, end.y]}
                stroke={strokeColor} strokeWidth={strokeW} lineCap="round" />;
            })}
          </Group>;
        }
        const localCorners = isLocalFallback
          ? seg.polyPoints
          : seg.polyPoints.map((pt) => worldToLocalWall(pt, obj));
        const [sL, eL, eR, sR] = localCorners;

        return (
          <Group key={`edge-${seg.subId}`} listening={false}>
            <Line
              points={[sL.x, sL.y, eL.x, eL.y]}
              stroke={strokeColor}
              strokeWidth={strokeW}
              lineCap="round"
            />
            <Line
              points={[sR.x, sR.y, eR.x, eR.y]}
              stroke={strokeColor}
              strokeWidth={strokeW}
              lineCap="round"
            />
            {(!seg.startConnected) && (
              <Line
                points={[sR.x, sR.y, sL.x, sL.y]}
                stroke={strokeColor}
                strokeWidth={strokeW}
                lineCap="round"
              />
            )}
            {(!seg.endConnected) && (
              <Line
                points={[eL.x, eL.y, eR.x, eR.y]}
                stroke={strokeColor}
                strokeWidth={strokeW}
                lineCap="round"
              />
            )}
          </Group>
        );
      })}

      {isSelected && !showWallDimensions && (
        <Group y={-halfD - fontSize * 1.4} listening={false}>
          <Text
            x={-halfW}
            width={obj.width}
            align="center"
            text={formatLength(getWallArcLength(obj), unit)}
            fontSize={fontSize}
            fontStyle="600"
            fill="#1D4ED8"
          />
        </Group>
      )}
    </Group>
  );
}
