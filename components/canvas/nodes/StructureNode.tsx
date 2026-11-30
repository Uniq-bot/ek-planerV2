"use client";

import { Circle, Group, Line, Rect, Text } from "react-konva";
import type { StructureObject } from "@/types/objects";

interface StructureNodeProps {
  obj: StructureObject;
  scale: number;
  isSelected: boolean;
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
    if (obj.columnShape === "round") {
      const r = Math.min(hw, hd);
      return (
        <Group>
          <Circle
            x={0}
            y={0}
            radius={r}
            fill={obj.fillColor ?? "#94A3B8"}
            stroke={stroke}
            strokeWidth={sw}
          />
          <Line points={[-r * 0.7, -r * 0.7, r * 0.7, r * 0.7]} stroke="#1E293B" strokeWidth={0.9 / scale} />
          <Line points={[-r * 0.7, r * 0.7, r * 0.7, -r * 0.7]} stroke="#1E293B" strokeWidth={0.9 / scale} />
        </Group>
      );
    }
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={obj.width}
          height={obj.depth}
          fill={obj.fillColor ?? "#94A3B8"}
          stroke={stroke}
          strokeWidth={sw}
        />
        <Line points={[-hw, -hd, hw, hd]} stroke="#1E293B" strokeWidth={0.9 / scale} />
        <Line points={[-hw, hd, hw, -hd]} stroke="#1E293B" strokeWidth={0.9 / scale} />
      </Group>
    );
  }

  if (obj.type === "stairs") {
    const steps = Math.max(4, obj.stepCount ?? 12);
    const treadW = obj.width / steps;
    const treads: number[] = [];
    for (let i = 1; i < steps; i++) {
      treads.push(-hw + i * treadW);
    }
    const fontSize = Math.max(10 / scale, 95);
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={obj.width}
          height={obj.depth}
          fill={obj.fillColor ?? "#F8FAFC"}
          stroke={stroke}
          strokeWidth={sw}
        />
        {treads.map((tx, idx) => (
          <Line
            key={idx}
            points={[tx, -hd, tx, hd]}
            stroke="#64748B"
            strokeWidth={0.9 / scale}
          />
        ))}
        {/* Direction arrow */}
        <Line
          points={[-hw * 0.75, 0, hw * 0.75, 0]}
          stroke={stroke}
          strokeWidth={1.3 / scale}
        />
        <Line
          points={[hw * 0.55, -hd * 0.25, hw * 0.75, 0, hw * 0.55, hd * 0.25]}
          stroke={stroke}
          strokeWidth={1.3 / scale}
        />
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
