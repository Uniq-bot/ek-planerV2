"use client";

import { Arrow, Circle, Group, Line, Rect, Text } from "react-konva";
import type { FurnitureObject, Point2D } from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import type { ToolId } from "@/types/tools";
import type { StairPlacementPreview } from "@/lib/floors/stairPlacement";
import {
  distanceBetween,
  midpoint,
  polygonAreaMm2,
  polylineLengthMm,
} from "@/lib/geometry/math";
import { getOpeningStampWidth } from "@/lib/geometry/objectFactory";
import { getEffectiveScale } from "@/lib/geometry/viewport";
import { fitFloorToWalls, floorBoxPoints } from "@/lib/geometry/floorFit";
import { closesLoop } from "@/lib/snapping/outlineSnap";
import type { DetectedWallLoop } from "@/lib/geometry/wallJoins";
import { unitToMm } from "@/lib/measurements/units";
import { formatWallDimension as formatLength } from "@/lib/measurements/wallDimensions";
import { draftEnd } from "@/lib/measurements/liveDimensions";
import { formatPlotArea } from "@/lib/measurements/referenceScale";
import { useEditorStore } from "@/store/editorStore";
import { FurnitureNode } from "./nodes/FurnitureNode";

export interface DrawingDraftState {
  tool: ToolId;
  points: Point2D[];
  currentPoint: Point2D | null;
  openingWidthMm?: number;
  hostPreview?: {
    x: number;
    y: number;
    rotation: number;
    depth: number;
  } | null;
  typedDimension: string;
}

interface DrawingPreviewLayerProps {
  draft: DrawingDraftState | null;
  floorBoundaries: DetectedWallLoop[];
  zoom: number;
  settings: ProjectSettings;
  furniturePreview: FurnitureObject | null;
  stairPreview: StairPlacementPreview | null;
}

