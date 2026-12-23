import type { ExteriorOutlineObject, PlanObject, Point2D, RoofObject, RoofStyle, TerraceObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { pointInPolygon, rectanglePolygon } from "./floorOpening";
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

export function exteriorLocalOutline(object: ExteriorOutlineObject): Point2D[] {
  return object.outline.map((point) => ({
    x: point.x * object.width * (object.flippedX ? -1 : 1),
    y: point.y * object.depth * (object.flippedY ? -1 : 1),
  }));
}

export function roofLocalCutout(object: RoofObject): Point2D[] {
  return (object.cutout ?? []).map(point => ({
    x: point.x * object.width * (object.flippedX ? -1 : 1),
    y: point.y * object.depth * (object.flippedY ? -1 : 1),
  }));
}

export function exteriorWorldOutline(object: ExteriorOutlineObject): Point2D[] {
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

/** Match walls to the drawn roof edge, not to unrelated structures on the lot. */
function roofSupports(roof: RoofObject, objects: PlanObject[]) {
  const perimeter = exteriorWorldOutline(roof);
  return objects.filter((object) => {
    if (object.type !== "wall" || !object.visible) return false;
    const angle = object.rotation * Math.PI / 180;
    const wx = Math.cos(angle), wy = Math.sin(angle);
    return perimeter.some((a, i) => {
      const b = perimeter[(i + 1) % perimeter.length];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 1) return false;
      const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
      if (Math.abs(wx * uy - wy * ux) > 0.04) return false;
      const dx = object.x - a.x, dy = object.y - a.y;
      if (Math.abs(dx * uy - dy * ux) > object.depth / 2 + 120) return false;
      const center = dx * ux + dy * uy;
      const half = object.width * Math.abs(wx * ux + wy * uy) / 2;
      const overlap = Math.min(length, center + half) - Math.max(0, center - half);
      return overlap >= Math.min(length, object.width, 250) * 0.8;
    });
  });
}

export function exteriorBaseElevation(object: RoofObject | TerraceObject, objects: PlanObject[], floors: ProjectFloor[], activeFloorId: string): number {
  const stableFloor = floors.find((floor) => floor.id === object.floorId) ?? floors[0];
  if (object.type === "roof" && object.autoElevation) {
    const tops = roofSupports(object, objects).flatMap((wall) => {
      const floor = floors.find((floor) => floor.id === wall.floorId) ?? floors[0];
      return floor ? [floor.elevationMm + wall.elevationMm + wall.height] : [];
    });
    const support = tops.length
      ? Math.max(...tops)
      : (stableFloor?.elevationMm ?? 0) + (stableFloor?.defaultCeilingHeightMm ?? 2700);
    // The mesh origin is the upper face. Seat the underside of a flat roof
    // on the support so the wall caps cannot coincide with the roof finish.
    const flat = object.roofStyle === "flat-concrete" || object.roofStyle === "timber-deck"
      || object.roofStyle === "pergola" || object.pitchDeg === 0;
    return flat ? support + object.height : support;
  }
  const floor = floors.find((floor) => floor.id === (object.floorId ?? activeFloorId));
  return (floor?.elevationMm ?? 0) + object.elevationMm;
}

/** The terrace mesh extends downward from its saved elevation. Use the top of
 * the highest visible platform at the stamp anchor, not the slab underside. */
export function terracePlacementElevation(point: Point2D, visibleFloorObjects: PlanObject[]): number | undefined {
  return visibleFloorObjects.reduce<number | undefined>((height, object) => {
    if (object.type !== "terrace" || object.surfaceType === "slab" || !object.visible || !pointInPolygon(point, exteriorWorldOutline(object))) return height;
    return height === undefined ? object.elevationMm : Math.max(height, object.elevationMm);
  }, undefined);
}

export function terraceKind(object: TerraceObject, floorElevationMm = 0): "terrace" | "balcony" | "slab" {
  return object.surfaceType === "auto" ? (floorElevationMm + object.elevationMm >= 450 ? "balcony" : "terrace") : object.surfaceType;
}

export function terraceHasRailing(object: TerraceObject, floorElevationMm: number): boolean {
  return object.surfaceType !== "slab" && object.railingStyle !== "none" && (object.surfaceType === "balcony" || floorElevationMm + object.elevationMm >= 450);
}

export function isExteriorTool(tool: string): boolean {
  return tool === "slab-box" || tool === "slab-pen" || tool === "terrace-box" || tool === "terrace-pen" || tool === "roof-box" || tool === "roof-pen";
}

