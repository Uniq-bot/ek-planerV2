"use client";

import { Circle, Group, Layer, Line, Rect, Text } from "react-konva";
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
import { getEffectiveScale } from "@/lib/geometry/viewport";
import { ENDPOINT_MERGE_TOLERANCE_MM } from "@/lib/geometry/wallJoins";
import { formatArea, formatLength } from "@/lib/measurements/units";
import { FurnitureNode } from "./nodes/FurnitureNode";

export interface DrawingDraftState {
  tool: ToolId;
  points: Point2D[];
  currentPoint: Point2D | null;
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
  zoom: number;
  settings: ProjectSettings;
  furniturePreview: FurnitureObject | null;
  stairPreview: StairPlacementPreview | null;
}

export function DrawingPreviewLayer({
  draft,
  zoom,
  settings,
  furniturePreview,
  stairPreview,
}: DrawingPreviewLayerProps) {
  if (!draft || !draft.currentPoint) return null;

  const scale = getEffectiveScale(zoom);
  const sw = 1.5 / scale;
  const fontSize = 11 / Math.max(scale, 0.01);
  const cur = draft.currentPoint;

  if (draft.tool === "stairs" && stairPreview) {
    const toPoints = (points: Point2D[]) => points.flatMap((point) => [point.x, point.y]);
    const notice = stairPreview.warnings[0] ?? (stairPreview.wallSnap
      ? `${stairPreview.wallSnap.side} wall · ${stairPreview.wallSnap.wallName}`
      : "Free placement");
    const labelColor = stairPreview.valid ? "#0F766E" : "#B91C1C";
    return (
      <Layer listening={false}>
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
        <Group x={stairPreview.x} y={stairPreview.y}>
          <Rect x={-130} y={stairPreview.depth / 2 + 14 / scale} width={260} height={fontSize * 1.6} fill={labelColor} cornerRadius={4 / scale} />
          <Text x={-126} y={stairPreview.depth / 2 + 17 / scale} width={252} align="center" text={notice} fontSize={fontSize * 0.85} fontStyle="600" fill="#FFFFFF" />
        </Group>
        <Text
          x={stairPreview.x - stairPreview.width / 2}
          y={stairPreview.y - fontSize - 4 / scale}
          text={`${Math.round(stairPreview.width)} × ${Math.round(stairPreview.depth)} mm`}
          fontSize={fontSize}
          fontStyle="600"
          fill={labelColor}
        />
      </Layer>
    );
  }

  // Stamp hover preview
  if (draft.points.length === 0) {
    if (draft.tool === "furniture-asset" && furniturePreview) {
      return (
        <Layer listening={false}>
          <Group
            x={cur.x}
            y={cur.y}
            rotation={furniturePreview.rotation}
            opacity={0.62}
          >
            <FurnitureNode obj={furniturePreview} scale={scale} isSelected />
          </Group>
        </Layer>
      );
    }

    const isOpening =
      draft.tool === "door" ||
      draft.tool === "window" ||
      draft.tool === "sliding-door" ||
      draft.tool === "opening";

    if (isOpening) {
      const w = draft.tool === "sliding-door" ? 1800 : draft.tool === "window" ? 1200 : 900;
      const d = draft.hostPreview?.depth ?? settings.defaultWallThicknessMm;
      const rot = draft.hostPreview?.rotation ?? 0;
      const pos = draft.hostPreview ?? cur;
      const hosted = Boolean(draft.hostPreview);
      return (
        <Layer listening={false}>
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
        </Layer>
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
        <Layer listening={false}>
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
        </Layer>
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
    let end = cur;
    if (draft.tool === "linear-dimension") {
      end =
        Math.abs(cur.x - start.x) >= Math.abs(cur.y - start.y)
          ? { x: cur.x, y: start.y }
          : { x: start.x, y: cur.y };
    }
    const isClosingLoop =
      draft.tool === "wall" &&
      draft.points.length >= 3 &&
      distanceBetween(end, loopOrigin) <= ENDPOINT_MERGE_TOLERANCE_MM;

    const len = distanceBetween(start, end);
    const mid = midpoint(start, end);
    const baseLabel = draft.typedDimension
      ? `${draft.typedDimension} ${settings.unit} (Enter)`
      : formatLength(len, settings.unit);
    const label = isClosingLoop ? `Close loop · ${baseLabel}` : baseLabel;
    const badgeW = Math.max(fontSize * 6.5, label.length * fontSize * 0.62);

    return (
      <Layer listening={false}>
        <Line
          points={[start.x, start.y, end.x, end.y]}
          stroke={isClosingLoop ? "#059669" : "#2563EB"}
          strokeWidth={
            draft.tool === "wall" ? settings.defaultWallThicknessMm : sw * 1.4
          }
          opacity={draft.tool === "wall" ? 0.38 : 0.9}
          lineCap="square"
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
      </Layer>
    );
  }

  // Box preview (room, floor, rectangle, stairs)
  if (
    draft.tool === "room" ||
    draft.tool === "terrace-box" ||
    draft.tool === "roof-box" ||
    draft.tool === "floor-box" ||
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
    )}`;

    return (
      <Layer listening={false}>
        <Rect
          x={minX}
          y={minY}
          width={w}
          height={d}
          fill={draft.tool === "floor-box" ? "#D6D3D1" : "#DBEAFE"}
          opacity={draft.tool === "floor-box" ? 0.42 : 0.35}
          stroke={draft.tool === "floor-box" ? "#78716C" : "#2563EB"}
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
          fill={draft.tool === "floor-box" ? "#57534E" : "#1D4ED8"}
        />
      </Layer>
    );
  }

  // Polyline preview (area, perimeter, path, custom floor)
  const pts = [...draft.points, cur];
  const isArea = draft.tool === "area-measurement";
  const isFloor = draft.tool === "floor-pen" || draft.tool === "terrace-pen" || draft.tool === "roof-pen";
  const isFilled = isArea || isFloor;
  const label = isArea || isFloor
    ? formatArea(polygonAreaMm2(pts))
    : formatLength(polylineLengthMm(pts, false), settings.unit);

  return (
    <Layer listening={false}>
      <Line
        points={pts.flatMap((p) => [p.x, p.y])}
        closed={isFilled && pts.length >= 3}
        fill={isFilled ? (isFloor ? "#E7E5E4" : "#BAE6FD") : undefined}
        opacity={isFilled ? (isFloor ? 0.38 : 0.3) : 1}
        stroke={isFloor ? "#78716C" : "#0284C7"}
        strokeWidth={sw}
        dash={[5 / scale, 4 / scale]}
      />
      {pts.map((pt, i) => (
        <Circle
          key={i}
          x={pt.x}
          y={pt.y}
          radius={4 / scale}
          fill={i === 0 ? (isFloor ? "#57534E" : "#0284C7") : "#FFFFFF"}
          stroke={isFloor ? "#78716C" : "#0284C7"}
          strokeWidth={sw}
        />
      ))}
      <Text
        x={cur.x + 12 / scale}
        y={cur.y - fontSize * 1.2}
        text={`${label} (${isFloor ? "close shape / dbl-click / Enter" : "dbl-click / Enter"})`}
        fontSize={fontSize}
        fontStyle="600"
        fill={isFloor ? "#57534E" : "#0369A1"}
      />
    </Layer>
  );
}
