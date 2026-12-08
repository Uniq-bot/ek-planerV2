"use client";

import { Group, Layer, Line, Text } from "react-konva";
import type { FloorOpeningObject } from "@/types/objects";

export function StairOpeningsLayer({ openings, scale }: {
  openings: FloorOpeningObject[];
  scale: number;
}) {
  const safeScale = Math.max(scale, 0.001);
  return <Layer listening={false}>
    {openings.map((opening) => {
      const points = opening.shape === "polygon" && opening.polygonPoints?.length
        ? opening.polygonPoints
        : [
          { x: -opening.width / 2, y: -opening.depth / 2 },
          { x: opening.width / 2, y: -opening.depth / 2 },
          { x: opening.width / 2, y: opening.depth / 2 },
          { x: -opening.width / 2, y: opening.depth / 2 },
        ];
      const left = Math.min(...points.map((point) => point.x));
      const top = Math.min(...points.map((point) => point.y));
      return <Group key={opening.id} x={opening.x} y={opening.y} rotation={opening.rotation}>
        <Line points={points.flatMap((point) => [point.x, point.y])} closed
          fill="rgba(219, 234, 254, 0.65)" stroke="#2563EB"
          strokeWidth={1.5 / safeScale} dash={[7 / safeScale, 4 / safeScale]} />
        <Text x={left} y={top - 17 / safeScale} text="STAIR OPENING · STAIRS DOWN"
          fontSize={11 / safeScale} fontStyle="bold" fill="#1D4ED8" />
      </Group>;
    })}
  </Layer>;
}
