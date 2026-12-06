"use client";

import { memo } from "react";
import { Circle, Group, Layer, Line, Rect, Text } from "react-konva";
import type { Point2D, RoomObject, WallObject } from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import { midpoint, radToDeg } from "@/lib/geometry/math";
import { getWallEndpoints } from "@/lib/geometry/wall";
import {
  isPointInsidePolygon,
  type DetectedWallLoop,
  type WallRenderGeometry,
} from "@/lib/geometry/wallJoins";
import { formatArea, formatLength } from "@/lib/measurements/units";

function normalizeUprightAngle(deg: number): number {
  let a = ((deg % 360) + 360) % 360;
  if (a > 90 && a <= 270) {
    a -= 180;
  }
  return a;
}

function raySegmentIntersection(
  origin: Point2D,
  dir: Point2D,
  a: Point2D,
  b: Point2D
): { point: Point2D; t: number } | null {
  const sx = b.x - a.x;
  const sy = b.y - a.y;
  const det = dir.x * sy - dir.y * sx;
  if (Math.abs(det) < 1e-6) return null;

  const rx = a.x - origin.x;
  const ry = a.y - origin.y;
  const t = (rx * sy - ry * sx) / det;
  const u = (rx * dir.y - ry * dir.x) / det;

  if (t > 50 && u >= -0.001 && u <= 1.001) {
    return {
      point: { x: origin.x + t * dir.x, y: origin.y + t * dir.y },
      t,
    };
  }
  return null;
}

export const AutoLoopsFloorLayer = memo(function AutoLoopsFloorLayer({
  loops,
  rooms,
  roomsLayerVisible,
}: {
  loops: DetectedWallLoop[];
  rooms: RoomObject[];
  roomsLayerVisible: boolean;
}) {
  if (!roomsLayerVisible || loops.length === 0) return null;

  const unmatchedLoops = loops.filter(
    (loop) =>
      !rooms.some((r) => isPointInsidePolygon({ x: r.x, y: r.y }, loop.innerPolygon))
  );

  if (unmatchedLoops.length === 0) return null;

  return (
    <Layer listening={false}>
      {unmatchedLoops.map((loop) => (
        <Line
          key={`floor-${loop.id}`}
          points={loop.innerPolygon.flatMap((p) => [p.x, p.y])}
          closed
          fill="#FFFFFF"
          opacity={0.48}
        />
      ))}
    </Layer>
  );
});

interface DimSegment {
  key: string;
  p1: Point2D;
  p2: Point2D;
  inwardNormal: Point2D;
  lengthMm: number;
  offsetMm: number;
}

