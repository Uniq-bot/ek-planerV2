"use client";

import { Arc, Circle, Group, Line, Rect } from "react-konva";
import type { OpeningObject } from "@/types/objects";
import { getOpeningStyleById } from "@/lib/openings/styles";

interface OpeningNodeProps {
  obj: OpeningObject;
  scale: number;
  canvasBackground: string;
  isSelected: boolean;
}

export function OpeningNode({
  obj,
  scale,
  canvasBackground,
  isSelected,
}: OpeningNodeProps) {
  const halfW = obj.width / 2;
  const halfD = obj.depth / 2;
  const strokeMain = isSelected ? "#2563EB" : "#1E293B";
  const strokeW = 1.4 / scale;
  const thinW = 1 / scale;
  const style = getOpeningStyleById(obj.styleId);

  // Mask cut into host wall
  const maskFill = canvasBackground;

  if (obj.type === "window") {
    return (
      <Group>
        <Rect
          x={-halfW}
          y={-halfD - 4 / scale}
          width={obj.width}
          height={obj.depth + 8 / scale}
          fill={maskFill}
        />
        {style?.visual === "round" ? (
          <Circle x={0} y={0} radius={Math.min(obj.width, obj.depth) * 0.48} fill="#E0F2FE" stroke={strokeMain} strokeWidth={strokeW} />
        ) : (
          <Rect x={-halfW} y={-halfD} width={obj.width} height={obj.depth} fill="#E0F2FE" stroke={strokeMain} strokeWidth={strokeW} />
        )}
        {Array.from({ length: Math.max(0, (style?.gridColumns ?? 2) - 1) }, (_, index) => {
          const x = -halfW + obj.width * ((index + 1) / (style?.gridColumns ?? 2));
          return <Line key={`v-${index}`} points={[x, -halfD, x, halfD]} stroke={isSelected ? "#2563EB" : "#0284C7"} strokeWidth={thinW} />;
        })}
        {Array.from({ length: Math.max(0, (style?.gridRows ?? 2) - 1) }, (_, index) => {
          const y = -halfD + obj.depth * ((index + 1) / (style?.gridRows ?? 2));
          return <Line key={`h-${index}`} points={[-halfW, y, halfW, y]} stroke={isSelected ? "#2563EB" : "#0284C7"} strokeWidth={thinW} />;
        })}
      </Group>
    );
  }

  if (obj.type === "sliding-door") {
    const panelW = obj.width * 0.54;
    return (
      <Group>
        <Rect
          x={-halfW}
          y={-halfD - 4 / scale}
          width={obj.width}
          height={obj.depth + 8 / scale}
          fill={maskFill}
        />
        {/* Jamb end caps */}
        <Line points={[-halfW, -halfD, -halfW, halfD]} stroke={strokeMain} strokeWidth={strokeW} />
        <Line points={[halfW, -halfD, halfW, halfD]} stroke={strokeMain} strokeWidth={strokeW} />
        {/* Overlapping sliding leaves */}
        <Rect
          x={-halfW}
          y={-obj.depth * 0.22}
          width={panelW}
          height={obj.depth * 0.22}
          fill="#BAE6FD"
          stroke={strokeMain}
          strokeWidth={thinW}
        />
        <Rect
          x={halfW - panelW}
          y={0}
          width={panelW}
          height={obj.depth * 0.22}
          fill="#BAE6FD"
          stroke={strokeMain}
          strokeWidth={thinW}
        />
      </Group>
    );
  }

  if (obj.type === "opening") {
    return (
      <Group>
        <Rect
          x={-halfW}
          y={-halfD - 4 / scale}
          width={obj.width}
          height={obj.depth + 8 / scale}
          fill={maskFill}
        />
        <Line
          points={[-halfW, -halfD, halfW, -halfD]}
          stroke={strokeMain}
          strokeWidth={thinW}
          dash={[4 / scale, 4 / scale]}
        />
        <Line
          points={[-halfW, halfD, halfW, halfD]}
          stroke={strokeMain}
          strokeWidth={thinW}
          dash={[4 / scale, 4 / scale]}
        />
        <Line points={[-halfW, -halfD, -halfW, halfD]} stroke={strokeMain} strokeWidth={strokeW} />
        <Line points={[halfW, -halfD, halfW, halfD]} stroke={strokeMain} strokeWidth={strokeW} />
      </Group>
    );
  }

  // Standard hinged door with quarter-circle swing arc
  const swing = obj.doorSwing;
  const isRightHinge = swing === "right-in" || swing === "right-out";
  const isOutward = swing === "left-out" || swing === "right-out";

  const hingeX = isRightHinge ? halfW : -halfW;
  const hingeY = isOutward ? -halfD : halfD;
  const leafTipY = isOutward ? hingeY - obj.width : hingeY + obj.width;

  // Compute Konva Arc rotation + angle so arc sweeps cleanly between closed wall edge and open leaf
  let arcRotation = 0;
  if (!isRightHinge && !isOutward) {
    // left-in: hinge (-halfW, +halfD), leaf goes down (+90°), closed wall goes right (0°)
    arcRotation = 0;
  } else if (isRightHinge && !isOutward) {
    // right-in: hinge (+halfW, +halfD), closed wall goes left (180°), leaf goes down (90°)
    arcRotation = 90;
  } else if (!isRightHinge && isOutward) {
    // left-out: hinge (-halfW, -halfD), leaf goes up (270°), closed wall goes right (0° / 360°)
    arcRotation = 270;
  } else {
    // right-out: hinge (+halfW, -halfD), closed wall goes left (180°), leaf goes up (270°)
    arcRotation = 180;
  }

  return (
    <Group>
      {/* Wall cut mask */}
      <Rect
        x={-halfW}
        y={-halfD - 4 / scale}
        width={obj.width}
        height={obj.depth + 8 / scale}
        fill={maskFill}
      />
      {/* Invisible hit region spanning swing zone */}
      <Rect
        x={-halfW}
        y={isOutward ? -halfD - obj.width : -halfD}
        width={obj.width}
        height={obj.depth + obj.width}
        fill="transparent"
      />
      {/* Jambs */}
      <Line points={[-halfW, -halfD, -halfW, halfD]} stroke={strokeMain} strokeWidth={strokeW} />
      <Line points={[halfW, -halfD, halfW, halfD]} stroke={strokeMain} strokeWidth={strokeW} />
      {style?.visual.startsWith("panels-") && Array.from({ length: Number(style.visual.slice(-1)) / 2 }, (_, index) => {
        const count = Number(style.visual.slice(-1)) / 2;
        const panelHeight = obj.depth * 0.65 / count;
        const panelY = -obj.depth / 2 + obj.depth * 0.15 + panelHeight * (index + 0.5);
        return <Rect key={`panel-${index}`} x={-halfW * 0.6} y={panelY - panelHeight * 0.35} width={obj.width * 0.6} height={panelHeight * 0.7} stroke="#8B6847" strokeWidth={thinW} cornerRadius={2 / scale} />;
      })}
      {/* Door swing arc */}
      <Arc
        x={hingeX}
        y={hingeY}
        innerRadius={obj.width}
        outerRadius={obj.width}
        angle={90}
        rotation={arcRotation}
        stroke={isSelected ? "#2563EB" : "#64748B"}
        strokeWidth={thinW}
        dash={[5 / scale, 4 / scale]}
      />
      {/* Door leaf */}
      <Line
        points={[hingeX, hingeY, hingeX, leafTipY]}
        stroke={strokeMain}
        strokeWidth={strokeW * 1.4}
      />
    </Group>
  );
}
