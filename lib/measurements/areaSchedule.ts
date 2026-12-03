import { isRoomObject, isWallObject } from "@/types/objects";
import type { ProjectData, ProjectFloor } from "@/types/project";
import { isSimplePolygon, polygonsOverlap, roomFootprint } from "@/lib/geometry/floorOpening";
import { polygonAreaMm2 } from "@/lib/geometry/math";
import { detectClosedWallLoops, isPointInsidePolygon } from "@/lib/geometry/wallJoins";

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
}

export function getFloorAreaSchedule(project: ProjectData, floor: ProjectFloor): FloorAreaSchedule {
  const objects = project.objects.filter((object) => (object.floorId ?? project.activeFloorId) === floor.id);
  const walls = objects.filter(isWallObject).filter((wall) => wall.width > 0 && wall.depth > 0);
  const rooms = objects.filter(isRoomObject).filter((room) => !room.manualFloor && room.width > 0 && room.depth > 0);
  const roomLabels = objects.filter((object) => object.type === "text" && object.layerId === "imported-labels");
  const loops = detectClosedWallLoops(walls)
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
    const nearest = [...rooms, ...roomLabels].filter((candidate) =>
      !usedNames.has(candidate.id) &&
      candidate.name.trim() &&
      isPointInsidePolygon(candidate, loop.innerPolygon)
    ).sort((a, b) =>
      Number(a.type !== "room") - Number(b.type !== "room") ||
      Math.hypot(a.x - loop.centroid.x, a.y - loop.centroid.y) -
      Math.hypot(b.x - loop.centroid.x, b.y - loop.centroid.y)
    )[0];
    if (nearest) usedNames.add(nearest.id);
    return { id: loop.id, name: nearest?.name.trim() || `Enclosed area ${index + 1}`, areaMm2: loop.areaMm2 };
  });

  const outlines = rooms.flatMap((room): RoomAreaRow[] => {
    if (usedNames.has(room.id) || unique.some((loop) => isPointInsidePolygon(room, loop.innerPolygon))) return [];
    const polygon = roomFootprint(room);
    if (!isSimplePolygon(polygon)) return [];
    const areaMm2 = polygonAreaMm2(polygon);
    return Number.isFinite(areaMm2) && areaMm2 > 0 ? [{ id: room.id, name: room.name, areaMm2 }] : [];
  });
  return { floor, enclosed, outlines, netMm2: enclosed.reduce((total, row) => total + row.areaMm2, 0) };
}
