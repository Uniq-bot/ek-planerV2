"use client";

import { useEffect, useState } from "react";
import { Group, Line, Text } from "react-konva";
import type { RoofObject, TerraceObject } from "@/types/objects";
import { exteriorLocalOutline, roofLocalCutout, terraceHasRailing } from "@/lib/geometry/exterior";
import { polygonAreaMm2 } from "@/lib/geometry/math";
import { formatPlotArea } from "@/lib/measurements/referenceScale";
import { useProjectStore } from "@/store/projectStore";
import { getFloorTextureById } from "@/lib/floorTextures/catalog";

export function ExteriorNode({ obj, scale, isSelected }: { obj: RoofObject | TerraceObject; scale: number; isSelected: boolean }) {
  const unit = useProjectStore(s => s.project.settings.unit);
  const floorElevation = useProjectStore((s) => s.project.floors.find((f) => f.id === (obj.floorId ?? s.project.activeFloorId))?.elevationMm ?? 0);
  const points = exteriorLocalOutline(obj);
  const texture = getFloorTextureById(obj.type === "terrace" ? obj.floorTextureId : undefined);
  const [loaded, setLoaded] = useState<{ id: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!texture) return;
    const image = new window.Image();
    image.onload = () => setLoaded({ id: texture.id, image });
    image.src = texture.previewUrl;
    return () => { image.onload = null; };
  }, [texture]);
  const image = texture?.id === loaded?.id ? loaded?.image : undefined;
  const sw = 1.4 / scale;
  return <Group>
    <Line points={points.flatMap((p) => [p.x, p.y])} closed
      fill={image ? undefined : obj.color} fillPatternImage={image} fillPatternRepeat="repeat"
      fillPatternScale={{ x: 2.6, y: 2.6 }} opacity={obj.type === "roof" ? 0.25 : 0.72}
      stroke={isSelected ? "#2563eb" : obj.type === "roof" ? "#9a654f" : "#78716c"}
      strokeWidth={sw} dash={obj.type === "roof" ? [8 / scale, 4 / scale] : undefined} />
    {obj.type === "roof" && obj.cutout && (
      <Line points={roofLocalCutout(obj).flatMap(p => [p.x,p.y])} closed listening={false}
        stroke="#9a654f" strokeWidth={sw} dash={[4 / scale, 3 / scale]} />
    )}
    {obj.type === "terrace" && obj.surfaceType !== "slab" && points.map((a, index) => {
      const b = points[(index + 1) % points.length];
      return <Group key={index}>
        {terraceHasRailing(obj, floorElevation) && obj.railingEdges[index] && <Line points={[a.x, a.y, b.x, b.y]} stroke={obj.railingColor} strokeWidth={3 / scale} opacity={0.8} listening={false} />}
        {isSelected && <Text x={(a.x + b.x) / 2 - 8 / scale} y={(a.y + b.y) / 2 - 18 / scale}
          text={String(index + 1)} fontSize={11 / scale} fill="#2563eb" listening={false} />}
      </Group>;
    })}
    {isSelected && obj.width * scale >= 70 && obj.depth * scale >= 20 && <Text x={-obj.width / 2} y={-7 / scale} width={obj.width} align="center"
      text={`${obj.name} · ${formatPlotArea(polygonAreaMm2(points), unit)}`} wrap="none" ellipsis
      fontSize={11 / scale} fontStyle="600" fill="#1d4ed8" listening={false} />}
  </Group>;
}
