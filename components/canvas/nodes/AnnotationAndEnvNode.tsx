"use client";

import { memo, useEffect, useState } from "react";
import { Circle, Group, Line, Rect, Text } from "react-konva";
import type {
  ElectricalObject,
  LandscapeObject,
  MeasurementObject,
  Point2D,
  RoomObject,
  TextObject,
} from "@/types/objects";
import type { MeasurementUnit } from "@/types/project";
import {
  distanceBetween,
  polygonAreaMm2,
  polylineLengthMm,
} from "@/lib/geometry/math";
import { formatWallDimension } from "@/lib/measurements/wallDimensions";
import { formatPlotArea } from "@/lib/measurements/referenceScale";
import { getFloorTextureById } from "@/lib/floorTextures/catalog";

export function RoomNode({
  obj,
  scale,
  isSelected,
  outline,
  showTexture,
}: {
  obj: RoomObject;
  scale: number;
  isSelected: boolean;
  outline?: Point2D[];
  showTexture: boolean;
}) {
  const points = outline ?? obj.polygonPoints;
  const hw = obj.width / 2;
  const hd = obj.depth / 2;
  const textureAsset = showTexture ? getFloorTextureById(obj.floorTextureId) : undefined;
  const plainFill = obj.floorMaterial === "tile" ? "#EBEFF2" : "#F5F1EB";
  const fill = !showTexture && obj.floorTextureId ? plainFill : obj.fillColor;
  const [loadedPattern, setLoadedPattern] = useState<{ id: string; image: HTMLImageElement } | null>(null);
  const patternImage = textureAsset && loadedPattern?.id === textureAsset.id
    ? loadedPattern.image
    : null;

  useEffect(() => {
    if (!textureAsset) return;
    const image = new window.Image();
    image.onload = () => setLoadedPattern({ id: textureAsset.id, image });
    image.src = textureAsset.previewUrl;
    return () => {
      image.onload = null;
    };
  }, [textureAsset]);

  const textureFill = patternImage
    ? {
        fillPatternImage: patternImage,
        fillPatternRepeat: "repeat" as const,
        fillPatternScale: { x: 2.6, y: 2.6 },
      }
    : {};

  return (
    <Group>
      {points ? (
        <Line
          points={points.flatMap((point) => [point.x, point.y])}
          closed
          fill={patternImage ? undefined : fill}
          {...textureFill}
          opacity={0.8}
          stroke={isSelected ? "#2563EB" : "#CBD5E1"}
          strokeWidth={(isSelected ? 1.5 : 0.75) / scale}
          dash={isSelected ? [6 / scale, 4 / scale] : undefined}
        />
      ) : (
        <Rect
          x={-hw}
          y={-hd}
          width={obj.width}
          height={obj.depth}
          fill={patternImage ? undefined : fill}
          {...textureFill}
          opacity={0.8}
          stroke={isSelected ? "#2563EB" : "#CBD5E1"}
          strokeWidth={(isSelected ? 1.5 : 0.75) / scale}
          dash={isSelected ? [6 / scale, 4 / scale] : undefined}
        />
      )}

    </Group>
  );
}

