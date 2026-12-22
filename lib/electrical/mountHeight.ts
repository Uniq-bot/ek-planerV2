import type { Point2D } from "@/types/objects";
import type { ProjectData } from "@/types/project";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { exteriorWorldOutline, roofLocalCutout } from "@/lib/geometry/exterior";
import { pointInPolygon } from "@/lib/geometry/floorOpening";
import { offsetPolygon, perimeterAfterInset } from "@/lib/geometry/insetPolygon";
import { rotatePoint } from "@/lib/geometry/math";

/** Return the nearest real overhead mounting surface, relative to the fixture's
 * floor. A wall-mounted fixture does not use this calculation. */
export function resolveCeilingMountHeight(project: ProjectData, floorId: string, point: Point2D): number {
  const floor = project.floors.find(entry => entry.id === floorId);
  if (!floor) return project.settings.defaultWallHeightMm;
  const scene = deriveSceneModel(project);
  const real: number[] = [];
  const preview: number[] = [];
  const above = (height: number) => height > floor.elevationMm + 1;
  for (const surface of scene.ceilingSurfaces) {
    if (surface.floorId !== floorId || !above(surface.undersideMm)) continue;
    if (!pointInPolygon(point, perimeterAfterInset(surface.footprint, surface.insetMm)) ||
        surface.holes.some(hole => pointInPolygon(point, hole))) continue;
    (surface.previewOnly ? preview : real).push(surface.undersideMm);
  }
  for (const {object, baseElevationMm, slabCuts} of scene.exteriors) {
    // Slabs/terraces are flat solid surfaces. Flat roofs are supported too;
    // pitched roofs need a different calculation for their sloped face.
    if (object.type === "roof" && object.roofStyle !== "flat-concrete" && object.roofStyle !== "timber-deck") continue;
    const underside = baseElevationMm - object.height;
    if (!above(underside)) continue;
    const outline = exteriorWorldOutline(object);
    const perimeter = object.type === "roof" ? offsetPolygon(outline, -object.overhangMm) : outline;
    if (!pointInPolygon(point, perimeter) || slabCuts?.some(cut => pointInPolygon(point, cut))) continue;
    if (object.type === "roof" && object.cutout) {
      const hole = roofLocalCutout(object).map(p => rotatePoint({x:object.x+p.x,y:object.y+p.y}, object.rotation, object));
      if (pointInPolygon(point, hole)) continue;
    }
    real.push(underside);
  }
  // A preview ceiling should not win over a real overhead slab.
  const candidates = real.length ? real : preview;
  return candidates.length ? Math.min(...candidates) - floor.elevationMm : floor.defaultCeilingHeightMm;
}
