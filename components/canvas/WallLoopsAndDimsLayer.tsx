"use client";

import { memo } from "react";
import { Circle, Group, Line, Path, Rect, Text, TextPath } from "react-konva";
import type { Point2D, RoomObject, WallObject } from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import { midpoint, radToDeg } from "@/lib/geometry/math";
import { getWallEndpoints } from "@/lib/geometry/wall";
import {
  isPointInsidePolygon,
  type DetectedWallLoop,
  type WallRenderGeometry,
} from "@/lib/geometry/wallJoins";
import { formatPlotArea } from "@/lib/measurements/referenceScale";
import {
  buildCurvedWallDimension,
  formatWallDimension,
  uprightDimensionAngle,
  type DimensionMark,
} from "@/lib/measurements/wallDimensions";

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
      !rooms.some((r) => !r.floorRegionParentId && isPointInsidePolygon({ x: r.x, y: r.y }, loop.innerPolygon))
  );

  if (unmatchedLoops.length === 0) return null;

  return (
    <>
      {unmatchedLoops.map((loop) => (
        <Line
          key={`floor-${loop.id}`}
          points={loop.innerPolygon.flatMap((p) => [p.x, p.y])}
          closed
          fill="#ECE8DF"
          opacity={0.65}
        />
      ))}
    </>
  );
});

interface DimSegment {
  key: string;
  wallId: string;
  p1: Point2D;
  p2: Point2D;
  inwardNormal: Point2D;
  lengthMm: number;
  offsetMm: number;
}

interface DimensionGuide {
  key: string;
  wallId: string;
  lengthMm: number;
  labelLengthMm: number;
  labelCenter: Point2D;
  labelAngle: number;
  marks: [DimensionMark, DimensionMark];
  path?: string;
  labelPath?: string;
}

interface LabelBounds {
  x: number; y: number; halfWidth: number; halfHeight: number;
}

function offsetPoint(point: Point2D, direction: Point2D, distance: number): Point2D {
  return { x: point.x + direction.x * distance, y: point.y + direction.y * distance };
}

function makeStraightGuide(seg: DimSegment, scale: number): DimensionGuide {
  const tangentAngle = Math.atan2(seg.p2.y - seg.p1.y, seg.p2.x - seg.p1.x);
  const tangent = { x: Math.cos(tangentAngle), y: Math.sin(tangentAngle) };
  const mark = (p: Point2D): DimensionMark => ({
    face: p,
    guide: offsetPoint(p, seg.inwardNormal, seg.offsetMm),
    outward: seg.inwardNormal,
    tangent,
  });
  return {
    key: seg.key, wallId: seg.wallId,
    lengthMm: seg.lengthMm, labelLengthMm: seg.lengthMm,
    labelCenter: offsetPoint(midpoint(seg.p1, seg.p2), seg.inwardNormal, seg.offsetMm - 6 / scale),
    labelAngle: uprightDimensionAngle(radToDeg(tangentAngle)),
    marks: [mark(seg.p1), mark(seg.p2)],
  };
}

function placeGuideLabels(guides: DimensionGuide[], selected: Set<string>, unit: ProjectSettings["unit"], scale: number) {
  const occupied: LabelBounds[] = [];
  return guides
    .sort((a, b) => Number(selected.has(b.wallId)) - Number(selected.has(a.wallId)) || b.labelLengthMm - a.labelLengthMm)
    .flatMap((guide) => {
      const text = formatWallDimension(guide.lengthMm, unit);
      const textWidthPx = text.length * 6.5 + 5;
      const widthMm = textWidthPx / scale;
      const fitsPath = guide.labelLengthMm * scale >= textWidthPx + 12;
      const isSelected = selected.has(guide.wallId);
      if (!fitsPath && !isSelected) return [];
      const radians = guide.labelAngle * Math.PI / 180;
      const halfWidth = (Math.abs(Math.cos(radians)) * widthMm + Math.abs(Math.sin(radians)) * 13 / scale) / 2;
      const halfHeight = (Math.abs(Math.sin(radians)) * widthMm + Math.abs(Math.cos(radians)) * 13 / scale) / 2;
      const bounds = { ...guide.labelCenter, halfWidth, halfHeight };
      const gap = 3 / scale;
      if (!isSelected && occupied.some((other) =>
        Math.abs(bounds.x - other.x) < bounds.halfWidth + other.halfWidth + gap &&
        Math.abs(bounds.y - other.y) < bounds.halfHeight + other.halfHeight + gap
      )) return [];
      occupied.push(bounds);
      return [{ guide, text, widthMm, followsPath: Boolean(guide.labelPath && fitsPath) }];
    });
}

