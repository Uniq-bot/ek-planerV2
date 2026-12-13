import type { Point2D } from "@/types/objects";

const EDGE_BAND_PX = 44;
const OUTSIDE_LIMIT_PX = 24;
const MAX_SPEED_PX_PER_S = 520;

/** Pan moves opposite the direction in which the user wants to reveal space. */
export function edgeDragPanDelta(pointer: Point2D, viewport: { width: number; height: number }, elapsedMs: number): Point2D {
  const seconds = Math.max(0, Math.min(elapsedMs, 32)) / 1000;
  if (pointer.x < -OUTSIDE_LIMIT_PX || pointer.x > viewport.width + OUTSIDE_LIMIT_PX ||
      pointer.y < -OUTSIDE_LIMIT_PX || pointer.y > viewport.height + OUTSIDE_LIMIT_PX) return { x: 0, y: 0 };
  const ease = (value: number) => Math.min(1, Math.max(0, value)) ** 2;
  const delta = (position: number, span: number) => {
    const edge = Math.min(EDGE_BAND_PX, span / 3);
    if (edge <= 0) return 0;
    return MAX_SPEED_PX_PER_S * seconds *
      (ease((edge - position) / edge) - ease((position - span + edge) / edge));
  };
  return { x: delta(pointer.x, viewport.width), y: delta(pointer.y, viewport.height) };
}

export function dragWorldPoint(pointer: Point2D, pan: Point2D, scale: number, grab: Point2D): Point2D {
  return { x: (pointer.x - pan.x) / scale + grab.x, y: (pointer.y - pan.y) / scale + grab.y };
}
