import type { Point2D, WallObject } from "@/types/objects";
import type { MeasurementUnit } from "@/types/project";
import { degToRad } from "@/lib/geometry/math";
import { getWallArcMidpoint } from "@/lib/geometry/wallArc";
import { mmToUnit } from "./units";

const scalarFormatters: Record<MeasurementUnit, Intl.NumberFormat> = {
  mm: new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }),
  cm: new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }),
  m: new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }),
  ft: new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }),
  in: new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }),
};

export function formatWallDimension(mm: number, unit: MeasurementUnit): string {
  const length = mmToUnit(unit === "ft" || unit === "in" ? mm : Math.round(mm), unit);
  return `${scalarFormatters[unit].format(length || 0)} ${unit}`;
}

export function uprightDimensionAngle(angle: number): number {
  const normalized = ((angle + 180) % 360 + 360) % 360 - 180;
  if (normalized >= 90) return normalized - 180;
  if (normalized < -90) return normalized + 180;
  return normalized;
}

type ArcWall = Pick<WallObject, "x" | "y" | "width" | "depth" | "rotation" | "arcSagittaMm">;

export interface DimensionMark {
  face: Point2D;
  guide: Point2D;
  /** Unit vector from the measured face toward the guide. */
  outward: Point2D;
  tangent: Point2D;
}

export interface CurvedWallDimension {
  path: string;
  labelPath: string;
  labelCenter: Point2D;
  labelAngle: number;
  labelLengthMm: number;
  lengthMm: number;
  marks: [DimensionMark, DimensionMark];
}

export function buildCurvedWallDimension(wall: ArcWall, pxPerMm: number): CurvedWallDimension | null {
  const angle = degToRad(wall.rotation);
  const along = { x: Math.cos(angle), y: Math.sin(angle) };
  const across = { x: -along.y, y: along.x };
  const middle = getWallArcMidpoint(wall);
  const signedH = (middle.x - wall.x) * across.x + (middle.y - wall.y) * across.y;
  const h = Math.abs(signedH);
  if (h < 0.99 || wall.width <= 0 || pxPerMm <= 0) return null;

  const sign = Math.sign(signedH);
  const half = wall.width / 2;
  const radius = (half * half + h * h) / (2 * h);
  const halfAngle = 2 * Math.atan2(h, half);
  const wallHalfDepth = wall.depth / 2;
  const gap = 16 / pxPerMm;
  // Put the guide inside the bow like a conventional plan dimension, unless
  // the radius is so tight that inward offsets would collapse the guide.
  const direction = (radius - wallHalfDepth - gap) * pxPerMm >= 12 ? -1 : 1;
  const guideDepth = direction * (wallHalfDepth + gap);
  const labelDepth = guideDepth - direction * (6 / pxPerMm);

  const at = (theta: number, radialOffset: number): Point2D => {
    const atRadius = radius + radialOffset;
    const run = atRadius * Math.sin(theta);
    // This form avoids cancellation when the curve is almost straight.
    const rise = sign * (h + radialOffset - 2 * atRadius * Math.sin(theta / 2) ** 2);
    return {
      x: wall.x + along.x * run + across.x * rise,
      y: wall.y + along.y * run + across.y * rise,
    };
  };
  const pathAt = (offset: number, reverse = false) => {
    const start = at(reverse ? halfAngle : -halfAngle, offset);
    const end = at(reverse ? -halfAngle : halfAngle, offset);
    const curveRadius = radius + offset;
    const sweep = (sign < 0) !== reverse ? 1 : 0;
    return `M ${start.x} ${start.y} A ${curveRadius} ${curveRadius} 0 0 ${sweep} ${end.x} ${end.y}`;
  };
  const mark = (theta: number): DimensionMark => {
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    return {
      face: at(theta, direction * wallHalfDepth),
      guide: at(theta, guideDepth),
      outward: {
        x: direction * (along.x * sin + across.x * sign * cos),
        y: direction * (along.y * sin + across.y * sign * cos),
      },
      tangent: {
        x: along.x * cos - across.x * sign * sin,
        y: along.y * cos - across.y * sign * sin,
      },
    };
  };

  const labelAngle = uprightDimensionAngle(wall.rotation);
  const reverseLabel = Math.cos(angle - degToRad(labelAngle)) < 0;
  return {
    path: pathAt(guideDepth),
    labelPath: pathAt(labelDepth, reverseLabel),
    labelCenter: at(0, labelDepth),
    labelAngle,
    labelLengthMm: (radius + labelDepth) * 2 * halfAngle,
    lengthMm: radius * 2 * halfAngle,
    marks: [mark(-halfAngle), mark(halfAngle)],
  };
}
