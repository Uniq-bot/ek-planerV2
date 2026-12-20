"use client";

import { useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createReferenceImageCommand } from "@/lib/commands/historyCommands";
import { formatPrecisionInput, parsePrecisionInputToMm } from "@/lib/geometry/precision";
import { actionDeleteReferenceImage } from "@/lib/interactions/editorActions";
import {
  formatLandArea, landAreaFromTotal, landAreaMm2, parsePrintScale, parseReferenceLength, plotAreaTotal, plotReferenceWidthMm,
  referenceDistance, referenceWidthMm, referenceGridSizeMm, splitAana, totalAana,
} from "@/lib/measurements/referenceScale";
import { formatLength } from "@/lib/measurements/units";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { Point2D } from "@/types/objects";
import {
  MAX_PLOT_CORNERS, MAX_REFERENCE_WIDTH_MM, MEASUREMENT_UNITS, MIN_REFERENCE_WIDTH_MM, PLOT_AREA_UNITS,
  type LandArea, type MeasurementUnit, type PlanReferenceImage, type PlotAreaUnit,
} from "@/types/project";
import { ReferenceScalePreview } from "./ReferenceScalePreview";

export type ReferenceDraft = Omit<PlanReferenceImage, "widthMm"> & { widthMm?: number };
type Calibration = Pick<PlanReferenceImage, "widthMm" | "plot" | "estimated">;

const methods = [
  ["total", "Plot area"],
  ["area", "Ropani + aana"],
  ["points", "Two points"],
  ["width", "Full width"],
  ["print", "Print scale"],
] as const;
type Method = (typeof methods)[number][0];

// An uncalibrated reference starts at the editor's original placement width.
const previewWidthMm = 8000;
const selectClass = "h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-slate-900 focus-visible:outline-blue-500";
const areaFields = [["ropani", "Ropani"], ["aana", "Aana"], ["paisa", "Paisa"], ["daam", "Daam"]] as const;
const fullImage = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

function areaInputs(area?: LandArea) {
  return {
    ropani: String(area?.ropani || ""), aana: String(area?.aana || ""),
    paisa: String(area?.paisa || ""), daam: String(area?.daam || ""),
  };
}

type AreaDraft = ReturnType<typeof areaInputs> | { total: string; unit: PlotAreaUnit };

function initialMethod(image: ReferenceDraft): Method {
  if (!image.plot) return image.widthMm === undefined ? "total" : "width";
  if (image.plot.areaUnit) return "total";
  const { ropani, paisa, daam } = image.plot.area;
  return ropani || paisa || daam ? "area" : "total";
}