export const WallLoopsAndDimsLayer = memo(function WallLoopsAndDimsLayer({
  walls,
  rooms,
  wallRenderMap,
  loops,
  selectedIds,
  settings,
  scale,
  roomsLayerVisible,
  dimensionsLayerVisible,
}: {
  walls: WallObject[];
  rooms: RoomObject[];
  wallRenderMap: Map<string, WallRenderGeometry>;
  loops: DetectedWallLoop[];
  selectedIds: string[];
  settings: ProjectSettings;
  scale: number;
  roomsLayerVisible: boolean;
  dimensionsLayerVisible: boolean;
}) {
  // Keep annotation text at a stable screen size. A large world-space minimum
  // made labels several times larger than intended at the sample plan's zoom.
  const fontSize = 11 / Math.max(scale, 0.01);
  const labelFontSize = 12 / Math.max(scale, 0.01);
  const areaFontSize = 11 / Math.max(scale, 0.01);
  const strokeW = 1 / scale;
  const tickLen = 5.5 / scale;

  const unmatchedLoops = roomsLayerVisible
    ? loops.filter(
        (loop) =>
          !rooms.some((r) =>
            isPointInsidePolygon({ x: r.x, y: r.y }, loop.innerPolygon)
          )
      )
    : [];

  const dimSegments: DimSegment[] = [];
  const annotatedSubKeys = new Set<string>();
  const annotatedParentWalls = new Set<string>();

  if (settings.showWallDimensions && dimensionsLayerVisible) {
    for (const loop of loops) {
      // Adaptive offset so tiny pockets (e.g. 76cm x 39cm) stay readable inside the cavity
      const loopOffsetMm = Math.min(
        Math.max(185, 16 / scale),
        Math.max(70, loop.minSpanMm * 0.24)
      );

      for (const edge of loop.wallInteriorSides) {
        // Short junction fragments cannot carry a readable dimension label.
        if (edge.lengthMm < 550) continue;
        const subKey = `${edge.subId}:${edge.side}`;
        if (annotatedSubKeys.has(subKey)) continue;

        const dx = edge.p2.x - edge.p1.x;
        const dy = edge.p2.y - edge.p1.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        let nx = -dy / len;
        let ny = dx / len;
        const mid = midpoint(edge.p1, edge.p2);
        if (
          nx * (loop.centroid.x - mid.x) + ny * (loop.centroid.y - mid.y) <
          0
        ) {
          nx = -nx;
          ny = -ny;
        }
        dimSegments.push({
          key: `loop-${loop.id}-${subKey}`,
          p1: edge.p1,
          p2: edge.p2,
          inwardNormal: { x: nx, y: ny },
          lengthMm: edge.lengthMm,
          offsetMm: loopOffsetMm,
        });
        annotatedSubKeys.add(subKey);
        annotatedParentWalls.add(edge.wallId);
      }
    }

    // Sub-segments or standalone walls not enclosed by any loop
    for (const wall of walls) {
      const renderGeom = wallRenderMap.get(wall.id);
      if (renderGeom && renderGeom.subSegments.length > 0) {
        for (const seg of renderGeom.subSegments) {
          const leftAnnotated = annotatedSubKeys.has(`${seg.subId}:left`);
          const rightAnnotated = annotatedSubKeys.has(`${seg.subId}:right`);
          if (leftAnnotated || rightAnnotated) continue;
          if (seg.leftLengthMm < 550) continue;

          const p1 = seg.polyPoints[0];
          const p2 = seg.polyPoints[1];
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nx = dy / len;
          const ny = -dx / len;

          dimSegments.push({
            key: `seg-${seg.subId}`,
            p1,
            p2,
            inwardNormal: { x: nx, y: ny },
            lengthMm: seg.leftLengthMm,
            offsetMm: Math.max(165, 16 / scale),
          });
        }
      } else if (!annotatedParentWalls.has(wall.id) && wall.width >= 550) {
        const { start, end } = getWallEndpoints(wall);
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = dy / len;
        const ny = -dx / len;
        dimSegments.push({
          key: `wall-${wall.id}`,
          p1: start,
          p2: end,
          inwardNormal: { x: nx, y: ny },
          lengthMm: wall.width,
          offsetMm: wall.depth / 2 + Math.max(175, 16 / scale),
        });
      }
    }
  }

  // Orthogonal cross-room distance guide when exactly 1 wall in a loop is selected
  let crossGuide: {
    start: Point2D;
    end: Point2D;
    distanceMm: number;
  } | null = null;

  if (selectedIds.length === 1) {
    const selId = selectedIds[0];
    for (const loop of loops) {
      const side = loop.wallInteriorSides.find((s) => s.wallId === selId);
      if (!side) continue;
      const dx = side.p2.x - side.p1.x;
      const dy = side.p2.y - side.p1.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      let nx = -dy / len;
      let ny = dx / len;
      const mid = midpoint(side.p1, side.p2);
      if (
        nx * (loop.centroid.x - mid.x) + ny * (loop.centroid.y - mid.y) <
        0
      ) {
        nx = -nx;
        ny = -ny;
      }

      let bestHit: { point: Point2D; t: number } | null = null;
      for (const other of loop.wallInteriorSides) {
        if (other.subId === side.subId) continue;
        const hit = raySegmentIntersection(
          mid,
          { x: nx, y: ny },
          other.p1,
          other.p2
        );
        if (hit && (!bestHit || hit.t < bestHit.t)) {
          bestHit = hit;
        }
      }
      if (bestHit) {
        crossGuide = {
          start: mid,
          end: bestHit.point,
          distanceMm: bestHit.t,
        };
        break;
      }
    }
  }

  return (
    <Layer listening={false}>
      {/* Wall Architectural Dimension Lines */}
      {dimSegments.map((seg) => {
        const d1 = {
          x: seg.p1.x + seg.inwardNormal.x * seg.offsetMm,
          y: seg.p1.y + seg.inwardNormal.y * seg.offsetMm,
        };
        const d2 = {
          x: seg.p2.x + seg.inwardNormal.x * seg.offsetMm,
          y: seg.p2.y + seg.inwardNormal.y * seg.offsetMm,
        };
        const extExtra = 36;
        const e1Start = {
          x: seg.p1.x + seg.inwardNormal.x * 12,
          y: seg.p1.y + seg.inwardNormal.y * 12,
        };
        const e1End = {
          x: d1.x + seg.inwardNormal.x * extExtra,
          y: d1.y + seg.inwardNormal.y * extExtra,
        };
        const e2Start = {
          x: seg.p2.x + seg.inwardNormal.x * 12,
          y: seg.p2.y + seg.inwardNormal.y * 12,
        };
        const e2End = {
          x: d2.x + seg.inwardNormal.x * extExtra,
          y: d2.y + seg.inwardNormal.y * extExtra,
        };

        const mid = midpoint(d1, d2);
        const angleDeg = normalizeUprightAngle(
          radToDeg(Math.atan2(d2.y - d1.y, d2.x - d1.x))
        );
        const label = formatLength(seg.lengthMm, settings.unit);
        const textWidth = Math.max(label.length * fontSize * 0.72, fontSize * 3.5);

        // Keep the dimension readable at overview zoom instead of piling labels
        // onto short spans. Geometry and exact values remain in the inspector.
        if (seg.lengthMm < textWidth + 16 / scale) return null;

        return (
          <Group key={seg.key}>
            <Line
              points={[e1Start.x, e1Start.y, e1End.x, e1End.y]}
              stroke="#64748B"
              strokeWidth={0.85 / scale}
              opacity={0.75}
            />
            <Line
              points={[e2Start.x, e2Start.y, e2End.x, e2End.y]}
              stroke="#64748B"
              strokeWidth={0.85 / scale}
              opacity={0.75}
            />
            <Line
              points={[d1.x, d1.y, d2.x, d2.y]}
              stroke="#334155"
              strokeWidth={strokeW}
            />
            <Line
              points={[d1.x - tickLen, d1.y + tickLen, d1.x + tickLen, d1.y - tickLen]}
              stroke="#1E293B"
              strokeWidth={1.3 / scale}
            />
            <Line
              points={[d2.x - tickLen, d2.y + tickLen, d2.x + tickLen, d2.y - tickLen]}
              stroke="#1E293B"
              strokeWidth={1.3 / scale}
            />
            <Group x={mid.x} y={mid.y} rotation={angleDeg}>
              <Text
                x={-textWidth / 2}
                y={-fontSize * 0.55}
                width={textWidth}
                align="center"
                text={label}
                fontSize={fontSize}
                fontStyle="600"
                fill="#1E293B"
                stroke={settings.canvasBackground}
                strokeWidth={3.2 / scale}
                fillAfterStrokeEnabled={true}
              />
            </Group>
          </Group>
        );
      })}

      {/* Cross-room dashed perpendicular distance guide for selected loop wall */}
      {crossGuide && (
        <Group>
          <Line
            points={[
              crossGuide.start.x,
              crossGuide.start.y,
              crossGuide.end.x,
              crossGuide.end.y,
            ]}
            stroke="#0F766E"
            strokeWidth={1.3 / scale}
            dash={[6 / scale, 5 / scale]}
          />
          <Circle
            x={crossGuide.start.x}
            y={crossGuide.start.y}
            radius={3.5 / scale}
            fill="#0F766E"
          />
          <Circle
            x={crossGuide.end.x}
            y={crossGuide.end.y}
            radius={3.5 / scale}
            fill="#0F766E"
          />
          {(() => {
            const cMid = midpoint(crossGuide.start, crossGuide.end);
            const cText = formatLength(crossGuide.distanceMm, settings.unit);
            const pillW = Math.max(cText.length * fontSize * 0.65 + 16 / scale, fontSize * 3.4);
            const pillH = fontSize * 1.45;
            return (
              <Group x={cMid.x} y={cMid.y - pillH * 1.25}>
                <Rect
                  x={-pillW / 2}
                  y={0}
                  width={pillW}
                  height={pillH}
                  fill="#FFFFFF"
                  stroke="#CCFBF1"
                  strokeWidth={1 / scale}
                  cornerRadius={3 / scale}
                />
                <Text
                  x={-pillW / 2}
                  y={fontSize * 0.25}
                  width={pillW}
                  align="center"
                  text={cText}
                  fontSize={fontSize}
                  fontStyle="600"
                  fill="#0F766E"
                />
              </Group>
            );
          })()}
        </Group>
      )}

      {/* Auto-detected Closed Loop Room Labels & Area Badges */}
      {(settings.showRoomNames || settings.showRoomAreas) && unmatchedLoops.map((loop) => {
        const areaText = formatArea(loop.areaMm2);
        const isCompactPocket = loop.areaMm2 < 1_000_000 || loop.minSpanMm < 900;
        const pillW = Math.max(
          areaText.length * areaFontSize * 0.68 + 20 / scale,
          areaFontSize * 4.5
        );
        const pillH = areaFontSize * 1.6;

        if (loop.minSpanMm * scale < 55) return null;

        if (isCompactPocket) {
          if (!settings.showRoomAreas) return null;
          return (
            <Group
              key={`label-${loop.id}`}
              x={loop.centroid.x}
              y={loop.centroid.y}
            >
              <Text
                x={-pillW / 2}
                y={-areaFontSize * 0.55}
                width={pillW}
                align="center"
                text={areaText}
                fontSize={areaFontSize}
                fontStyle="700"
                fill="#0F172A"
                stroke="#FFFFFF"
                strokeWidth={3.5 / scale}
                fillAfterStrokeEnabled={true}
              />
            </Group>
          );
        }

        return (
          <Group
            key={`label-${loop.id}`}
            x={loop.centroid.x}
            y={loop.centroid.y}
          >
            {settings.showRoomNames && <Text
              x={-pillW}
              y={-labelFontSize * (settings.showRoomAreas ? 1.45 : 0.55)}
              width={pillW * 2}
              align="center"
              text="Room"
              fontSize={labelFontSize}
              fontStyle="600"
              fill="#475569"
            />}
            {settings.showRoomAreas && (
              <>
                <Rect
                  x={-pillW / 2}
                  y={0}
                  width={pillW}
                  height={pillH}
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth={1 / scale}
                  cornerRadius={3 / scale}
                />
                <Text
                  x={-pillW / 2}
                  y={areaFontSize * 0.35}
                  width={pillW}
                  align="center"
                  text={areaText}
                  fontSize={areaFontSize}
                  fontStyle="700"
                  fill="#1E293B"
                />
              </>
            )}
          </Group>
        );
      })}
    </Layer>
  );
});
