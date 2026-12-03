"use client";

import { Circle, Group, Line } from "react-konva";
import type { FenceObject } from "@/types/objects";
import { fenceLocalPath, fencePosts, fenceSegments } from "@/lib/fences/geometry";
import { isGateStyle } from "@/lib/fences/catalog";

export function FenceNode({ object, scale, selected }: { object: FenceObject; scale: number; selected: boolean }) {
  const points = fenceLocalPath(object);
  const gate = isGateStyle(object.fenceStyle);
  const color = selected ? "#2563eb" : object.color;
  return <Group>
    <Line points={points.flatMap((p) => [p.x, p.y])} closed={object.closed} stroke={selected ? "#2563eb" : "#475569"} strokeWidth={Math.max(object.thicknessMm, 4 / scale)} hitStrokeWidth={Math.max(object.thicknessMm, 14 / scale)} dash={gate ? [7 / scale, 4 / scale] : undefined} />
    {!gate && <Line points={points.flatMap((p) => [p.x, p.y])} closed={object.closed} stroke={color} strokeWidth={Math.max(object.thicknessMm * 0.65, 2 / scale)} listening={false} />}
    {fencePosts(object).map((p, i) => <Circle key={i} x={p.x} y={p.y} radius={Math.max(object.thicknessMm * 0.65, 2.5 / scale)} fill={color} stroke="#475569" strokeWidth={0.7 / scale} listening={false} />)}
    {gate && fenceSegments(object).map(({ a, b, length, angle }, i) => {
      const count = object.fenceStyle === "driveway-gate" ? 2 : 1;
      return Array.from({ length: count }, (_, leaf) => {
        const origin = leaf ? b : a;
        const theta = angle + (leaf ? Math.PI : 0) + object.gateOpenAngle * Math.PI / 180 * (leaf ? -1 : 1);
        return <Line key={`${i}:${leaf}`} points={[origin.x, origin.y, origin.x + Math.cos(theta) * length / count, origin.y + Math.sin(theta) * length / count]} stroke={color} strokeWidth={Math.max(object.thicknessMm, 3 / scale)} />;
      });
    })}
  </Group>;
}
