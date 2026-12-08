"use client";

import { useEffect, useState } from "react";
import { getWallTextureById } from "@/lib/wallTextures/catalog";
import { Arrow, Circle, Group, Line, Rect, Text } from "react-konva";
import type { StructureObject } from "@/types/objects";
import { stairFootprintLocal } from "@/lib/floors/stairGeometry";

interface StructureNodeProps {
  obj: StructureObject;
  scale: number;
  isSelected: boolean;
}

function ColumnNode({ obj, stroke, strokeWidth, scale }: {
  obj: StructureObject; stroke: string; strokeWidth: number; scale: number;
}) {
  const finish = obj.columnFinish;
  const url = getWallTextureById(finish?.textureAssetId)?.previewUrl;
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!url) return;
    const image = new window.Image();
    image.onload = () => setLoaded({ url, image });
    image.src = url;
    return () => { image.onload = null; };
  }, [url]);
  const image = loaded && loaded.url === url ? loaded.image : undefined;
  const round = obj.columnShape === "round";
  const r = Math.min(obj.width, obj.depth) / 2;
  const hw = round ? r * 0.7 : obj.width / 2;
  const hd = round ? r * 0.7 : obj.depth / 2;
  const props = {
    fill: finish?.colorTint ?? obj.fillColor ?? "#94A3B8",
    fillPriority: image ? "pattern" as const : "color" as const,
    fillPatternImage: image,
    fillPatternRepeat: "repeat" as const,
    fillPatternScale: image && finish
      ? { x: finish.scaleX * 1000 / image.naturalWidth, y: finish.scaleY * 1000 / image.naturalHeight } : undefined,
    stroke,
    strokeWidth,
  };
  return (
    <Group>
      {round ? <Circle radius={r} {...props} /> :
        <Rect x={-hw} y={-hd} width={obj.width} height={obj.depth} {...props} />}
      <Line points={[-hw, -hd, hw, hd]} stroke="#1E293B" strokeWidth={0.9 / scale} listening={false} />
      <Line points={[-hw, hd, hw, -hd]} stroke="#1E293B" strokeWidth={0.9 / scale} listening={false} />
    </Group>
  );
}

