"use client";

import { Circle, Group, Line, Rect, Text } from "react-konva";
import type { FurnitureObject } from "@/types/objects";

interface FurnitureNodeProps {
  obj: FurnitureObject;
  scale: number;
  isSelected: boolean;
}

export function FurnitureNode({ obj, scale, isSelected }: FurnitureNodeProps) {
  const w = obj.width;
  const d = obj.depth;
  const hw = w / 2;
  const hd = d / 2;
  const stroke = isSelected ? "#2563EB" : "#526174";
  const sw = (isSelected ? 1.8 : 1) / scale;
  const thinSw = 0.9 / scale;
  const radius = obj.shape === "rounded" ? Math.min(w, d) * 0.12 : 0;

  if (obj.shape === "circle") {
    const r = Math.min(hw, hd);
    return (
      <Group>
        <Circle
          x={0}
          y={0}
          radius={r}
          fill={obj.color}
          stroke={stroke}
          strokeWidth={sw}
        />
        <Circle
          x={0}
          y={0}
          radius={r * 0.82}
          stroke="#94A3B8"
          strokeWidth={thinSw}
          listening={false}
        />
      </Group>
    );
  }

  if (obj.type === "sofa") {
    const armW = Math.min(w * 0.12, 220);
    const backH = Math.min(d * 0.24, 220);
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={w}
          height={d}
          fill={obj.color}
          stroke={stroke}
          strokeWidth={sw}
          cornerRadius={radius}
        />
        {/* Backrest */}
        <Rect
          x={-hw + armW * 0.4}
          y={-hd + 20}
          width={w - armW * 0.8}
          height={backH}
          fill="#F8FAFC"
          stroke={stroke}
          strokeWidth={thinSw}
          cornerRadius={radius * 0.6}
        />
        {/* Left & right armrests */}
        <Rect
          x={-hw}
          y={-hd}
          width={armW}
          height={d}
          fill="#F1F5F9"
          stroke={stroke}
          strokeWidth={thinSw}
          cornerRadius={radius * 0.6}
        />
        <Rect
          x={hw - armW}
          y={-hd}
          width={armW}
          height={d}
          fill="#F1F5F9"
          stroke={stroke}
          strokeWidth={thinSw}
          cornerRadius={radius * 0.6}
        />
        {/* Cushion divider */}
        <Line points={[0, -hd + backH + 20, 0, hd]} stroke="#94A3B8" strokeWidth={thinSw} />
      </Group>
    );
  }

  if (obj.type === "bed") {
    const pillowW = w * 0.36;
    const pillowD = d * 0.18;
    const headboardD = Math.min(d * 0.08, 130);
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={w}
          height={d}
          fill={obj.color}
          stroke={stroke}
          strokeWidth={sw}
          cornerRadius={40}
        />
        {/* Headboard */}
        <Rect
          x={-hw}
          y={-hd}
          width={w}
          height={headboardD}
          fill="#CBD5E1"
          stroke={stroke}
          strokeWidth={thinSw}
        />
        {/* Pillows */}
        <Rect
          x={-hw + w * 0.1}
          y={-hd + headboardD + d * 0.04}
          width={pillowW}
          height={pillowD}
          fill="#FFFFFF"
          stroke="#64748B"
          strokeWidth={thinSw}
          cornerRadius={40}
        />
        <Rect
          x={hw - w * 0.1 - pillowW}
          y={-hd + headboardD + d * 0.04}
          width={pillowW}
          height={pillowD}
          fill="#FFFFFF"
          stroke="#64748B"
          strokeWidth={thinSw}
          cornerRadius={40}
        />
        {/* Blanket fold */}
        <Line
          points={[-hw, -hd + d * 0.42, hw, -hd + d * 0.42]}
          stroke="#64748B"
          strokeWidth={thinSw}
        />
        <Rect
          x={-hw + 15}
          y={-hd + d * 0.42}
          width={w - 30}
          height={d * 0.56}
          fill="#E2E8F0"
          opacity={0.45}
          listening={false}
        />
      </Group>
    );
  }

  if (obj.type === "chair") {
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={w}
          height={d}
          fill={obj.color}
          stroke={stroke}
          strokeWidth={sw}
          cornerRadius={radius || 60}
        />
        <Rect
          x={-hw + w * 0.1}
          y={-hd}
          width={w * 0.8}
          height={d * 0.24}
          fill="#CBD5E1"
          stroke={stroke}
          strokeWidth={thinSw}
          cornerRadius={40}
        />
      </Group>
    );
  }

  if (obj.type === "wardrobe") {
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={w}
          height={d}
          fill={obj.color}
          stroke={stroke}
          strokeWidth={sw}
        />
        <Line points={[0, -hd, 0, hd]} stroke="#64748B" strokeWidth={thinSw} />
        <Line
          points={[-hw, -hd, 0, hd, hw, -hd]}
          stroke="#94A3B8"
          strokeWidth={thinSw}
          dash={[5 / scale, 4 / scale]}
        />
      </Group>
    );
  }

  if (obj.type === "kitchen") {
    const sinkW = Math.min(w * 0.25, 550);
    const sinkD = d * 0.68;
    const stoveR = Math.min(w, d) * 0.12;
    return (
      <Group>
        <Rect
          x={-hw}
          y={-hd}
          width={w}
          height={d}
          fill={obj.color}
          stroke={stroke}
          strokeWidth={sw}
        />
        {/* Sink basin */}
        <Rect
          x={-hw + w * 0.12}
          y={-sinkD / 2}
          width={sinkW}
          height={sinkD}
          fill="#FFFFFF"
          stroke="#475569"
          strokeWidth={thinSw}
          cornerRadius={40}
        />
        {/* Cooktop zone + 4 burners */}
        <Rect
          x={hw - w * 0.36}
          y={-sinkD / 2}
          width={Math.min(w * 0.26, 600)}
          height={sinkD}
          fill="#E2E8F0"
          stroke="#475569"
          strokeWidth={thinSw}
        />
        <Circle x={hw - w * 0.28} y={-d * 0.16} radius={stoveR} stroke="#334155" strokeWidth={thinSw} />
        <Circle x={hw - w * 0.18} y={-d * 0.16} radius={stoveR} stroke="#334155" strokeWidth={thinSw} />
        <Circle x={hw - w * 0.28} y={d * 0.16} radius={stoveR} stroke="#334155" strokeWidth={thinSw} />
        <Circle x={hw - w * 0.18} y={d * 0.16} radius={stoveR} stroke="#334155" strokeWidth={thinSw} />
      </Group>
    );
  }

  // Default Table / L-Shape
  const fontSize = 10 / Math.max(scale, 0.01);
  return (
    <Group>
      <Rect
        x={-hw}
        y={-hd}
        width={w}
        height={d}
        fill={obj.color}
        stroke={stroke}
        strokeWidth={sw}
        cornerRadius={radius}
      />
      {isSelected && w * scale >= 56 && d * scale >= 20 && (
        <Text
          x={-hw + 4 / scale}
          y={-fontSize / 2}
          width={w - 8 / scale}
          align="center"
          wrap="none"
          ellipsis
          text={obj.name}
          fontSize={fontSize}
          fill="#1E293B"
          stroke="white"
          strokeWidth={2 / scale}
          fillAfterStrokeEnabled
          listening={false}
        />
      )}
    </Group>
  );
}
