"use client";

import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Input } from "@/components/ui/input";
import { finishPlotResize, previewPlotResize } from "@/lib/commands/plotResizeCommand";
import { plotMeasurements, scalePlot } from "@/lib/geometry/plot";
import { defaultPlotAreaUnit, parseReferenceLength, plotAreaInUnit } from "@/lib/measurements/referenceScale";
import { formatWallDimension } from "@/lib/measurements/wallDimensions";
import { mmToUnit } from "@/lib/measurements/units";
import { useEditorStore } from "@/store/editorStore";
import type { PlotObject } from "@/types/objects";
import { PLOT_AREA_UNITS, type MeasurementUnit, type PlotAreaUnit } from "@/types/project";

export function PlotSizePanel({ plot, unit, initialAreaUnit, disabled }: {
  plot: PlotObject; unit: MeasurementUnit; initialAreaUnit?: PlotAreaUnit; disabled: boolean;
}) {
  const [areaUnit, setAreaUnit] = useState(initialAreaUnit ?? defaultPlotAreaUnit(unit));
  const [edit, setEdit] = useState<{ name: string; text: string; invalid: boolean } | null>(null);
  const displayed = useEditorStore(s => s.plotResizePreview?.source === plot ? s.plotResizePreview.next : plot);
  const original = plotMeasurements(plot);
  const live = displayed === plot ? original : plotMeasurements(displayed);

  useEffect(() => () => finishPlotResize(plot, true), [plot]);

  function field(name: string, value: number, originalValue: number, area = false) {
    const editing = edit?.name === name;
    const label = `${name} (${area ? areaUnit : unit})`;
    return <label className="block min-w-0 space-y-1">
      <span className="font-medium text-slate-700">{area ? name : label}</span>
      <Input aria-label={label} disabled={disabled} inputMode="decimal" className="tabular-nums"
        value={editing ? edit.text : Number((area ? value : mmToUnit(value, unit)).toFixed(5))}
        aria-invalid={editing && edit.invalid}
        onFocus={event => event.target.select()}
        onChange={event => {
          const text = event.target.value;
          const factor = area ? Math.sqrt(Number(text) / originalValue)
            : (parseReferenceLength(text, unit)?.mm ?? 0) / originalValue;
          const next = scalePlot(plot, factor);
          setEdit({ name, text, invalid: !next });
          previewPlotResize(plot, next);
        }}
        onBlur={() => {
          if (editing) finishPlotResize(plot);
          setEdit(null);
        }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.stopPropagation();
            finishPlotResize(plot, true);
            event.currentTarget.blur();
          } else if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    </label>;
  }

  return <section className="space-y-3">
    <div className="rounded-md bg-blue-50 px-3 py-2 text-blue-900">
      <h4 className="flex items-center gap-1.5 font-semibold"><LockKeyhole size={13} /> Proportions locked</h4>
      <p className="mt-1 text-2xs leading-4">{disabled
        ? "Unlock the plot and its layer to resize."
        : "Edit one length or the total area to scale all sides together. Press Esc to cancel."}</p>
    </div>
    <div className="grid grid-cols-2 gap-2">
      {field("Width", displayed.width, plot.width)}
      {field("Depth", displayed.depth, plot.depth)}
    </div>
    <div className="grid grid-cols-[1fr_auto] items-end gap-2">
      {field("Total area", plotAreaInUnit(live.areaMm2, areaUnit), plotAreaInUnit(original.areaMm2, areaUnit), true)}
      <select aria-label="Plot area unit" className="h-7 rounded-md border border-slate-200 px-2" value={areaUnit}
        onChange={event => setAreaUnit(event.target.value as PlotAreaUnit)}>
        {PLOT_AREA_UNITS.map(value => <option key={value}>{value}</option>)}
      </select>
    </div>
    {edit?.invalid && <p role="alert" className="text-2xs text-red-700">Enter a positive value that keeps both dimensions at least 1 mm.</p>}
    <p className="flex justify-between gap-2 border-b border-slate-100 pb-2 text-slate-600">
      <span>Perimeter</span><span className="font-medium tabular-nums">{formatWallDimension(live.perimeterMm, unit)}</span>
    </p>
    <div className="grid grid-cols-2 gap-2">
      {live.sides.map((side, i) => <div key={i}>{field(`Side ${i + 1}`, side, original.sides[i])}</div>)}
    </div>
  </section>;
}
