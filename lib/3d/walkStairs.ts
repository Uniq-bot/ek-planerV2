import type { Point2D } from "@/types/objects";
import type { SceneStructure } from "./sceneModel";
import { stairLandings, stairTreads } from "./stairLayout";

export interface WalkTread {
  stairId: string;
  polygon: Point2D[];
  elevationMm: number;
}

const TAU = Math.PI * 2;

/** Use the same tread spacing, turn landings and rotation as StructureScene. */
export function stairWalkSurfaces(item: SceneStructure): WalkTread[] {
  if (item.type !== "stairs" || item.stairShape === "ladder" || item.stairShape === "elevator") return [];
  const width = Math.max(0.04, item.widthMm / 1000);
  const depth = Math.max(0.04, item.depthMm / 1000);
  const rise = Math.max(0.04, item.heightMm / 1000);
  const base = item.floorElevationMm + item.elevationMm;
  const cos = Math.cos(item.rotationRad), sin = Math.sin(item.rotationRad);
  const world = (x: number, z: number) => ({
    x: item.xMm + (x * cos + z * sin) * 1000,
    y: item.yMm + (x * sin - z * cos) * 1000,
  });
  const box = (x: number, z: number, run: number, span: number, rotation: number, top: number): WalkTread => {
    const c = Math.cos(rotation), s = Math.sin(rotation);
    return { stairId: item.id, elevationMm: base + top * 1000,
      polygon: [[-run / 2, -span / 2], [run / 2, -span / 2], [run / 2, span / 2], [-run / 2, span / 2]]
        .map(([u, v]) => world(x + u * c + v * s, z - u * s + v * c)) };
  };
  // A short bridge fills the modeled gap from the top tread to its slab cut.
  const bridge = Math.min(0.32, Math.max(0.1, (item.openingClearanceMm ?? 100) / 1000 + 0.16));
  if (item.stairShape === "spiral" || item.stairShape === "helical") {
    const count = Math.max(6, Math.min(60, item.stepCount ?? Math.ceil(rise / 0.18)));
    const outer = Math.max(0.35, (item.spiralOuterRadiusMm ?? Math.min(item.widthMm, item.depthMm) / 2) / 1000);
    const inner = Math.min(outer * 0.55, Math.max(0.04, (item.spiralInnerRadiusMm ?? (item.centralPoleRadiusMm ?? 80) + 35) / 1000));
    const step = TAU * (item.spiralTurns ?? 1) / count * (item.clockwise === false ? -1 : 1);
    const start = -Math.PI / 2;
    const treads = Array.from({ length: count }, (_, index) => {
      const angles = Array.from({ length: 11 }, (_, segment) => start + step * (index + segment / 10));
      return {
        stairId: item.id, elevationMm: base + rise * 1000 * (index + 1) / count,
        polygon: [
          ...angles.map((a) => world(outer * Math.cos(a), outer * Math.sin(a))),
          ...angles.reverse().map((a) => world(inner * Math.cos(a), inner * Math.sin(a))),
        ],
      };
    });
    const exitAngle = start + step * (count - 1 + 0.94);
    const radius = outer + (item.openingClearanceMm ?? 100) / 1000;
    const exitRadius = item.stairOpeningShape === "square"
      ? radius / Math.max(Math.abs(Math.cos(exitAngle)), Math.abs(Math.sin(exitAngle))) : radius;
    const exitStart = Math.max(inner, outer - 0.09);
    const exitEnd = exitRadius + 0.16;
    const center = (exitStart + exitEnd) / 2;
    treads.push(box(center * Math.cos(exitAngle), center * Math.sin(exitAngle),
      exitEnd - exitStart, Math.min(0.9, Math.max(0.65, outer - inner)), -exitAngle, rise));
    return treads;
  }
  const treads = stairTreads(item, width, depth, rise);
  const patches = treads.map((tread) => box(tread.x, tread.z, tread.spacing + 0.004, tread.flightWidth * 0.94, tread.rotation, tread.top));
  for (const landing of stairLandings(item, treads, width, depth)) {
    patches.push(box(landing.x, landing.z, landing.width + 0.004, landing.depth, 0, landing.y + 0.04));
  }
  const down = item.stairDirection === "down";
  const high = down ? treads[0] : treads.at(-1);
  const neighbor = down ? treads[1] : treads.at(-2);
  if (high) {
    let dx = high.x - (neighbor?.x ?? high.x - (down ? -1 : 1)), dz = high.z - (neighbor?.z ?? high.z);
    // Short turn flights still exit in their own forward direction.
    if (!neighbor || neighbor.flight !== high.flight || Math.hypot(dx, dz) < 0.001) {
      const heading = item.stairShape === "l-shaped" && high.flight === 1 ? Math.PI / 2 :
        item.stairShape === "u-shaped" && high.flight === 1 ? Math.PI : 0;
      dx = Math.cos(heading) * (down ? -1 : 1);
      dz = Math.sin(heading) * (down ? -1 : 1);
    }
    const heading = Math.atan2(dz, dx);
    const radius = (high.spacing + bridge) / 2;
    patches.push(box(high.x + Math.cos(heading) * radius, high.z + Math.sin(heading) * radius,
      bridge + 0.02, high.flightWidth * 0.94, -heading, high.top));
  }
  return patches;
}
