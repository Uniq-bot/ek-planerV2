"use client";

import { Circle, Group, Line, Text } from "react-konva";
import type { PlotObject } from "@/types/objects";
import type { MeasurementUnit } from "@/types/project";
import { pointInPolygon, signedPolygonArea } from "@/lib/geometry/floorOpening";
import { plotMeasurements } from "@/lib/geometry/plot";
import { formatPlotArea } from "@/lib/measurements/referenceScale";
import { formatWallDimension, uprightDimensionAngle } from "@/lib/measurements/wallDimensions";

export function PlotNode({ plot, scale, unit, selected }: {
  plot: PlotObject; scale: number; unit: MeasurementUnit; selected: boolean;
}) {
  const { points, sides, areaMm2, perimeterMm } = plotMeasurements(plot);
  const coords = points.flatMap(p => [p.x, p.y]);
  const color = selected ? "#1d4ed8" : "#0f766e";
  const outward = Math.sign(signedPolygonArea(points));
  const area = `${formatPlotArea(areaMm2, unit)}\nP ${formatWallDimension(perimeterMm, unit)}`;
  return <Group>
    {/* Only the boundary catches clicks, so rooms and furniture inside remain accessible. */}
    <Line points={coords} closed fill={selected ? "#2563eb12" : "#0d948809"} listening={false} />
    <Line points={coords} closed stroke={color} strokeWidth={(selected ? 2.3 : 1.8) / scale}
      lineJoin="round" hitStrokeWidth={14 / scale} />
    {points.map((p, i) => {
      const q = points[(i + 1) % points.length];
      const length = sides[i];
      const label = (selected ? `${i + 1} · ` : "") + formatWallDimension(length, unit);
      const width = label.length * 7 + 6;
      const offset = outward * 14 / scale / length;
      const angle = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
      return <Group key={i} listening={false}>
        {selected && <Circle {...p} radius={3 / scale} fill="white" stroke={color} strokeWidth={1.5 / scale} />}
        {length * scale >= width && <Text
          x={(p.x + q.x) / 2 + (q.y - p.y) * offset}
          y={(p.y + q.y) / 2 - (q.x - p.x) * offset}
          rotation={uprightDimensionAngle(angle + plot.rotation) - plot.rotation}
          width={width / scale} offsetX={width / 2 / scale} offsetY={5.5 / scale}
          fontSize={11 / scale} fontStyle="600" align="center" text={label} wrap="none"
          fill={color} stroke="white" strokeWidth={3 / scale} fillAfterStrokeEnabled />}
      </Group>;
    })}
    {selected && plot.width * scale > 100 && plot.depth * scale > 42 &&
      pointInPolygon({ x: 0, y: 0 }, points) &&
      <Text width={160 / scale} offsetX={80 / scale} offsetY={15 / scale} lineHeight={1.25} rotation={-plot.rotation}
        fontSize={12 / scale} fontStyle="600" text={area} align="center" fill={color}
        stroke="white" strokeWidth={4 / scale} fillAfterStrokeEnabled listening={false} />}
  </Group>;
}