export function ReferenceImageDialog({ image, projectUnit, onClose }: {
  image: ReferenceDraft;
  projectUnit: MeasurementUnit;
  onClose: () => void;
}) {
  const importing = image.widthMm === undefined;
  const gridSizeMm = useProjectStore((s) => s.project.settings.gridSizeMm);
  const lengthInput = useRef<HTMLInputElement>(null);
  const [method, setMethod] = useState<Method>(() => initialMethod(image));
  const [calibration, setCalibration] = useState<Calibration | null>(
    image.widthMm === undefined ? null : { widthMm: image.widthMm, plot: image.plot, estimated: image.estimated }
  );
  const [length, setLength] = useState<string | null>(null);
  const [printScale, setPrintScale] = useState("");
  const [unit, setUnit] = useState<MeasurementUnit>(importing && projectUnit !== "in" ? "ft" : projectUnit);
  const [points, setPoints] = useState<Point2D[]>([]);
  const [boundary, setBoundary] = useState<Point2D[]>(() => {
    const corners = image.plot?.boundary;
    if (!corners || (corners.length === 4 && fullImage.every((p, i) => p.x === corners[i].x && p.y === corners[i].y))) return [];
    return corners;
  });
  const [areaDraft, setAreaDraft] = useState<AreaDraft>(() => areaInputs(image.plot?.area));
  const [areaUnit, setAreaUnit] = useState<PlotAreaUnit>(
    image.plot ? image.plot.areaUnit ?? "aana" : unit === "ft" || unit === "in" ? "ft²" : "m²"
  );
  const [x, setX] = useState<number | null>(image.x);
  const [y, setY] = useState<number | null>(image.y);
  const [opacity, setOpacity] = useState(image.opacity);
  const [visible, setVisible] = useState(image.visible);

  const picking = method === "points";
  const printed = method === "print";
  const tracing = method === "area" || method === "total";
  // Keep the typed value in its original unit so switching units never rescales the image.
  const hasAreaInput = "total" in areaDraft ? !!areaDraft.total : Object.values(areaDraft).some(Boolean);
  const enteredArea = "total" in areaDraft ? landAreaFromTotal(Number(areaDraft.total), areaDraft.unit) : {
    ropani: Number(areaDraft.ropani), aana: Number(areaDraft.aana),
    paisa: Number(areaDraft.paisa), daam: Number(areaDraft.daam),
  };
  const areaMm2 = landAreaMm2(enteredArea);
  const combined = enteredArea.ropani !== 0 || enteredArea.paisa !== 0 || enteredArea.daam !== 0;
  const totalText = "total" in areaDraft && areaDraft.unit === areaUnit ? areaDraft.total
    : hasAreaInput ? String(Number(plotAreaTotal(enteredArea, areaUnit).toPrecision(12))) : "";
  const areaText = "total" in areaDraft ? areaInputs(enteredArea) : areaDraft;
  const area = method === "total" && combined && areaMm2
    ? landAreaFromTotal(totalAana(enteredArea), "aana") : enteredArea;
  const plotDraft = {
    area, areaUnit: method === "area" || areaUnit === "aana" ? undefined : areaUnit,
    boundary: boundary.length ? boundary : fullImage,
  };
  const factor = printed ? parsePrintScale(printScale) : 1;
  const measurement = parseReferenceLength(length ?? "", printed ? "cm" : unit);
  const scaleUnit = printed ? unit : measurement?.unit ?? unit;
  const grid = importing || scaleUnit !== projectUnit ? referenceGridSizeMm(gridSizeMm, scaleUnit) : gridSizeMm;
  const automatic = (picking || method === "width") && length === null;
  const usingArea = tracing || (picking && automatic && (calibration?.plot || !calibration) && hasAreaInput);
  const estimated = automatic && !usingArea && (calibration?.estimated || (picking && !calibration));
  const autoWidth = usingArea ? plotReferenceWidthMm(plotDraft, image.aspectRatio)
    : calibration?.widthMm ?? (estimated ? previewWidthMm : null);
  const measuredMm = picking && autoWidth !== null
    ? referenceDistance(autoWidth, image.aspectRatio, points) : null;
  const widthMm = tracing || (automatic && (!picking || measuredMm !== null)) ? autoWidth
    : measurement && factor !== null
      ? referenceWidthMm(measurement.mm * factor, image.aspectRatio, picking ? points : null)
      : null;
  const plot = usingArea ? plotDraft : widthMm === calibration?.widthMm ? calibration.plot : undefined;
  const displayLength = picking && measuredMm !== null ? formatLength(measuredMm, unit, { includeUnit: false, compact: true })
    : method === "width" && calibration ? formatPrecisionInput(calibration.widthMm, unit) : "";
  const scaleError = usingArea && !areaMm2 && hasAreaInput
    ? "Enter a positive area without negative values."
    : usingArea && areaMm2 && boundary.length >= 3 && !autoWidth ? "Trace the corners in order without crossing or repeating points."
    : picking && usingArea && boundary.length > 0 && boundary.length < 3 ? "Finish marking the plot corners under Plot area."
    : length?.trim() && !measurement ? "Enter a positive length with a supported unit."
    : factor === null && printScale.trim() ? "Enter a scale such as 1:100 or 1 in = 20 ft."
    : picking && points.length === 2 && !referenceDistance(1, image.aspectRatio, points) ? "Choose two different points."
    : widthMm !== null && (!Number.isFinite(widthMm) || widthMm < MIN_REFERENCE_WIDTH_MM || widthMm > MAX_REFERENCE_WIDTH_MM)
      ? "The full image width must be between 0.1 m and 100 m." : null;
  const validPosition = x !== null && y !== null && Number.isFinite(x) && Number.isFinite(y);

  const keepScale = (nextUnit = scaleUnit) => {
    if (!scaleError && widthMm !== null) setCalibration({ widthMm, plot, estimated });
    setUnit(nextUnit);
    setLength(null);
  };

  const changeMethod = (next: Method) => {
    keepScale();
    if (tracing && (!widthMm || scaleError) && hasAreaInput) setCalibration(null);
    if (next === "area" && !combined && areaMm2) {
      setAreaDraft(areaInputs(splitAana(enteredArea.aana)));
    }
    setMethod(next);
  };

  const pick = (point: Point2D) => {
    if (tracing) {
      if (boundary.length < MAX_PLOT_CORNERS) setBoundary([...boundary, point]);
    } else if (points.length === 1) {
      setPoints([points[0], point]);
    } else {
      if (points.length === 2) keepScale();
      setPoints([point]);
    }
  };

  const apply = () => {
    if (scaleError || widthMm === null || !validPosition) return;
    const plotChanged = plot?.areaUnit !== image.plot?.areaUnit || plot?.boundary.length !== image.plot?.boundary.length ||
      plot?.boundary.some((p, i) => p.x !== image.plot?.boundary[i].x || p.y !== image.plot?.boundary[i].y) ||
      areaFields.some(([key]) => plot?.area[key] !== image.plot?.area[key]);
    if (plotChanged || estimated !== !!image.estimated || widthMm !== image.widthMm || x !== image.x || y !== image.y || opacity !== image.opacity ||
      visible !== image.visible || scaleUnit !== projectUnit || grid !== gridSizeMm) {
      useHistoryStore.getState().executeCommand(createReferenceImageCommand(
        { dataUrl: image.dataUrl, aspectRatio: image.aspectRatio, plot, widthMm, x, y, opacity, visible, estimated: estimated || undefined },
        importing ? "Import reference image" : "Adjust reference image",
        scaleUnit, grid
      ));
    }
    const editor = useEditorStore.getState();
    if (visible && editor.activeTool === "select") editor.selectRegion({ kind: "reference" });
    if (importing) toast.success(estimated ? "Imported at estimated size" : "Plan reference imported to scale");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[94dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto"
        onOpenAutoFocus={(event) => { event.preventDefault(); lengthInput.current?.focus(); }}
        onKeyDown={(event) => event.stopPropagation()}>
        <DialogHeader className="pr-6">
          <DialogTitle>Set plan scale</DialogTitle>
          <DialogDescription>
            {tracing ? (boundary.length ? "Click corners in order. Drag a point to adjust it."
              : "The whole image counts unless you mark the plot corners.")
              : printed ? "Use the width on paper and the scale printed on the plan."
              : picking ? "Click two points to fill in the distance. Click again to start a new measurement."
              : "Enter the real width of the entire image, including any margins."}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-3 text-xs text-slate-700" onSubmit={(event) => { event.preventDefault(); apply(); }}>
          <div className="grid grid-cols-[1fr_5.5rem] items-end gap-2 font-medium sm:grid-cols-[9rem_1fr_5.5rem] sm:gap-3">
            <label className="grid gap-1">
              Scale by
              <select className={selectClass} value={method}
                onChange={(event) => changeMethod(event.target.value as Method)}>
                {methods.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <div className="order-last col-span-2 flex min-w-0 flex-wrap items-end gap-2 sm:order-none sm:col-span-1 sm:flex-nowrap">
              {(method === "total" || picking) && <>
                <label className={`grid min-w-0 flex-1 gap-1 ${picking ? "sm:w-28 sm:flex-none" : ""}`}>
                  Total plot area
                  <Input ref={picking ? undefined : lengthInput} type="number" inputMode="decimal" min="0" step="any"
                    className="h-9 tabular-nums" placeholder={picking ? "Optional" : areaUnit === "aana" ? "e.g. 4.5" : areaUnit === "ft²" ? "e.g. 1500" : "e.g. 140"}
                    value={usingArea ? totalText : ""} aria-invalid={usingArea && hasAreaInput && !areaMm2}
                    onChange={(event) => {
                      setAreaDraft({ total: event.target.value, unit: areaUnit });
                      setCalibration(null);
                      setLength(null);
                    }} />
                </label>
                <label className="grid w-[5.5rem] gap-1">
                  Area unit
                  <select className={selectClass} value={areaUnit}
                    onChange={(event) => setAreaUnit(event.target.value as PlotAreaUnit)}>
                    {PLOT_AREA_UNITS.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              </>}
              {method === "area" ? areaFields.map(([key, label]) => (
                <label key={key} className="grid min-w-0 flex-1 gap-1">
                  {label}
                  <Input className="h-9 tabular-nums" type="number" inputMode="decimal" min="0" step="any" placeholder="0"
                    value={areaText[key]} onChange={(event) => {
                      setAreaDraft({ ...areaText, [key]: event.target.value });
                      setAreaUnit("aana");
                    }} />
                </label>
              )) : method !== "total" && (
                <label className={`grid min-w-0 flex-1 gap-1 ${picking ? "basis-full sm:basis-0" : ""}`}>
                  {picking ? "Distance between points" : printed ? `Printed width (${measurement?.unit ?? "cm"})` : "Real-world width"}
                  <Input ref={lengthInput} className="h-9 tabular-nums"
                    placeholder={printed ? "e.g. 21 cm" : picking ? "Select two points" : "e.g. 30 ft 6 in"}
                    value={length ?? displayLength} onChange={(event) => setLength(event.target.value)}
                    onFocus={(event) => event.target.select()}
                    aria-invalid={!!scaleError && factor !== null} autoComplete="off" />
                </label>
              )}
              {printed && <label className="grid min-w-0 flex-1 gap-1">
                Drawing scale
                <Input className="h-9 tabular-nums" placeholder="1:100" value={printScale}
                  onChange={(event) => setPrintScale(event.target.value)}
                  aria-invalid={!!printScale && factor === null} autoComplete="off" />
              </label>}
            </div>
            <label className="grid gap-1">
              Length unit
              <select aria-label="Workspace unit" className={selectClass} value={scaleUnit}
                onChange={(event) => {
                  const nextUnit = event.target.value as MeasurementUnit;
                  if (!printed && measurement && widthMm !== null && !scaleError) {
                    keepScale(nextUnit);
                    return;
                  }
                  if (!printed && measurement) setLength(formatPrecisionInput(measurement.mm, nextUnit));
                  setUnit(nextUnit);
                }}>
                {MEASUREMENT_UNITS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </div>
          <ReferenceScalePreview image={image} points={tracing ? boundary : picking ? points : null}
            outline={tracing} widthMm={scaleError ? null : widthMm}
            previewOnly={estimated} unit={scaleUnit} onPick={pick}
            anchors={picking ? (boundary.length >= 3 ? boundary : calibration?.plot?.boundary) : undefined}
            onMoveCorner={(index, point) => setBoundary(boundary.map((p, i) => i === index ? point : p))} />
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2">
            <p aria-live="polite" className="tabular-nums text-slate-600">
              {scaleError ? <span className="text-red-700">{scaleError}</span>
                : tracing && boundary.length > 0 && boundary.length < 3 ? "Mark at least 3 corners."
                : tracing && !areaMm2 ? "Enter the plot area to set the scale."
                : estimated ? <span className="text-amber-800">Estimate based on {formatLength(autoWidth!, unit)} width. Enter the plot area or a known distance for scale.</span>
                : picking && points.length < 2 ? (points.length ? "Select the second point." : "Select the first point.")
                : printed && !widthMm ? "Example scales include 1:100 and 1 in = 20 ft."
                : widthMm !== null ? <>
                  {tracing && areaMm2 && <span className="block font-medium text-slate-800 sm:inline">
                    {formatLandArea(areaMm2, scaleUnit, plotDraft.areaUnit)}<span className="hidden sm:inline"> · </span>
                  </span>}
                  <span className="inline-block">Image {formatLength(widthMm, scaleUnit)} × {formatLength(widthMm / image.aspectRatio, scaleUnit)}</span>
                </> : "Enter a length in the selected unit or include units such as 30 ft 6 in."}
            </p>
            {tracing && boundary.length > 0 && <div className="ml-auto flex gap-1">
              <Button type="button" size="xs" variant="ghost" onClick={() => setBoundary(boundary.slice(0, -1))}>
                <Undo2 size={14} /> Undo corner
              </Button>
              <Button type="button" size="xs" variant="ghost" onClick={() => setBoundary([])}>Clear</Button>
            </div>}
          </div>
          <details className="border-t border-slate-100 pt-3">
            <summary className="cursor-pointer font-medium">Position and visibility</summary>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className="space-y-1">Origin X ({scaleUnit})
                <Input type="number" step="any" value={x === null ? "" : formatPrecisionInput(x, scaleUnit)}
                  onChange={(e) => setX(parsePrecisionInputToMm(e.target.value, scaleUnit))} />
              </label>
              <label className="space-y-1">Origin Y ({scaleUnit})
                <Input type="number" step="any" value={y === null ? "" : formatPrecisionInput(y, scaleUnit)}
                  onChange={(e) => setY(parsePrecisionInputToMm(e.target.value, scaleUnit))} />
              </label>
              <label className="col-span-2 space-y-1 sm:col-span-1">Opacity · {Math.round(opacity * 100)}%
                <input type="range" min="0.1" max="1" step="0.05" value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))} className="block h-7 w-full accent-blue-600" />
              </label>
            </div>
            {!validPosition && <p role="alert" className="mt-1 text-red-700">Enter both coordinates of the top-left corner.</p>}
            <label className="mt-2 flex items-center gap-2">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="accent-blue-600" />
              Show reference while drafting
            </label>
          </details>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
            {!importing && <Button type="button" variant="ghost" size="sm"
              className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => { actionDeleteReferenceImage(); onClose(); }}>Remove reference</Button>}
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={!!scaleError || widthMm === null || !validPosition}>
              {importing ? (estimated ? "Import estimate" : "Import to scale") : "Apply"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