function DimensionEnds({ marks, scale }: { marks: DimensionGuide["marks"]; scale: number }) {
  return <>{marks.map(({ face, guide, outward, tangent }, i) => {
    const start = offsetPoint(face, outward, 2 / scale);
    const end = offsetPoint(guide, outward, 3 / scale);
    const slash = { x: tangent.x + outward.x, y: tangent.y + outward.y };
    const tickA = offsetPoint(guide, slash, -2.7 / scale);
    const tickB = offsetPoint(guide, slash, 2.7 / scale);
    return <Group key={i}>
      <Line points={[start.x, start.y, end.x, end.y]} stroke="#475569" strokeWidth={0.75 / scale} />
      <Line points={[tickA.x, tickA.y, tickB.x, tickB.y]} stroke="#334155" strokeWidth={1 / scale} />
    </Group>;
  })}</>;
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
  const fontSize = 10.5 / scale;
  const labelFontSize = 12 / Math.max(scale, 0.01);
  const areaFontSize = 11 / Math.max(scale, 0.01);
  const strokeW = 0.85 / scale;
  const showWallGuides = settings.showWallDimensions && dimensionsLayerVisible;

  const showLabels = roomsLayerVisible && (settings.showRoomNames || settings.showRoomAreas);
  if (!showWallGuides && !showLabels) return null;
  const unmatchedLoops = showLabels
    ? loops.filter(
        (loop) =>
          !rooms.some((r) =>
            isPointInsidePolygon({ x: r.x, y: r.y }, loop.innerPolygon)
          )
      )
    : [];

  const curvedWalls = showWallGuides ? walls.filter((wall) => wall.arcSagittaMm) : [];
  const curvedWallIds = new Set(curvedWalls.map(({ id }) => id));
  const dimSegments: DimSegment[] = [];
  const annotatedSubKeys = new Set<string>();

  if (showWallGuides) {
    for (const loop of loops) {
      // Keep a compact screen-space gap without forcing guides across a narrow room.
      const loopOffsetMm = Math.max(8 / scale, Math.min(16 / scale, loop.minSpanMm * 0.24));

      for (const edge of loop.wallInteriorSides) {
        if (edge.lengthMm < 20 || curvedWallIds.has(edge.wallId)) continue;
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
          wallId: edge.wallId,
          p1: edge.p1,
          p2: edge.p2,
          inwardNormal: { x: nx, y: ny },
          lengthMm: edge.lengthMm,
          offsetMm: loopOffsetMm,
        });
        annotatedSubKeys.add(subKey);
      }
    }

    // Sub-segments or standalone walls not enclosed by any loop
    for (const wall of walls) {
      if (curvedWallIds.has(wall.id)) continue;
      const renderGeom = wallRenderMap.get(wall.id);
      if (renderGeom && renderGeom.subSegments.length > 0) {
        for (const seg of renderGeom.subSegments) {
          const leftAnnotated = annotatedSubKeys.has(`${seg.subId}:left`);
          const rightAnnotated = annotatedSubKeys.has(`${seg.subId}:right`);
          if (leftAnnotated || rightAnnotated) continue;
          if (seg.leftLengthMm < 20) continue;

          const p1 = seg.polyPoints[0];
          const p2 = seg.polyPoints[1];
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nx = dy / len;
          const ny = -dx / len;

          dimSegments.push({
            key: `seg-${seg.subId}`,
            wallId: wall.id,
            p1,
            p2,
            inwardNormal: { x: nx, y: ny },
            lengthMm: seg.leftLengthMm,
            offsetMm: 16 / scale,
          });
        }
      } else if (wall.width >= 20) {
        const { start, end } = getWallEndpoints(wall);
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = dy / len;
        const ny = -dx / len;
        dimSegments.push({
          key: `wall-${wall.id}`,
          wallId: wall.id,
          p1: start,
          p2: end,
          inwardNormal: { x: nx, y: ny },
          lengthMm: wall.width,
          offsetMm: wall.depth / 2 + 16 / scale,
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

  if (showWallGuides && selectedIds.length === 1 && !curvedWallIds.has(selectedIds[0])) {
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

  const guides = showWallGuides ? placeGuideLabels([
    ...dimSegments.map((seg) => makeStraightGuide(seg, scale)),
    ...curvedWalls.flatMap((wall) => {
      const arc = buildCurvedWallDimension(wall, scale);
      return arc ? [{ key: `arc-${wall.id}`, wallId: wall.id, ...arc }] : [];
    }),
  ], new Set(selectedIds), settings.unit, scale) : [];

  const labelStyle = {
    fontSize,
    fontFamily: "monospace",
    fontStyle: "600",
    fill: "#1E293B",
    stroke: settings.canvasBackground,
    strokeWidth: 2 / scale,
    fillAfterStrokeEnabled: true,
  };

  return (
    <>
      {guides.map(({ guide, text, widthMm, followsPath }) => {
        const [first, last] = guide.marks;
        return <Group key={guide.key}>
          {guide.path ? (
            <Path data={guide.path} stroke="#334155" strokeWidth={strokeW} />
          ) : (
            <Line points={[first.guide.x, first.guide.y, last.guide.x, last.guide.y]}
              stroke="#334155" strokeWidth={strokeW} />
          )}
          <DimensionEnds marks={guide.marks} scale={scale} />
          {followsPath ? (
            <TextPath data={guide.labelPath} text={text} align="center" textBaseline="middle" {...labelStyle} />
          ) : (
            <Group x={guide.labelCenter.x} y={guide.labelCenter.y} rotation={guide.labelAngle}>
              <Text x={-widthMm / 2} y={-fontSize / 2} width={widthMm} align="center"
                wrap="none" text={text} {...labelStyle} />
            </Group>
          )}
        </Group>;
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
            strokeWidth={0.85 / scale}
            dash={[4 / scale, 4 / scale]}
          />
          <Circle
            x={crossGuide.start.x}
            y={crossGuide.start.y}
            radius={2.2 / scale}
            fill="#0F766E"
          />
          <Circle
            x={crossGuide.end.x}
            y={crossGuide.end.y}
            radius={2.2 / scale}
            fill="#0F766E"
          />
          {(() => {
            const cMid = midpoint(crossGuide.start, crossGuide.end);
            const cText = formatWallDimension(crossGuide.distanceMm, settings.unit);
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
        const areaText = formatPlotArea(loop.areaMm2, settings.unit);
        const isCompactPocket = loop.areaMm2 < 1_000_000 || loop.minSpanMm < 900;
        const pillW = Math.max(
          areaText.length * areaFontSize * 0.68 + 20 / scale,
          areaFontSize * 4.5
        );
        const pillH = areaFontSize * 1.6;

        if (loop.minSpanMm * scale < (settings.showRoomAreas ? pillW * scale + 10 : 55)) return null;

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
    </>
  );
});