export function StructureNode({ obj, scale, isSelected }: StructureNodeProps) {
  const hw = obj.width / 2;
  const hd = obj.depth / 2;
  const stroke = isSelected ? "#2563EB" : obj.strokeColor ?? "#334155";
  const sw = (isSelected ? 1.8 : 1.2) / scale;

  if (obj.type === "line") {
    return (
      <Group>
        <Line
          points={[-hw, 0, hw, 0]}
          stroke={stroke}
          strokeWidth={1.6 / scale}
          hitStrokeWidth={12 / scale}
        />
      </Group>
    );
  }

  if (obj.type === "beam") {
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={obj.width}
          height={obj.depth}
          fill={obj.fillColor ?? "#E2E8F0"}
          opacity={0.45}
          stroke={stroke}
          strokeWidth={sw}
          dash={[6 / scale, 4 / scale]}
        />
        <Line
          points={[-hw, 0, hw, 0]}
          stroke={stroke}
          strokeWidth={0.9 / scale}
          dash={[8 / scale, 4 / scale]}
        />
      </Group>
    );
  }

  if (obj.type === "column") {
    return <ColumnNode obj={obj} stroke={stroke} strokeWidth={sw} scale={scale} />;
  }

  if (obj.type === "stairs") {
    const steps = Math.max(2, obj.stepCount ?? 12);
    const fontSize = 10 / Math.max(scale, 0.01);
    const shape = obj.stairShape ?? "straight";
    const footprint = stairFootprintLocal(obj).flatMap((point) => [point.x, point.y]);
    const treadLines: number[][] = [];
    const landingRects: Array<{ x: number; y: number; width: number; height: number }> = [];
    let directionPath: number[] = [];

    if (shape === "l-shaped") {
      const turn = Math.min(obj.width, obj.depth) / 2;
      const firstCount = Math.ceil(steps / 2);
      const secondCount = steps - firstCount;
      const runOne = (obj.width - turn) / firstCount;
      const runTwo = (obj.depth - turn) / Math.max(1, secondCount);
      for (let index = 1; index < firstCount; index++) {
        const x = -hw + runOne * index;
        treadLines.push([x, hd - turn, x, hd]);
      }
      for (let index = 1; index < secondCount; index++) {
        const y = hd - turn - runTwo * index;
        treadLines.push([hw - turn, y, hw, y]);
      }
      landingRects.push({ x: hw - turn, y: hd - turn, width: turn, height: turn });
      directionPath = [-hw + 40 / scale, hd - turn / 2, hw - turn / 2, hd - turn / 2, hw - turn / 2, -hd + 40 / scale];
    } else if (shape === "u-shaped") {
      const turn = Math.min(obj.width, obj.depth) / 2;
      const centralGap = Math.min(200, obj.depth * 0.2);
      const firstCount = Math.ceil(steps / 2);
      const secondCount = steps - firstCount;
      const runOne = (obj.width - turn) / firstCount;
      const runTwo = (obj.width - turn) / Math.max(1, secondCount);
      for (let index = 1; index < firstCount; index++) {
        const x = -hw + runOne * index;
        treadLines.push([x, centralGap / 2, x, hd]);
      }
      for (let index = 1; index < secondCount; index++) {
        const x = hw - turn - runTwo * index;
        treadLines.push([x, -hd, x, -centralGap / 2]);
      }
      landingRects.push({ x: hw - turn, y: -hd, width: turn, height: obj.depth });
      directionPath = [-hw + 40 / scale, hd / 2, hw - turn / 2, hd / 2, hw - turn / 2, -hd / 2, -hw + 40 / scale, -hd / 2];
    } else if (shape === "spiral") {
      const outer = Math.min(hw, hd) * 0.64;
      const inner = Math.min(hw, hd) * 0.18;
      for (let index = 0; index < Math.min(steps, 20); index++) {
        const angle = -Math.PI * 0.8 + (index / Math.max(1, steps - 1)) * Math.PI * 1.6;
        treadLines.push([Math.cos(angle) * inner, -Math.sin(angle) * inner, Math.cos(angle) * outer, -Math.sin(angle) * outer]);
      }
      const arrowRadius = (outer + inner) / 2;
      directionPath = Array.from({ length: 10 }, (_, index) => {
        const angle = -Math.PI * 0.8 + (index / 9) * Math.PI * 1.6;
        return [Math.cos(angle) * arrowRadius, -Math.sin(angle) * arrowRadius];
      }).flat();
    } else if (shape === "ladder") {
      const start = [-hw * 0.72, hd * 0.72];
      const end = [hw * 0.72, -hd * 0.72];
      const dx = end[0] - start[0];
      const dy = end[1] - start[1];
      const length = Math.hypot(dx, dy) || 1;
      const offsetX = -dy / length * Math.min(hw, hd) * 0.12;
      const offsetY = dx / length * Math.min(hw, hd) * 0.12;
      treadLines.push(
        [start[0] + offsetX, start[1] + offsetY, end[0] + offsetX, end[1] + offsetY],
        [start[0] - offsetX, start[1] - offsetY, end[0] - offsetX, end[1] - offsetY]
      );
      for (let index = 1; index < steps; index++) {
        const t = index / steps;
        const x = start[0] + dx * t;
        const y = start[1] + dy * t;
        treadLines.push([x + offsetX, y + offsetY, x - offsetX, y - offsetY]);
      }
      directionPath = [start[0], start[1], end[0], end[1]];
    } else if (shape === "straight-landings" && (obj.landingCount ?? 1) > 0) {
      const landingCount = Math.min(8, Math.max(0, obj.landingCount ?? 1), steps - 1);
      const flightCount = landingCount + 1;
      const landingWidth = Math.min(obj.width / (landingCount + 2), obj.depth * 0.75);
      const flightRun = (obj.width - landingWidth * landingCount) / flightCount;
      const baseSteps = Math.floor(steps / flightCount);
      const remainder = steps % flightCount;
      let x = -hw;
      for (let flight = 0; flight < flightCount; flight++) {
        const flightSteps = baseSteps + (flight < remainder ? 1 : 0);
        const stride = flightRun / flightSteps;
        for (let index = 1; index < flightSteps; index++) {
          const treadX = x + stride * index;
          treadLines.push([treadX, -hd, treadX, hd]);
        }
        x += flightRun;
        if (flight < landingCount) {
          landingRects.push({ x, y: -hd, width: landingWidth, height: obj.depth });
          x += landingWidth;
        }
      }
      directionPath = [-hw + obj.width * 0.12, 0, hw - obj.width * 0.12, 0];
    } else {
      for (let index = 1; index < steps; index++) {
        const x = -hw + obj.width * index / steps;
        treadLines.push([x, -hd, x, hd]);
      }
      directionPath = [-hw + obj.width * 0.12, 0, hw - obj.width * 0.12, 0];
    }

    if (obj.stairDirection === "down") {
      const reversed: number[] = [];
      for (let index = directionPath.length - 2; index >= 0; index -= 2) reversed.push(directionPath[index], directionPath[index + 1]);
      directionPath = reversed;
    }
    return (
      <Group>
        <Line
          points={footprint}
          closed
          fill={obj.fillColor ?? "#F8FAFC"}
          stroke={stroke}
          strokeWidth={sw}
        />
        {shape === "elevator" ? (
          <>
            <Line points={[-hw, -hd, hw, hd]} stroke="#64748B" strokeWidth={0.9 / scale} />
            <Line points={[-hw, hd, hw, -hd]} stroke="#64748B" strokeWidth={0.9 / scale} />
          </>
        ) : shape === "spiral" ? (
          <>
            <Circle x={0} y={0} radius={Math.min(hw, hd) * 0.64} stroke="#64748B" strokeWidth={0.9 / scale} />
            <Circle x={0} y={0} radius={Math.min(hw, hd) * 0.18} stroke="#64748B" strokeWidth={0.9 / scale} />
            {treadLines.map((points, index) => <Line key={index} points={points} stroke="#64748B" strokeWidth={0.9 / scale} />)}
          </>
        ) : <>
          {landingRects.map((landing, index) => <Rect key={`landing-${index}`} {...landing} fill="#CBD5E1" opacity={0.7} stroke="#64748B" strokeWidth={0.8 / scale} />)}
          {treadLines.map((points, index) => <Line key={index} points={points} stroke="#64748B" strokeWidth={0.9 / scale} />)}
        </>}
        {shape !== "elevator" && <Arrow points={directionPath} stroke={stroke} fill={stroke} strokeWidth={1.3 / scale} pointerLength={8 / scale} pointerWidth={7 / scale} />}
        <Text
          x={-hw}
          y={-fontSize - 3 / scale}
          width={obj.width * 0.5}
          align="center"
          text={(obj.stairDirection ?? "up").toUpperCase()}
          fontSize={fontSize}
          fontStyle="600"
          fill="#475569"
          listening={false}
        />
      </Group>
    );
  }

  // Generic Rectangle
  return (
    <Rect
      x={-hw}
      y={-hd}
      width={obj.width}
      height={obj.depth}
      fill={obj.fillColor ?? "#E2E8F0"}
      opacity={0.7}
      stroke={stroke}
      strokeWidth={sw}
    />
  );
}
