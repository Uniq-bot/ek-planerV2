import { isSimplePolygon, signedPolygonArea } from "@/lib/geometry/floorOpening";
import type { Point2D } from "@/types/objects";
import {
  DEFAULT_PROJECT_SETTINGS, MAX_PLOT_CORNERS, type LandArea, type MeasurementUnit, type PlotAreaUnit, type ReferencePlot,
} from "@/types/project";
import { formatArea, unitToMm } from "./units";

const unitNames = new Map<string, MeasurementUnit>([
  ["ft", "ft"], ["foot", "ft"], ["feet", "ft"], ["'", "ft"],
  ["in", "in"], ["inch", "in"], ["inches", "in"], ['"', "in"],
  ["cm", "cm"], ["centimeter", "cm"], ["centimeters", "cm"],
  ["m", "m"], ["meter", "m"], ["meters", "m"],
  ["mm", "mm"], ["millimeter", "mm"], ["millimeters", "mm"],
]);

/** Omit the default unit when a length must include its own unit. */
export function parseReferenceLength(raw: string, defaultUnit?: MeasurementUnit) {
  const text = raw.trim().toLowerCase().replace(/[′’]/g, "'").replace(/[″”]/g, '"').replace(/metre/g, "meter");
  const match = /^(\d+\/\d+|\d+(?:\.\d*)?|\.\d+)(?:\s*([a-z]+|['"])(.*))?$/.exec(text);
  if (!match) return null;
  const [, value, suffix, remainder] = match;
  const unit = suffix ? unitNames.get(suffix) : defaultUnit;
  if (!unit) return null;
  const [numerator, denominator = 1] = value.split("/").map(Number);
  let mm = unitToMm(numerator / denominator, unit);
  if (remainder) {
    const inches = /^-?\s*(\d+(?:\.\d*)?|\.\d+)\s*(?:in|inch|inches|")$/.exec(remainder.trim());
    if (unit !== "ft" || !inches) return null;
    mm += unitToMm(Number(inches[1]), "in");
  }
  return Number.isFinite(mm) && mm > 0 ? { mm, unit } : null;
}

/** A paper scale needs a physical print width, independent of the image resolution. */
export function parsePrintScale(raw: string) {
  const ratio = /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(raw);
  if (ratio) {
    const factor = Number(ratio[2]) / Number(ratio[1]);
    return Number.isFinite(factor) && factor > 0 ? factor : null;
  }
  const sides = raw.split("=");
  if (sides.length !== 2) return null;
  const paper = parseReferenceLength(sides[0]);
  const actual = parseReferenceLength(sides[1]);
  return paper && actual ? actual.mm / paper.mm : null;
}

/** Points are fractions of each image axis. Measure both deltas in image widths. */
export function referenceDistance(width: number, aspectRatio: number, points: Point2D[]) {
  const [a, b] = points;
  if (!a || !b || aspectRatio <= 0) return null;
  const distance = width * Math.hypot(b.x - a.x, (b.y - a.y) / aspectRatio);
  return Number.isFinite(distance) && distance > 0 ? distance : null;
}

export function referenceWidthMm(distanceMm: number, aspectRatio: number, points: Point2D[] | null) {
  const fraction = points === null ? 1 : referenceDistance(1, aspectRatio, points);
  return fraction ? distanceMm / fraction : null;
}

const squareFeetPerAana = 342.25;
const unitsPerAana: Record<PlotAreaUnit, number> = {
  "ft²": squareFeetPerAana,
  "m²": squareFeetPerAana * unitToMm(1, "ft") ** 2 / unitToMm(1, "m") ** 2,
  aana: 1,
};

export function landAreaFromTotal(value: number, unit: PlotAreaUnit): LandArea {
  return { ropani: 0, aana: value / unitsPerAana[unit], paisa: 0, daam: 0 };
}

export function plotAreaTotal(area: LandArea, unit: PlotAreaUnit) {
  return totalAana(area) * unitsPerAana[unit];
}

export function plotAreaInUnit(areaMm2: number, unit: PlotAreaUnit) {
  return areaMm2 / (squareFeetPerAana * unitToMm(1, "ft") ** 2) * unitsPerAana[unit];
}

export function defaultPlotAreaUnit(unit: MeasurementUnit): PlotAreaUnit {
  return unit === "ft" || unit === "in" ? "ft²" : "m²";
}

export function formatPlotArea(areaMm2: number, unit: MeasurementUnit) {
  const areaUnit = defaultPlotAreaUnit(unit);
  return `${plotAreaInUnit(areaMm2, areaUnit).toFixed(2)} ${areaUnit}`;
}

export function totalAana({ ropani, aana, paisa, daam }: LandArea) {
  return ropani * 16 + aana + paisa / 4 + daam / 16;
}

export function splitAana(total: number): LandArea {
  const ropani = Math.floor(total / 16);
  const aana = Math.floor(total % 16);
  const paisa = Math.floor((total % 1) * 4);
  const daam = Number(((total % 0.25) * 16).toFixed(12));
  return { ropani, aana, paisa, daam };
}

/** One aana is exactly 342.25 square feet. */
export function landAreaMm2(values: LandArea) {
  if (![values.ropani, values.aana, values.paisa, values.daam].every((v) => Number.isFinite(v) && v >= 0)) return null;
  const area = plotAreaTotal(values, "ft²") * unitToMm(1, "ft") ** 2;
  return Number.isFinite(area) && area > 0 ? area : null;
}

export function formatLandArea(areaMm2: number, unit: MeasurementUnit, areaUnit?: PlotAreaUnit) {
  const otherUnit = unit === "m" || areaUnit === "ft²" || areaUnit === "m²" ? "ft" : unit;
  const otherArea = areaMm2 / unitToMm(1, otherUnit) ** 2;
  return `${formatArea(areaMm2)} · ${otherArea.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${otherUnit}²`;
}

/** Use a one-foot grid for imperial imports, leaving custom grid spacing alone. */
export function referenceGridSizeMm(current: number, unit: MeasurementUnit) {
  return current === DEFAULT_PROJECT_SETTINGS.gridSizeMm && (unit === "ft" || unit === "in")
    ? unitToMm(1, "ft") : current;
}

export function plotReferenceWidthMm({ boundary, area }: ReferencePlot, aspectRatio: number) {
  const areaMm2 = landAreaMm2(area);
  if (!areaMm2 || boundary.length > MAX_PLOT_CORNERS || !isSimplePolygon(boundary)) return null;
  // Dividing by the traced fraction restores the full page area, margins included.
  const fraction = Math.abs(signedPolygonArea(boundary));
  const width = Math.sqrt(areaMm2 * aspectRatio / fraction);
  return Number.isFinite(width) && width > 0 ? width : null;
}
