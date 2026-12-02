import type { Point2D } from "@/types/objects";

/** Global geometry tolerance and rounding utilities */
export const GEOM_EPS = 1e-6;
/** Round a number to the given precision (default 0.001 mm). */
export function mmRound(value: number, precision = 0.001): number {
  const factor = 1 / precision;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}
/** Compare two numbers within the global tolerance. */
export function approxEqual(a: number, b: number, eps = GEOM_EPS): boolean {
  return Math.abs(a - b) <= eps;
}

import type { MeasurementUnit, ProjectSettings } from "@/types/project";
import { mmToUnit, unitToMm } from "@/lib/measurements/units";

export interface NudgeConfig {
  smallNudgeMm: number;
  largeNudgeMm: number;
  precisionNudgeMm: number;
}

export const DEFAULT_NUDGE_CONFIG: NudgeConfig = {
  smallNudgeMm: 1,
  largeNudgeMm: 10,
  precisionNudgeMm: 0.01,
};

export function roundMm(value: number, precisionMm = 1): number {
  if (precisionMm <= 0) return Math.round(value);
  const rounded = Math.round(value / precisionMm) * precisionMm;
  return Object.is(rounded, -0) ? 0 : Number(rounded.toFixed(4));
}

export function roundPointMm(pt: Point2D, precisionMm = 1): Point2D {
  return {
    x: roundMm(pt.x, precisionMm),
    y: roundMm(pt.y, precisionMm),
  };
}

/**
 * Resolves arrow-key nudge increment in mm based on modifier keys and project preferences.
 */
export function resolveNudgeStepMm(
  modifiers: { shiftKey: boolean; ctrlOrMetaKey: boolean },
  config: NudgeConfig = DEFAULT_NUDGE_CONFIG
): number {
  if (modifiers.ctrlOrMetaKey) {
    return Math.max(0.01, config.precisionNudgeMm);
  }
  if (modifiers.shiftKey) {
    return Math.max(1, config.largeNudgeMm);
  }
  return Math.max(0.1, config.smallNudgeMm);
}

/**
 * Snaps a nudged coordinate to grid only if grid snapping is active AND the step is >= grid size,
 * or keeps exact precision step so 1mm/10mm nudges are never swallowed by a 500mm grid.
 */
export function applyNudgeDelta(
  origin: Point2D,
  dxMm: number,
  dyMm: number,
  settings: Pick<ProjectSettings, "unit" | "snapEnabled" | "snapGrid" | "gridSizeMm">
): Point2D {
  const nextX = roundMm(origin.x + dxMm, 0.01);
  const nextY = roundMm(origin.y + dyMm, 0.01);
  // Respect unit display precision while keeping sub-cm mm accuracy
  if (
    settings.snapEnabled &&
    settings.snapGrid &&
    settings.gridSizeMm > 0 &&
    Math.max(Math.abs(dxMm), Math.abs(dyMm)) >= settings.gridSizeMm
  ) {
    return {
      x: Math.round(nextX / settings.gridSizeMm) * settings.gridSizeMm,
      y: Math.round(nextY / settings.gridSizeMm) * settings.gridSizeMm,
    };
  }
  return { x: nextX, y: nextY };
}

export function formatPrecisionInput(mm: number, unit: MeasurementUnit): string {
  const val = mmToUnit(mm, unit);
  if (unit === "mm") return String(Math.round(val));
  if (unit === "cm") return String(Number(val.toFixed(1)));
  return String(Number(val.toFixed(3)));
}

export function parsePrecisionInputToMm(
  raw: string,
  unit: MeasurementUnit
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return unitToMm(num, unit);
}
