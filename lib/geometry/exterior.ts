import { type PlanObject, type Point2D, type RoofObject, type RoofStyle, type TerraceObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { rectanglePolygon } from "./floorOpening";
import { rotatePoint } from "./math";

export const ROOF_STYLES: { id: RoofStyle; name: string; description: string; finish: RoofObject["finish"]; color: string }[] = [
  { id: "hip", name: "Hip", description: "Slopes on every side", finish: "tiles", color: "#9b4b35" },
  { id: "gable", name: "Gable", description: "Two slopes, upright ends", finish: "tiles", color: "#9b4b35" },
  { id: "shed", name: "Shed", description: "A single pitched slope", finish: "metal", color: "#52616b" },
  { id: "flat-concrete", name: "Flat concrete", description: "Solid concrete slab", finish: "concrete", color: "#b5b4ad" },
  { id: "timber-deck", name: "Timber deck", description: "Flat timber boards", finish: "timber", color: "#93704c" },
  { id: "metal-sheet", name: "Metal sheet", description: "Pitched metal panels", finish: "metal", color: "#596773" },
  { id: "pergola", name: "Pergola", description: "Open timber slats", finish: "timber", color: "#94714e" },
];

export function exteriorLocalOutline(object: RoofObject | TerraceObject): Point2D[] {
  return object.outline.map((point) => ({
    x: point.x * object.width * (object.flippedX ? -1 : 1),
    y: point.y * object.depth * (object.flippedY ? -1 : 1),
  }));
}

export function exteriorWorldOutline(object: RoofObject | TerraceObject): Point2D[] {
  return exteriorLocalOutline(object).map((point) => rotatePoint(
    { x: object.x + point.x, y: object.y + point.y }, object.rotation, object
  ));
}

/** Returns a centered frame and normalized outline without changing the world footprint. */
export function exteriorOutlineFrame(points: Point2D[]) {
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const width = maxX - minX;
  const depth = maxY - minY;
  const x = (minX + maxX) / 2;
  const y = (minY + maxY) / 2;
  return { x, y, width, depth, rotation: 0, flippedX: false, flippedY: false,
    outline: points.map((point) => ({ x: (point.x - x) / width, y: (point.y - y) / depth })) };
}

export function exteriorBoxPoints(a: Point2D, b: Point2D): Point2D[] {
  return rectanglePolygon((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(a.x - b.x), Math.abs(a.y - b.y), 0);
}

/** Auto roofs sit above the whole building, independently of the floor currently being edited. */
export function buildingTopElevation(objects: PlanObject[], floors: ProjectFloor[], activeFloorId: string): number {
  const tops = objects.flatMap((object) => {
    if (object.type !== "wall" && (object.type !== "room" || object.manualFloor)) return [];
    const floor = floors.find((candidate) => candidate.id === (object.floorId ?? activeFloorId));
    if (!floor) return [];
    return [floor.elevationMm + object.elevationMm + (object.type === "wall" ? object.height : floor.defaultCeilingHeightMm) + floor.ceilingThicknessMm];
  });
  // A slab-only upper floor is already the top of the building.
  tops.push(...floors.filter((floor) => floor.slabSourceFloorId).map((floor) => floor.elevationMm));
  const active = floors.find((floor) => floor.id === activeFloorId) ?? floors[0];
  return tops.length ? Math.max(...tops) : (active?.elevationMm ?? 0) + (active?.defaultCeilingHeightMm ?? 2700);
}

export function exteriorBaseElevation(object: RoofObject | TerraceObject, objects: PlanObject[], floors: ProjectFloor[], activeFloorId: string): number {
  if (object.type === "roof" && object.autoElevation) return buildingTopElevation(objects, floors, activeFloorId);
  return (floors.find((floor) => floor.id === (object.floorId ?? activeFloorId))?.elevationMm ?? 0) + object.elevationMm;
}

export function terraceKind(object: TerraceObject, floorElevationMm = 0): "terrace" | "balcony" {
  return object.surfaceType === "auto" ? (floorElevationMm + object.elevationMm >= 450 ? "balcony" : "terrace") : object.surfaceType;
}

export function terraceHasRailing(object: TerraceObject, floorElevationMm: number): boolean {
  return object.railingStyle !== "none" && (object.surfaceType === "balcony" || floorElevationMm + object.elevationMm >= 450);
}

export function isExteriorTool(tool: string): boolean {
  return tool === "terrace-box" || tool === "terrace-pen" || tool === "roof-box" || tool === "roof-pen";
}

