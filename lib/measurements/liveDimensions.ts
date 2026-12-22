import type { MeasurementObject, PlanObject, Point2D, WallObject } from "@/types/objects";
import type { ToolId } from "@/types/tools";
import { distanceBetween, polylineLengthMm } from "@/lib/geometry/math";
import { getWallEndpoints } from "@/lib/geometry/wall";
import { getWallArcLength } from "@/lib/geometry/wallArc";

export function draftEnd(tool: ToolId, start: Point2D, cursor: Point2D, lengthMm?: number) {
  let dx = cursor.x - start.x;
  let dy = cursor.y - start.y;
  if (tool === "linear-dimension") {
    if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
    else dx = 0;
  }
  const span = Math.hypot(dx, dy);
  if (!lengthMm || !Number.isFinite(lengthMm) || lengthMm < 0) {
    return { x: start.x + dx, y: start.y + dy };
  }
  return span === 0 ? { x: start.x + lengthMm, y: start.y }
    : { x: start.x + dx / span * lengthMm, y: start.y + dy / span * lengthMm };
}

export function wallLengths(objects: PlanObject[], floorId: string, selected: ReadonlySet<string>) {
  let floor = 0, project = 0, selection = 0;
  for (const wall of objects) {
    if (wall.type !== "wall") continue;
    const length = getWallArcLength(wall);
    project += length;
    if ((wall.floorId ?? floorId) !== floorId) continue;
    floor += length;
    if (selected.has(wall.id)) selection += length;
  }
  return { project, floor, selection };
}

export function wallRun(points: Point2D[], end: Point2D) {
  const segment = points.length ? distanceBetween(points[points.length - 1], end) : 0;
  return { segment, chain: polylineLengthMm(points) + segment };
}

// Bind only exact snaps. Prefer the wall spanning both ends at shared corners.
export function attachWallDimension(dim: MeasurementObject, walls: WallObject[], start: Point2D, end: Point2D) {
  const matches = walls.map(wall => {
    const ends = getWallEndpoints(wall);
    return [start, end].flatMap((point, pointIndex) => {
      const anchor = (["start", "end"] as const).find(key => distanceBetween(point, ends[key]) < 0.001);
      return anchor ? [{ objectId: wall.id, anchor, pointIndex }] : [];
    });
  });
  const refs = matches.find(pair => pair.length === 2) ??
    [0, 1].flatMap(i => matches.flat().filter(ref => ref.pointIndex === i).slice(0, 1));
  return refs.length ? { ...dim, attachedRefs: refs } : dim;
}

/** A retraced wall contributes only its uncovered span to projected floor totals. */
export function newWallSpan(start: Point2D, end: Point2D, objects: PlanObject[], floorId: string) {
  const length = distanceBetween(start, end);
  if (!length) return 0;
  const ux = (end.x - start.x) / length, uy = (end.y - start.y) / length;
  const intervals: [number, number][] = [];
  for (const wall of objects) {
    if (wall.type !== "wall" || (wall.floorId ?? floorId) !== floorId ||
        wall.arcSagittaMm || wall.elevationMm > 0 || wall.elevationMm + wall.height <= 0) continue;
    const dx = wall.x - start.x, dy = wall.y - start.y;
    const angle = wall.rotation * Math.PI / 180;
    const skew = Math.abs(ux * Math.sin(angle) - uy * Math.cos(angle));
    if (skew > 0.001 || Math.abs(dx * uy - dy * ux) + skew * wall.width / 2 > 1) continue;
    const center = dx * ux + dy * uy;
    const a = Math.max(0, center - wall.width / 2), b = Math.min(length, center + wall.width / 2);
    if (b - a > 1) intervals.push([a, b]);
  }
  let covered = 0, until = 0;
  for (const [a, b] of intervals.sort((a, b) => a[0] - b[0])) {
    covered += Math.max(0, b - Math.max(a, until));
    until = Math.max(until, b);
  }
  return Math.max(0, length - covered);
}
