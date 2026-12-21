"use client";

import { Arc, Circle, Group, Line, Rect } from "react-konva";
import { openingArcPlan } from "@/lib/geometry/openingArcPlan";
import type { OpeningObject, WallObject, Point2D } from "@/types/objects";
import { getOpeningStyleById, windowFrameColor } from "@/lib/openings/styles";

interface OpeningNodeProps {
  obj: OpeningObject;
  hostWall?: WallObject;
  scale: number;
  canvasBackground: string;
  isSelected: boolean;
}

export function OpeningNode({
  obj,
  hostWall,
  scale,
  canvasBackground,
  isSelected,
}: OpeningNodeProps) {
  const halfW = obj.width / 2;
  const halfD = obj.depth / 2;
  const style = getOpeningStyleById(obj.styleId);
  const strokeMain = obj.type === "window"
    ? windowFrameColor(obj.frameColor, style)
    : isSelected ? "#2563EB" : "#1E293B";
  const strokeW = 1.4 / scale;
  const thinW = 1 / scale;

  const curved = hostWall?.arcSagittaMm ? hostWall : undefined;
  const maskArc = curved && openingArcPlan(obj, curved, 4 / scale);
  const frameArc = curved && openingArcPlan(obj, curved);
  const flatten = (points: Point2D[]) => points.flatMap((point) => [point.x, point.y]);
  const band = (cut: { left: Point2D[]; right: Point2D[] }) => flatten([...cut.left, ...cut.right.toReversed()]);
  const cutMask = maskArc
    ? <Line points={band(maskArc)} closed fill={canvasBackground} />
    : <Rect x={-halfW} y={-halfD - 4 / scale} width={obj.width} height={obj.depth + 8 / scale} fill={canvasBackground} />;
  const jambStart = frameArc ? flatten([frameArc.left[0], frameArc.right[0]]) : [-halfW, -halfD, -halfW, halfD];
  const jambEnd = frameArc ? flatten([frameArc.left.at(-1)!, frameArc.right.at(-1)!]) : [halfW, -halfD, halfW, halfD];

  if (obj.type === "window") {
    return (
      <Group>
        {cutMask}
        {frameArc ? (
          <Line points={band(frameArc)} closed fill="#E0F2FE" stroke={strokeMain} strokeWidth={strokeW} />
        ) : style?.visual === "round" ? (
          <Circle x={0} y={0} radius={Math.min(obj.width, obj.depth) * 0.48} fill="#E0F2FE" stroke={strokeMain} strokeWidth={strokeW} />
        ) : (
          <Rect x={-halfW} y={-halfD} width={obj.width} height={obj.depth} fill="#E0F2FE" stroke={strokeMain} strokeWidth={strokeW} />
        )}
        {!frameArc && style?.visual !== "round" && Array.from({ length: Math.max(0, (style?.gridColumns ?? 2) - 1) }, (_, index) => {
          const x = -halfW + obj.width * ((index + 1) / (style?.gridColumns ?? 2));
          return <Line key={`v-${index}`} points={[x, -halfD, x, halfD]} stroke={strokeMain} strokeWidth={thinW} />;
        })}
        {!frameArc && style?.visual !== "round" && obj.depth * scale >= 8 && Array.from({ length: Math.max(0, (style?.gridRows ?? 2) - 1) }, (_, index) => {
          const y = -halfD + obj.depth * ((index + 1) / (style?.gridRows ?? 2));
          return <Line key={`h-${index}`} points={[-halfW, y, halfW, y]} stroke={strokeMain} strokeWidth={thinW} />;
        })}
      </Group>
    );
  }

  if (obj.type === "sliding-door") {
    const panelW = obj.width * 0.54;
    return (
      <Group>
        {cutMask}
        {/* Jamb end caps */}
        <Line points={jambStart} stroke={strokeMain} strokeWidth={strokeW} />
        <Line points={jambEnd} stroke={strokeMain} strokeWidth={strokeW} />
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
        {cutMask}
        <Line
          points={frameArc ? flatten(frameArc.left) : [-halfW, -halfD, halfW, -halfD]}
          stroke={strokeMain}
          strokeWidth={thinW}
          dash={[4 / scale, 4 / scale]}
        />
        <Line
          points={frameArc ? flatten(frameArc.right) : [-halfW, halfD, halfW, halfD]}
          stroke={strokeMain}
          strokeWidth={thinW}
          dash={[4 / scale, 4 / scale]}
        />
        <Line points={jambStart} stroke={strokeMain} strokeWidth={strokeW} />
        <Line points={jambEnd} stroke={strokeMain} strokeWidth={strokeW} />
      </Group>
    );
  }

  // Standard hinged door with quarter-circle swing arc
  const swing = obj.doorSwing;
  const isRightHinge = swing === "right-in" || swing === "right-out";
  const isOutward = swing === "left-out" || swing === "right-out";

  const hingeSide = frameArc && (isOutward ? frameArc.left : frameArc.right);
  const arcHinge = hingeSide && (isRightHinge ? hingeSide.at(-1) : hingeSide[0]);
  const hingeX = arcHinge ? arcHinge.x : isRightHinge ? halfW : -halfW;
  const hingeY = arcHinge ? arcHinge.y : isOutward ? -halfD : halfD;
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
      {cutMask}
      {/* Invisible hit region spanning swing zone */}
      <Rect
        x={-halfW}
        y={isOutward ? -halfD - obj.width : -halfD}
        width={obj.width}
        height={obj.depth + obj.width}
        fill="transparent"
      />
      {/* Jambs */}
      <Line points={jambStart} stroke={strokeMain} strokeWidth={strokeW} />
      <Line points={jambEnd} stroke={strokeMain} strokeWidth={strokeW} />
      {obj.depth * scale >= 15 && style?.visual.startsWith("panels-") && Array.from({ length: Number(style.visual.slice(-1)) / 2 }, (_, index) => {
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
