import type { PlotObject, Point2D } from "@/types/objects";
import { MAX_PLOT_CORNERS } from "@/types/project";
import { exteriorLocalOutline, exteriorOutlineFrame } from "./exterior";
import { isSimplePolygon } from "./floorOpening";
import { distanceBetween, polygonAreaMm2 } from "./math";

export function plotOutlineFrame(points: Point2D[]) {
  if (points.length > MAX_PLOT_CORNERS || !isSimplePolygon(points)) return null;
  const frame = exteriorOutlineFrame(points);
  if (Math.min(frame.width, frame.depth) < 1 || !isSimplePolygon(frame.outline)) return null;
  return frame;
}

export function plotMeasurements(plot: PlotObject) {
  const points = exteriorLocalOutline(plot);
  const sides = points.map((point, i) => distanceBetween(point, points[(i + 1) % points.length]));
  return {
    points,
    sides,
    areaMm2: polygonAreaMm2(points),
    perimeterMm: sides.reduce((sum, length) => sum + length, 0),
  };
}

/** Always scale from the original frame. Rounding sides independently would change angles. */
export function scalePlot(plot: PlotObject, factor: number, anchor: Point2D = plot): PlotObject | null {
  const width = plot.width * factor;
  const depth = plot.depth * factor;
  if (Math.min(width, depth) < 1 || !Number.isFinite(width * depth)) return null;
  return {
    ...plot, width, depth,
    x: anchor.x + (plot.x - anchor.x) * factor,
    y: anchor.y + (plot.y - anchor.y) * factor,
  };
}

/** Project the pointer onto the diagonal through the fixed, opposite handle. */
export function scalePlotFromCorner(plot: PlotObject, handle: Point2D, pointer: Point2D) {
  const anchor = { x: 2 * plot.x - handle.x, y: 2 * plot.y - handle.y };
  const dx = handle.x - anchor.x;
  const dy = handle.y - anchor.y;
  const factor = ((pointer.x - anchor.x) * dx + (pointer.y - anchor.y) * dy) / (dx * dx + dy * dy);
  return scalePlot(plot, Math.max(1 / Math.min(plot.width, plot.depth), factor), anchor);
}