export function DrawingPreviewLayer({
  draft,
  floorBoundaries,
  zoom,
  settings,
  furniturePreview,
  stairPreview,
}: DrawingPreviewLayerProps) {
  const rotationOffset = useEditorStore((s) => s.openingPlacementRotationOffset);
  if (!draft || !draft.currentPoint) return null;

  const scale = getEffectiveScale(zoom);
  const sw = 1.5 / scale;
  const fontSize = 11 / Math.max(scale, 0.01);
  const cur = draft.currentPoint;

  if (draft.tool === "stairs" && stairPreview) {
    const toPoints = (points: Point2D[]) => points.flatMap((point) => [point.x, point.y]);
    return (
      <>
        {stairPreview.openingEnabled && stairPreview.openingFootprint.length >= 3 && (
          <Line
            points={toPoints(stairPreview.openingFootprint)}
            closed
            fill="#FDE68A"
            opacity={0.2}
            stroke="#D97706"
            strokeWidth={1.5 / scale}
            dash={[7 / scale, 4 / scale]}
          />
        )}
        <Line
          points={toPoints(stairPreview.footprint)}
          closed
          fill="#DBEAFE"
          opacity={0.42}
          stroke={stairPreview.valid ? "#2563EB" : "#DC2626"}
          strokeWidth={1.8 / scale}
        />
        <Arrow
          x={stairPreview.x} y={stairPreview.y} rotation={stairPreview.rotation}
          points={[-stairPreview.width * 0.3, 0, stairPreview.width * 0.3, 0]}
          stroke="#1D4ED8" fill="#1D4ED8" strokeWidth={2 / scale}
          pointerLength={8 / scale} pointerWidth={8 / scale}
        />
      </>
    );
  }

  // Stamp hover preview
  if (draft.points.length === 0) {
    if (draft.tool === "furniture-asset" && furniturePreview) {
      return (
        <>
          <Group
            x={cur.x}
            y={cur.y}
            rotation={furniturePreview.rotation}
            opacity={0.62}
          >
            <FurnitureNode obj={furniturePreview} scale={scale} isSelected />
          </Group>
        </>
      );
    }

    const w = draft.openingWidthMm ?? getOpeningStampWidth(draft.tool);
    if (w !== undefined) {
      const d = draft.hostPreview?.depth ?? settings.defaultWallThicknessMm;
      const rot = draft.hostPreview?.rotation ?? rotationOffset;
      const pos = draft.hostPreview ?? cur;
      const hosted = Boolean(draft.hostPreview);
      return (
        <>
          <Group x={pos.x} y={pos.y} rotation={rot}>
            <Rect
              x={-w / 2}
              y={-d / 2}
              width={w}
              height={d}
              fill={hosted ? "#DBEAFE" : "#FEE2E2"}
              stroke={hosted ? "#2563EB" : "#DC2626"}
              strokeWidth={sw}
              opacity={0.75}
            />
          </Group>
        </>
      );
    }

    if (
      draft.tool === "column" ||
      draft.tool === "tree" ||
      draft.tool === "plant" ||
      draft.tool === "outdoor-furniture" ||
      draft.tool === "light" ||
      draft.tool === "switch" ||
      draft.tool === "outlet" ||
      draft.tool === "electrical-symbol"
    ) {
      const sizeMap: Record<string, [number, number]> = {
        column: [350, 350],
        tree: [1800, 1800],
        plant: [500, 500],
        "outdoor-furniture": [1600, 1200],
        light: [320, 320],
        switch: [320, 320],
        outlet: [320, 320],
        "electrical-symbol": [320, 320],
      };
      const [w, d] = sizeMap[draft.tool] ?? [800, 800];
      return (
        <>
          <Rect
            x={cur.x - w / 2}
            y={cur.y - d / 2}
            width={w}
            height={d}
            fill="#DBEAFE"
            stroke="#2563EB"
            strokeWidth={sw}
            dash={[5 / scale, 4 / scale]}
            opacity={0.55}
          />
        </>
      );
    }

    return null;
  }

  // Two-point preview (wall, line, beam, dimensions)
  if (
    draft.tool === "wall" ||
    draft.tool === "line" ||
    draft.tool === "beam" ||
    draft.tool === "linear-dimension" ||
    draft.tool === "aligned-dimension"
  ) {
    const start = draft.points[draft.points.length - 1];
    const loopOrigin = draft.points[0];
    const end = draftEnd(draft.tool, start, cur, unitToMm(Number(draft.typedDimension), settings.unit));
    const isClosingLoop = draft.tool === "wall" && closesLoop(draft.points, end);

    const len = distanceBetween(start, end);
    const mid = midpoint(start, end);
    const baseLabel = draft.typedDimension
      ? `${draft.typedDimension} ${settings.unit} (Enter)`
      : formatLength(len, settings.unit);
    const label = isClosingLoop ? `Close loop · ${baseLabel}` : baseLabel;
    const badgeW = Math.max(fontSize * 6.5, label.length * fontSize * 0.62);

    return (
      <>
        <Line
          points={[start.x, start.y, end.x, end.y]}
          stroke={isClosingLoop ? "#059669" : "#2563EB"}
          strokeWidth={
            draft.tool === "wall" ? settings.defaultWallThicknessMm : sw * 1.4
          }
          opacity={draft.tool === "wall" ? 0.38 : 0.9}
          lineCap={draft.tool === "wall" ? "butt" : "square"}
        />
        <Line
          points={[start.x, start.y, end.x, end.y]}
          stroke={isClosingLoop ? "#047857" : "#1D4ED8"}
          strokeWidth={sw}
          dash={[5 / scale, 4 / scale]}
        />
        {draft.tool === "wall" && draft.points.length >= 2 && (
          <Circle
            x={loopOrigin.x}
            y={loopOrigin.y}
            radius={(isClosingLoop ? 9 : 6) / scale}
            fill={isClosingLoop ? "#D1FAE5" : "#FFFFFF"}
            stroke="#059669"
            strokeWidth={1.6 / scale}
          />
        )}
        <Circle
          x={start.x}
          y={start.y}
          radius={4 / scale}
          fill="#2563EB"
        />
        <Circle
          x={end.x}
          y={end.y}
          radius={4 / scale}
          fill="#FFFFFF"
          stroke={isClosingLoop ? "#059669" : "#2563EB"}
          strokeWidth={sw}
        />
        <Group x={mid.x} y={mid.y - fontSize * 1.6}>
          <Rect
            x={-badgeW / 2}
            y={0}
            width={badgeW}
            height={fontSize * 1.45}
            fill={isClosingLoop ? "#065F46" : "#1E293B"}
            cornerRadius={4 / scale}
          />
          <Text
            x={-badgeW / 2}
            y={fontSize * 0.25}
            width={badgeW}
            align="center"
            text={label}
            fontSize={fontSize}
            fontStyle="600"
            fill="#FFFFFF"
          />
        </Group>
      </>
    );
  }

  // Box preview (room, rectangle, stairs)
  if (
    draft.tool === "room" ||
    draft.tool === "slab-box" ||
    draft.tool === "terrace-box" ||
    draft.tool === "roof-box" ||
    draft.tool === "rectangle" ||
    draft.tool === "stairs"
  ) {
    const start = draft.points[0];
    const minX = Math.min(start.x, cur.x);
    const minY = Math.min(start.y, cur.y);
    const w = Math.abs(cur.x - start.x);
    const d = Math.abs(cur.y - start.y);
    const label = `${formatLength(w, settings.unit)} × ${formatLength(
      d,
      settings.unit
    )} · P ${formatLength(2 * (w + d), settings.unit)} · ${formatPlotArea(w * d, settings.unit)}`;

    return (
      <>
        <Rect
          x={minX}
          y={minY}
          width={w}
          height={d}
          fill="#DBEAFE"
          opacity={0.35}
          stroke="#2563EB"
          strokeWidth={sw}
          dash={[6 / scale, 4 / scale]}
        />
        <Text
          x={minX}
          y={minY + d / 2 - fontSize / 2}
          width={Math.max(w, fontSize * 5)}
          align="center"
          text={label}
          fontSize={fontSize}
          fontStyle="600"
          fill="#1D4ED8"
        />
      </>
    );
  }

  const box = draft.tool === "floor-box";
  const floor = box || draft.tool === "floor-pen";
  const start = draft.points[0];
  const closing = !box && closesLoop(draft.points, cur);
  const plot = draft.tool === "plot";
  const filled = plot || floor || draft.tool === "slab-pen" || draft.tool === "roof-pen" || draft.tool === "terrace-pen" || draft.tool === "area-measurement";
  const repeated = distanceBetween(draft.points[draft.points.length - 1], cur) < 0.01;
  const outline = box ? floorBoxPoints(start, cur)
    : repeated || (closing && filled) ? draft.points : [...draft.points, cur];
  const fitted = floor && outline.length >= 3 ? fitFloorToWalls(outline, floorBoundaries) : outline;
  const points = fitted ?? outline;
  const clipped = fitted !== null && fitted !== outline;
  const green = closing || clipped;
  const stroke = green ? "#059669" : floor ? "#78716C" : "#0284C7";
  const measure = box && !clipped
    ? `${formatLength(Math.abs(cur.x - start.x), settings.unit)} × ${formatLength(Math.abs(cur.y - start.y), settings.unit)}`
    : filled && points.length >= 3
      ? formatPlotArea(polygonAreaMm2(points), settings.unit)
      : formatLength(polylineLengthMm(points, false), settings.unit);
  const segmentStart = repeated ? draft.points.at(-2) : draft.points.at(-1);
  const side = !clipped && !box && segmentStart && points.length >= 3 &&
    formatLength(distanceBetween(segmentStart, cur), settings.unit);
  const perimeter = filled && points.length >= 3 && `P ${formatLength(polylineLengthMm(points, true), settings.unit)}`;
  const label = [closing && (plot ? "Lock plot" : "Close loop"), side, measure, perimeter, clipped && "Fitted to walls"].filter(Boolean).join(" · ");
  const badgeWidth = (label.length * 0.62 + 1.4) * fontSize;

  return (
    <>
      <Line
        points={points.flatMap(p => [p.x, p.y])}
        closed={filled && points.length >= 3}
        fill={plot ? "#2563eb22" : filled && fitted ? (green ? "#CCFBF1" : floor ? "#E7E5E4" : "#BAE6FD") : undefined}
        opacity={filled ? 0.58 : 1}
        stroke={stroke}
        strokeWidth={sw}
        dash={[5 / scale, 4 / scale]}
      />
      {!box && draft.points.slice(1).map((pt, i) => (
        <Circle key={i} x={pt.x} y={pt.y} radius={4 / scale} fill="#FFFFFF" stroke={stroke} strokeWidth={sw} />
      ))}
      {!box && (
        <Circle
          x={start.x} y={start.y}
          radius={(closing ? 9 : 6) / scale}
          fill={closing ? "#D1FAE5" : "#FFFFFF"}
          stroke="#059669" strokeWidth={sw}
        />
      )}
      {(!plot || segmentStart) && <OutlineBadge point={cur} scale={scale} width={badgeWidth} fontSize={fontSize} green={green} label={label} />}
    </>
  );
}

function OutlineBadge({ point, scale, width, fontSize, green, label }: {
  point: Point2D; scale: number; width: number; fontSize: number; green: boolean; label: string;
}) {
  const pan = useEditorStore(s => s.pan);
  const viewport = useEditorStore(s => s.viewportSize);
  const left = point.x * scale + pan.x + width * scale + 16 > viewport.width;
  const below = point.y * scale + pan.y < fontSize * scale * 2 + 4;
  return <Group x={point.x + (left ? -width - 12 / scale : 12 / scale)}
    y={point.y + (below ? 10 / scale : -fontSize * 2)}>
    <Rect width={width} height={fontSize * 1.7} fill={green ? "#065F46" : "#1E293B"} cornerRadius={4 / scale} />
    <Text text={label} y={fontSize * 0.35} width={width} align="center" fontSize={fontSize} fontStyle="600" fill="#FFFFFF" />
  </Group>;
}
