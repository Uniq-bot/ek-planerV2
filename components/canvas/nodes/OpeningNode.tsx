"use client";

import { Arc, Group, Line, Rect } from "react-konva";
import type { OpeningObject } from "@/types/objects";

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
        <Rect
          x={-halfW}
          y={-halfD}
          width={obj.width}
          height={obj.depth}
          fill="#E0F2FE"
          stroke={strokeMain}
          strokeWidth={strokeW}
        />
        {/* Double glazing center bars */}
        <Line
          points={[-halfW, -obj.depth * 0.14, halfW, -obj.depth * 0.14]}
          stroke={isSelected ? "#2563EB" : "#0284C7"}
          strokeWidth={thinW}
        />
        <Line
          points={[-halfW, obj.depth * 0.14, halfW, obj.depth * 0.14]}
          stroke={isSelected ? "#2563EB" : "#0284C7"}
          strokeWidth={thinW}
        />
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