/** Labels live above furniture so a bed or rug cannot obscure the room name. */
export const RoomLabel = memo(function RoomLabel({
  obj, scale, isSelected, showName, showAreaLabel, unit,
}: { obj: RoomObject; unit: MeasurementUnit; scale: number; isSelected: boolean; showName: boolean; showAreaLabel: boolean }) {
  const widthPx = obj.width * scale;
  const depthPx = obj.depth * scale;
  if (!isSelected && (widthPx < 64 || depthPx < 30)) return null;
  const area = obj.polygonPoints ? polygonAreaMm2(obj.polygonPoints) : obj.width * obj.depth;
  const labelWidth = Math.max(64, widthPx - 24) / scale;
  const showArea = showAreaLabel && obj.showArea && (depthPx >= 50 || isSelected);
  if (!showName && !showArea) return null;
  return (
    <Group x={obj.x} y={obj.y} rotation={obj.rotation} listening={false}>
      {showName && <Text x={-labelWidth / 2} y={(showArea ? -13 : -6) / scale} width={labelWidth}
        text={obj.name} align="center" wrap="none" ellipsis
        fontSize={12 / scale} fontStyle="600" fill={isSelected ? "#1D4ED8" : "#1E293B"}
        stroke="#FFFFFF" strokeWidth={3 / scale} fillAfterStrokeEnabled />}
      {showArea && <Text x={-labelWidth / 2} y={(showName ? 4 : -5) / scale} width={labelWidth}
        text={formatPlotArea(area, unit)} align="center" wrap="none"
        fontSize={10 / scale} fill="#475569"
        stroke="#FFFFFF" strokeWidth={3 / scale} fillAfterStrokeEnabled />}
    </Group>
  );
});

