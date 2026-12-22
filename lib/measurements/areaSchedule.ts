import clipping from "polygon-clipping";
import { clipPolygon, openRing } from "@/lib/geometry/floorFit";
import { isFloorOpeningObject, isRoomObject, isWallObject } from "@/types/objects";
import type { ProjectData, ProjectFloor } from "@/types/project";
import { floorOpeningPolygon, isSimplePolygon, polygonsOverlap, roomFootprint } from "@/lib/geometry/floorOpening";
import { polygonAreaMm2 } from "@/lib/geometry/math";
import { computeWallTopology, isPointInsidePolygon } from "@/lib/geometry/wallJoins";

export interface RoomAreaRow {
  id: string;
  name: string;
  areaMm2: number;
}

export interface FloorAreaSchedule {
  floor: ProjectFloor;
  enclosed: RoomAreaRow[];
  outlines: RoomAreaRow[];
  netMm2: number;
  clearMm2: number | null;
}

export function getFloorAreaSchedule(project: ProjectData, floor: ProjectFloor): FloorAreaSchedule {
  const objects = project.objects.filter((object) => (object.floorId ?? project.activeFloorId) === floor.id);
  const walls = objects.filter(isWallObject).filter((wall) => wall.width > 0 && wall.depth > 0);
  const rooms = objects.filter(isRoomObject).filter((room) => !room.manualFloor && room.width > 0 && room.depth > 0);
  const roomLabels = objects.filter((object) => object.type === "text" && object.layerId === "imported-labels");
  const topology = computeWallTopology(walls);
  const loops = topology.loops
    .filter((loop) => isSimplePolygon(loop.innerPolygon) && Number.isFinite(loop.areaMm2))
    .sort((a, b) => a.areaMm2 - b.areaMm2 || a.id.localeCompare(b.id));
  const unique: typeof loops = [];
  for (const loop of loops) {
    // Prefer separate enclosed regions over a combined loop that overlaps them.
    if (!unique.some((other) => polygonsOverlap(loop.innerPolygon, other.innerPolygon))) unique.push(loop);
  }
  unique.sort((a, b) => a.centroid.y - b.centroid.y || a.centroid.x - b.centroid.x);

  const usedNames = new Set<string>();
  const enclosed = unique.map((loop, index): RoomAreaRow => {
    const candidates = [...rooms, ...roomLabels].filter((candidate) =>
      !usedNames.has(candidate.id) &&
      candidate.name.trim() &&
      isPointInsidePolygon(candidate, loop.innerPolygon)
    ).sort((a, b) =>
      Number(a.type !== "room") - Number(b.type !== "room") ||
      Math.hypot(a.x - loop.centroid.x, a.y - loop.centroid.y) -
      Math.hypot(b.x - loop.centroid.x, b.y - loop.centroid.y)
    );
    const zones = candidates.filter(isRoomObject);
    const labels = zones.length ? zones : candidates.slice(0, 1);
    labels.forEach(item => usedNames.add(item.id));
    const name = [...new Set(labels.map(item => item.name.trim()))].join(" / ");
    return { id: loop.id, name: name || `Enclosed area ${index + 1}`, areaMm2: loop.areaMm2 };
  });

  const outlines = rooms.flatMap((room): RoomAreaRow[] => {
    if (usedNames.has(room.id) || unique.some((loop) => isPointInsidePolygon(room, loop.innerPolygon))) return [];
    const polygon = roomFootprint(room);
    if (!isSimplePolygon(polygon)) return [];
    const areaMm2 = polygonAreaMm2(polygon);
    return Number.isFinite(areaMm2) && areaMm2 > 0 ? [{ id: room.id, name: room.name, areaMm2 }] : [];
  });
  const netMm2 = enclosed.reduce((total, row) => total + row.areaMm2, 0);
  // A wall that ends inside an open space is absent from the loop boundary.
  // Subtract only those remaining strips and floor voids, once even if overlapping.
  const boundary = new Set(unique.flatMap(loop => loop.wallInteriorSides.map(side => side.subId)));
  const cuts = objects.filter(isFloorOpeningObject).filter(o => o.surface !== "ceiling")
    .map(floorOpeningPolygon).filter(isSimplePolygon);
  for (const wall of walls) {
    if (wall.elevationMm > 0 || wall.elevationMm + wall.height <= 0) continue;
    for (const part of topology.renderByWallId.get(wall.id)?.subSegments ?? []) {
      if (!boundary.has(part.subId) && isSimplePolygon(part.polyPoints)) cuts.push(part.polyPoints);
    }
  }
  let clearMm2: number | null = netMm2;
  if (cuts.length && unique.length) {
    try {
      const pieces = clipping.difference(unique.map(loop => clipPolygon(loop.innerPolygon)), ...cuts.map(clipPolygon));
      clearMm2 = pieces.reduce((sum, polygon) => sum + polygon.reduce((area, ring, i) =>
        area + (i ? -1 : 1) * polygonAreaMm2(openRing(ring)), 0), 0);
    } catch {
      // Keep the wall-face measurement available if imported cuts cannot be clipped.
      clearMm2 = null;
    }
  }
  return { floor, enclosed, outlines, netMm2, clearMm2 };
}
