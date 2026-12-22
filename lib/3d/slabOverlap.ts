import type { PlanObject, Point2D } from "@/types/objects";
import { isSlabObject, isWallObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { exteriorWorldOutline } from "@/lib/geometry/exterior";
import { isSimplePolygon, rectanglePolygon } from "@/lib/geometry/floorOpening";
import { computeWallTopology } from "@/lib/geometry/wallJoins";
import { polygonBounds, stairOpeningFootprintLocal, transformStairLocalPolygon } from "@/lib/floors/stairGeometry";
import { perimeterAfterInset } from "@/lib/geometry/insetPolygon";
import type { SceneExterior, SceneFloorOpening, SceneLoopFloor, SceneRoom, SceneStructuralSlab } from "./sceneModel";

interface Surface {
  topMm: number;
  points: Point2D[];
}

// Only cut surfaces on the same plane, not a floor above or below the slab.
const sameLevel = (a: number, b: number) => Math.abs(a - b) <= 1;

// Cheap bounds check before the renderer runs polygon subtraction.
function boundsOverlap(a: Point2D[], b: Point2D[]) {
  if (a.length < 3 || b.length < 3) return false;
  const bounds = (p: Point2D[]) => [Math.min(...p.map(v => v.x)), Math.max(...p.map(v => v.x)), Math.min(...p.map(v => v.y)), Math.max(...p.map(v => v.y))];
  const [ax0, ax1, ay0, ay1] = bounds(a), [bx0, bx1, by0, by1] = bounds(b);
  return ax1 > bx0 && bx1 > ax0 && ay1 > by0 && by1 > ay0;
}

/** Use the walls that actually enclose a space at the slab height, even
 * when automatic floors are disabled or the room has no floor finish. */
function enclosedWallCuts(
  item: SceneExterior, outline: Point2D[], objects: PlanObject[], floors: ProjectFloor[],
  activeFloorId: string, cache: Map<string, Point2D[][]>,
): Point2D[][] {
  const top = item.baseElevationMm;
  const matches: { floor: ProjectFloor; points: Point2D[][] }[] = [];
  for (const floor of floors) {
    const walls = objects.filter(isWallObject).filter(wall => {
      if ((wall.floorId ?? activeFloorId) !== floor.id || wall.width <= 0 || wall.depth <= 0 || wall.height <= 0) return false;
      const base = floor.elevationMm + wall.elevationMm;
      // At the base of a storey, its slab can sit slightly below the walls.
      const allowance = Math.abs(wall.elevationMm) <= 1 ? floor.slabThicknessMm : 1;
      // Do not cut a roof/canopy sitting above the top of these walls.
      return top >= base - allowance && top < base + wall.height - 1;
    });
    if (walls.length < 3) continue;
    const key = floor.id + ":" + walls.map(wall => wall.id).join(",");
    let loops = cache.get(key);
    if (!loops) {
      loops = computeWallTopology(walls).loops.map(loop => loop.innerPolygon).filter(isSimplePolygon);
      cache.set(key, loops);
    }
    const points = loops.filter(loop => boundsOverlap(outline, loop));
    if (points.length) matches.push({floor, points});
  }
  // At a storey boundary the new storey's walls take precedence over a
  // lower floor's footprint. A raised slab can still match another storey.
  const host = matches.find(entry => entry.floor.id === (item.object.floorId ?? activeFloorId));
  if (host) return host.points;
  return matches.sort((a,b) => b.floor.elevationMm-a.floor.elevationMm)[0]?.points ?? [];
}

/** Derive a cut from the staircase itself, rather than requiring an existing
 * floor to create a stored opening first. Keep the cut during height edits. */
function staircaseCuts(
  item: SceneExterior, outline: Point2D[], objects: PlanObject[], floors: ProjectFloor[], activeFloorId: string,
): Point2D[][] {
  const top = item.baseElevationMm;
  const underside = top - item.object.height;
  return objects.flatMap(stair => {
    if (stair.type !== "stairs" || stair.openingAuto === false || stair.width <= 0 || stair.depth <= 0) return [];
    const source = floors.find(f => f.id === (stair.floorId ?? activeFloorId));
    const from = floors.find(f => f.id === stair.fromFloorId);
    const to = floors.find(f => f.id === stair.toFloorId);
    if (!source && !from) return [];
    const bottom = (from && to ? Math.min(from.elevationMm, to.elevationMm) : (from ?? source)!.elevationMm) + stair.elevationMm;
    const rise = from && to ? Math.abs(to.elevationMm - from.elevationMm) : (from ?? source)!.floorToFloorHeightMm;
    // A slab at/below the stair base is a supporting floor, not a headroom obstruction.
    if (top <= bottom + 1 || underside >= bottom + rise + (stair.headroomClearanceMm ?? 2100)) return [];
    const offset = transformStairLocalPolygon([{x: stair.openingOffsetXmm ?? 0, y: stair.openingOffsetYmm ?? 0}], stair.x, stair.y, stair.rotation)[0];
    const local = stairOpeningFootprintLocal(stair, stair.openingClearanceMm ?? 100);
    const rotation = stair.rotation + (stair.openingRotationDeg ?? 0);
    const complex = ["l-shaped", "u-shaped", "spiral", "helical", "ladder"].includes(stair.stairShape ?? "straight");
    const bounds = polygonBounds(local);
    const points = complex ? transformStairLocalPolygon(local, offset.x, offset.y, rotation)
      : rectanglePolygon(offset.x, offset.y, bounds.width, bounds.depth, rotation);
    return isSimplePolygon(points) && boundsOverlap(outline, points) ? [points] : [];
  });
}

/** Keep existing floor finishes and openings. Only the uncovered extension is
 * rendered. The saved slab outline stays intact so it can still be transformed. */
export function clipDrawnSlabs(
  items: SceneExterior[], rooms: SceneRoom[], loops: SceneLoopFloor[],
  structuralSlabs: SceneStructuralSlab[], openings: SceneFloorOpening[], floors: ProjectFloor[],
  objects: PlanObject[], activeFloorId: string,
): SceneExterior[] {
  if (!items.some(({object}) => isSlabObject(object))) return items;
  const occupied: Surface[] = [];
  for (const room of rooms) {
    if (!room.floorSurfaceEnabled) continue;
    const points = room.footprint ?? rectanglePolygon(room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad * 180 / Math.PI);
    occupied.push({topMm: room.floorElevationMm + room.elevationMm, points: perimeterAfterInset(points, room.slabInsetMm)});
  }
  for (const loop of loops) {
    occupied.push({topMm: loop.floorElevationMm, points: perimeterAfterInset(loop.points, loop.slabInsetMm)});
  }
  for (const slab of structuralSlabs) {
    const points = slab.points ?? (
      slab.xMm !== undefined && slab.yMm !== undefined && slab.widthMm !== undefined && slab.depthMm !== undefined
        ? rectanglePolygon(slab.xMm, slab.yMm, slab.widthMm, slab.depthMm, (slab.rotationRad ?? 0) * 180 / Math.PI)
        : []
    );
    occupied.push({topMm: slab.floorElevationMm, points: perimeterAfterInset(points, slab.insetMm)});
  }
  // Preserve stairs, shafts and other floor openings even if the drawn slab
  // extends across them. An opening on another level must not cut this slab.
  for (const opening of openings) {
    if (opening.surface === "ceiling") continue;
    const floor = floors.find(f => f.id === opening.floorId);
    if (floor) occupied.push({topMm: floor.elevationMm, points: opening.points});
  }
  for (const item of items) {
    if (item.object.type === "terrace" && !isSlabObject(item.object)) {
      occupied.push({topMm: item.baseElevationMm, points: exteriorWorldOutline(item.object)});
    }
  }
  const wallLoopCache = new Map<string, Point2D[][]>();
  return items.map(item => {
    if (!isSlabObject(item.object)) return item;
    const outline = exteriorWorldOutline(item.object);
    const cuts = occupied.filter(surface => sameLevel(surface.topMm, item.baseElevationMm) && boundsOverlap(outline, surface.points)).map(surface => surface.points);
    // Explicit floor/ceiling holes also survive small changes in the slab height.
    for (const opening of openings) {
      const floor = floors.find(f => f.id === opening.floorId);
      if (!floor) continue;
      const openingTop = opening.surface === "ceiling"
        ? floor.elevationMm + floor.defaultCeilingHeightMm + floor.ceilingThicknessMm : floor.elevationMm;
      const openingBottom = openingTop - (opening.surface === "ceiling" ? floor.ceilingThicknessMm : floor.slabThicknessMm);
      if (item.baseElevationMm >= openingBottom && item.baseElevationMm - item.object.height <= openingTop + 1 &&
          boundsOverlap(outline, opening.points) && !cuts.includes(opening.points)) cuts.push(opening.points);
    }
    cuts.push(...enclosedWallCuts(item, outline, objects, floors, activeFloorId, wallLoopCache));
    cuts.push(...staircaseCuts(item, outline, objects, floors, activeFloorId));
    // Earlier slabs keep their surfaces; later overlapping slabs fill only the gap.
    occupied.push({topMm: item.baseElevationMm, points: outline});
    return {...item, slabCuts: cuts};
  });
}