export function MeasurementNode({
  obj,
  scale,
  unit,
  isSelected,
}: {
  obj: MeasurementObject;
  scale: number;
  unit: MeasurementUnit;
  isSelected: boolean;
}) {
  const stroke = isSelected ? "#1D4ED8" : obj.color;
  const sw = (isSelected ? 1.7 : 1.15) / scale;
  const fontSize = 11 / Math.max(scale, 0.01);

  if (
    (obj.type === "linear-dimension" || obj.type === "aligned-dimension") &&
    obj.points.length >= 2
  ) {
    const p1 = obj.points[0];
    const p2 = obj.points[1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    // Perpendicular unit normal
    const nx = -dy / len;
    const ny = dx / len;
    const off = obj.offsetMm;

    const d1 = { x: p1.x + nx * off, y: p1.y + ny * off };
    const d2 = { x: p2.x + nx * off, y: p2.y + ny * off };
    const mid = { x: (d1.x + d2.x) / 2, y: (d1.y + d2.y) / 2 };

    const tickHalf = 6 / scale;
    const labelText = obj.customLabel || formatWallDimension(distanceBetween(p1, p2), unit);
    const aligned = obj.type === "aligned-dimension";
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    // Keep the label readable regardless of the direction in which the points were clicked.
    const labelRotation = aligned ? (angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle) : 0;
    const labelWidth = fontSize * Math.max(4.4, labelText.length * 0.68 + 0.9);


    return (
      <Group>
        {/* Extension lines */}
        <Line
          points={[p1.x, p1.y, d1.x, d1.y]}
          stroke={stroke}
          strokeWidth={0.8 / scale}
          opacity={0.6}
          hitStrokeWidth={12 / scale}
        />
        <Line
          points={[p2.x, p2.y, d2.x, d2.y]}
          stroke={stroke}
          strokeWidth={0.8 / scale}
          opacity={0.6}
          hitStrokeWidth={12 / scale}
        />
        {/* Dimension line */}
        <Line
          points={[d1.x, d1.y, d2.x, d2.y]}
          stroke={stroke}
          strokeWidth={sw}
          hitStrokeWidth={14 / scale}
        />
        {/* 45-degree architectural tick marks */}
        <Line
          points={[d1.x - tickHalf, d1.y + tickHalf, d1.x + tickHalf, d1.y - tickHalf]}
          stroke={stroke}
          strokeWidth={sw * 1.2}
        />
        <Line
          points={[d2.x - tickHalf, d2.y + tickHalf, d2.x + tickHalf, d2.y - tickHalf]}
          stroke={stroke}
          strokeWidth={sw * 1.2}
        />
        <Group x={mid.x} y={mid.y} rotation={labelRotation} listening={false}>
          <Rect
            x={-labelWidth / 2}
            y={-fontSize * 0.7}
            width={labelWidth}
            height={fontSize * 1.35}
            fill="#FFFFFF"
            opacity={0.92}
            cornerRadius={3 / scale}
            stroke={isSelected ? "#2563EB" : "#E2E8F0"}
            strokeWidth={0.75 / scale}
          />
          <Text
            x={-labelWidth / 2}
            y={-fontSize * 0.48}
            width={labelWidth}
            align="center"
            text={labelText}
            fontSize={fontSize}
            fontStyle="600"
            fill={stroke}
          />
        </Group>
      </Group>
    );
  }

  // Area or Perimeter multi-point measurement
  const flatPoints = obj.points.flatMap((p) => [p.x, p.y]);
  const isArea = obj.type === "area-measurement";
  const labelText = isArea
    ? `${formatPlotArea(polygonAreaMm2(obj.points), unit)} · P ${formatWallDimension(polylineLengthMm(obj.points, true), unit)}`
    : formatWallDimension(polylineLengthMm(obj.points, false), unit);

  const badgeWidth = fontSize * (labelText.length * 0.65 + 1);
  return (
    <Group>
      <Line
        points={flatPoints}
        closed={isArea}
        fill={isArea ? "#BAE6FD" : undefined}
        opacity={isArea ? 0.35 : 1}
        stroke={stroke}
        strokeWidth={sw}
        dash={isArea ? [5 / scale, 4 / scale] : undefined}
        hitStrokeWidth={14 / scale}
      />
      {obj.points.map((pt, idx) => (
        <Circle
          key={idx}
          x={pt.x}
          y={pt.y}
          radius={3.5 / scale}
          fill="#FFFFFF"
          stroke={stroke}
          strokeWidth={1.2 / scale}
        />
      ))}
      <Rect
        x={-badgeWidth / 2}
        y={-fontSize * 0.7}
        width={badgeWidth}
        height={fontSize * 1.4}
        fill="#FFFFFF"
        opacity={0.92}
        cornerRadius={3 / scale}
        stroke={stroke}
        strokeWidth={0.8 / scale}
      />
      <Text
        x={-badgeWidth / 2}
        y={-fontSize * 0.45}
        width={badgeWidth}
        align="center"
        text={labelText}
        fontSize={fontSize}
        fontStyle="600"
        fill={stroke}
        listening={false}
      />
    </Group>
  );
}

export function LandscapeNode({
  obj,
  scale,
  isSelected,
}: {
  obj: LandscapeObject;
  scale: number;
  isSelected: boolean;
}) {
  const stroke = isSelected ? "#2563EB" : "#15803D";
  const sw = (isSelected ? 1.8 : 1.1) / scale;

  if (obj.type === "path" && obj.points && obj.points.length >= 2) {
    return (
      <Line
        points={obj.points.flatMap((p) => [p.x, p.y])}
        stroke={isSelected ? "#2563EB" : obj.color}
        strokeWidth={Math.max(450, 8 / scale)}
        lineCap="round"
        lineJoin="round"
        opacity={0.75}
      />
    );
  }

  if (obj.type === "tree" || obj.type === "plant") {
    const r = Math.min(obj.width, obj.depth) / 2;
    return (
      <Group>
        <Circle
          x={0}
          y={0}
          radius={r}
          fill={obj.color}
          opacity={0.8}
          stroke={stroke}
          strokeWidth={sw}
        />
        <Circle
          x={0}
          y={0}
          radius={r * 0.55}
          stroke="#16A34A"
          strokeWidth={0.8 / scale}
          dash={[4 / scale, 3 / scale]}
          listening={false}
        />
        <Circle
          x={0}
          y={0}
          radius={r * 0.14}
          fill="#78350F"
          listening={false}
        />
      </Group>
    );
  }

  return (
    <Rect
      x={-obj.width / 2}
      y={-obj.depth / 2}
      width={obj.width}
      height={obj.depth}
      fill={obj.color}
      stroke={isSelected ? "#2563EB" : "#57534E"}
      strokeWidth={sw}
      cornerRadius={50}
    />
  );
}

export function ElectricalNode({
  obj,
  scale,
  isSelected,
}: {
  obj: ElectricalObject;
  scale: number;
  isSelected: boolean;
}) {
  const r = Math.max(Math.min(obj.width, obj.depth) / 2, 8 / scale);
  const stroke = isSelected ? "#2563EB" : obj.color;
  const sw = (isSelected ? 1.9 : 1.4) / scale;
  const fontSize = 9 / Math.max(scale, 0.01);

  if (obj.type === "light") {
    return (
      <Group>
        <Circle x={0} y={0} radius={r} fill="#FFFBEB" stroke={stroke} strokeWidth={sw} />
        <Text
          x={-r}
          y={-9 / Math.max(scale, 0.01) / 2}
          width={r * 2}
          align="center"
          text="L"
          fontSize={9 / Math.max(scale, 0.01)}
          fontStyle="700"
          fill={stroke}
          listening={false}
        />
      </Group>
    );
  }

  if (obj.type === "switch") {
    return (
      <Group>
        <Circle x={0} y={0} radius={r * 0.75} fill="#EFF6FF" stroke={stroke} strokeWidth={sw} />
        <Text
          x={-r}
          y={-fontSize / 2}
          width={r * 2}
          align="center"
          text={obj.variant === "double-switch" ? "S2" : obj.variant === "dimmer-switch" ? "D" : "S"}
          fontSize={fontSize}
          fontStyle="700"
          fill={stroke}
          listening={false}
        />
      </Group>
    );
  }

  if (obj.type === "outlet") {
    return (
      <Group>
        <Circle x={0} y={0} radius={r * 0.8} fill="#F0FDFA" stroke={stroke} strokeWidth={sw} />
        <Line points={[-r * 0.3, -r * 0.4, -r * 0.3, r * 0.4]} stroke={stroke} strokeWidth={sw} />
        <Line points={[r * 0.3, -r * 0.4, r * 0.3, r * 0.4]} stroke={stroke} strokeWidth={sw} />
      </Group>
    );
  }

  const symbol: Partial<Record<ElectricalObject["variant"], string>> = {
    "ceiling-fan": "F", "exhaust-fan": "EX", "split-ac": "AC",
    "smoke-alarm": "SA", "co-alarm": "CO", "doorbell": "B",
    "security-camera": "CAM", "data-jack": "NET", "distribution-panel": "DB",
  };
  return (
    <Group>
      <Rect
        x={-r}
        y={-r * 0.65}
        width={r * 2}
        height={r * 1.3}
        fill="#FEE2E2"
        stroke={stroke}
        strokeWidth={sw}
      />
      <Text x={-r} y={-fontSize / 2} width={r * 2} align="center" text={symbol[obj.variant] ?? "E"}
        fontSize={fontSize} fontStyle="700" fill={stroke} listening={false} />
    </Group>
  );
}

export function TextNode({
  obj,
  scale,
  isSelected,
}: {
  obj: TextObject;
  scale: number;
  isSelected: boolean;
}) {
  const hw = obj.width / 2;
  const hd = obj.depth / 2;
  const fontSize = Math.max(obj.fontSizeMm, 10 / scale);
  const sw = (isSelected ? 1.8 : 1) / scale;

  return (
    <Group>
      <Rect
        x={-hw}
        y={-hd}
        width={obj.width}
        height={obj.depth}
        fill={obj.backgroundColor || "#FFFFFF"}
        opacity={0.9}
        cornerRadius={40}
        stroke={isSelected ? "#2563EB" : "#CBD5E1"}
        strokeWidth={sw}
      />
      <Text
        x={-hw + 60}
        y={-hd + 40}
        width={Math.max(80, obj.width - 120)}
        height={Math.max(80, obj.depth - 80)}
        verticalAlign="middle"
        align="center"
        text={obj.text || "Label"}
        fontSize={fontSize}
        fontStyle="600"
        fill={obj.color || "#0F172A"}
        listening={false}
      />
    </Group>
  );
}
