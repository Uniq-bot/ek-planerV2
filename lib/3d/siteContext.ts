import { createStructureBox } from "@/lib/geometry/objectFactory";
import type { ProjectData } from "@/types/project";
import type { SceneBounds } from "./sceneModel";

export type SiteSide = "north" | "east" | "south" | "west";

export function createNeighborBuilding(project: ProjectData, bounds: SceneBounds, side: SiteSide, heightM: number) {
  const ground = [...project.floors].filter(floor => floor.elevationMm >= 0).sort((a, b) => a.elevationMm - b.elevationMm)[0]
    ?? project.floors[0];
  const width = 8000, depth = 9000, gap = 2200;
  const middleX = (bounds.minX + bounds.maxX) * 500;
  const middleY = -(bounds.minZ + bounds.maxZ) * 500;
  const west = bounds.minX * 1000, east = bounds.maxX * 1000;
  const north = -bounds.maxZ * 1000, south = -bounds.minZ * 1000;
  const x = Math.round(side === "west" ? west - gap - width / 2 : side === "east" ? east + gap + width / 2 : middleX);
  const y = Math.round(side === "north" ? north - gap - depth / 2 : side === "south" ? south + gap + depth / 2 : middleY);
  const block = createStructureBox("rectangle", {x: x-width/2, y: y-depth/2}, {x: x+width/2, y: y+depth/2});
  const next = project.objects.filter(object => object.type === "rectangle" && object.siteContext).length + 1;
  return {
    ...block, siteContext: true, name: "Neighbor building " + next,
    floorId: ground?.id ?? project.activeFloorId,
    height: Math.round(Math.max(1, Math.min(100, heightM)) * 1000),
    layerId: project.layers.find(layer => layer.id === "landscape" && layer.visible && !layer.locked)?.id ?? "walls",
    fillColor: "#9CA8AC", strokeColor: "#65777F",
  };
}
