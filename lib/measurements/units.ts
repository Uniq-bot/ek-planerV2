import type { MeasurementUnit } from "@/types/project";

export const UNIT_FACTORS_FROM_MM: Record<MeasurementUnit, number> = {
  mm: 1,
  cm: 0.1,
  m: 0.001,
  ft: 1 / 304.8,
  in: 1 / 25.4,
};

export function mmToUnit(mm: number, unit: MeasurementUnit): number {
  return mm * UNIT_FACTORS_FROM_MM[unit];
}

export function unitToMm(value: number, unit: MeasurementUnit): number {
  return value / UNIT_FACTORS_FROM_MM[unit];
}

export function formatLength(
  mm: number,
  unit: MeasurementUnit,
  options?: { includeUnit?: boolean; compact?: boolean }
): string {
  const includeUnit = options?.includeUnit ?? true;
  const val = mmToUnit(mm, unit);

  let formatted: string;
  if (unit === "mm") {
    formatted = `${Math.round(val)}`;
  } else if (unit === "cm") {
    const rounded = Math.round(val * 10) / 10;
    formatted = Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
  } else if (unit === "ft" || unit === "in") {
    formatted = String(Number(val.toFixed(unit === "ft" ? 3 : 2)));
  } else {
    // meters: 2 decimal places cleanly, drop trailing .00 only in compact ruler mode
    const rounded = Math.round(val * 100) / 100;
    if (options?.compact && Number.isInteger(rounded)) {
      formatted = `${rounded}`;
    } else if (options?.compact) {
      formatted = `${Number(rounded.toFixed(2))}`;
    } else {
      formatted = rounded.toFixed(2);
    }
  }

  return includeUnit ? `${formatted} ${unit}` : formatted;
}

export function formatArea(areaMm2: number): string {
  const m2 = Math.abs(areaMm2) / 1_000_000;
  return `${m2.toFixed(2)} m²`;
}

/**
 * Computes nice major/minor ruler intervals in millimeters for the current zoom scale
 * so that major ticks are spaced comfortably between ~70px and ~150px apart.
 */
export function getRulerStepMm(
  effectiveScalePxPerMm: number,
  unit: MeasurementUnit
): { majorStepMm: number; minorDivisions: number } {
  const targetMinPx = 75;
  const rawMinMm = targetMinPx / Math.max(effectiveScalePxPerMm, 1e-6);

  // Convert into the user's current unit to pick clean 1-2-5 multiples
  const rawInUnit = mmToUnit(rawMinMm, unit);
  const exponent = Math.floor(Math.log10(Math.max(rawInUnit, 1e-6)));
  const magnitude = Math.pow(10, exponent);
  const fraction = rawInUnit / magnitude;

  let niceMultiplier = 1;
  let minorDivisions = 5;
  if (fraction <= 1) {
    niceMultiplier = 1;
    minorDivisions = 5;
  } else if (fraction <= 2) {
    niceMultiplier = 2;
    minorDivisions = 4;
  } else if (fraction <= 5) {
    niceMultiplier = 5;
    minorDivisions = 5;
  } else {
    niceMultiplier = 10;
    minorDivisions = 5;
  }

  const majorInUnit = niceMultiplier * magnitude;
  const majorStepMm = Math.max(1, unitToMm(majorInUnit, unit));

  return { majorStepMm, minorDivisions };
}

export function formatRulerLabel(mm: number, unit: MeasurementUnit): string {
  // Fix floating point noise near zero
  const cleanMm = Math.abs(mm) < 1e-4 ? 0 : mm;
  const val = mmToUnit(cleanMm, unit);
  const rounded = Math.round(val * 1000) / 1000;
  if (rounded === 0) return "0";
  if (unit === "m" || unit === "ft" || unit === "in") {
    return `${rounded}${unit}`;
  }
  if (unit === "cm") {
    return `${Number(rounded.toFixed(1))}cm`;
  }
  return `${Math.round(rounded)}`;
}

export function getUnitStepInput(unit: MeasurementUnit): number {
  switch (unit) {
    case "mm":
      return 10;
    case "cm":
      return 5;
    case "m":
      return 0.05;
    case "ft":
      return 0.1;
    case "in":
      return 1;
  }
}
