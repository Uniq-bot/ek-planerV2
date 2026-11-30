"use client";

import { Grid3x3, Magnet, Ruler } from "lucide-react";
import type { MeasurementUnit } from "@/types/project";
import { formatLength } from "@/lib/measurements/units";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { cn } from "@/lib/utils";

const UNITS: MeasurementUnit[] = ["mm", "cm", "m"];

export function BottomStatusBar() {
  const cursorWorldMm = useEditorStore((s) => s.cursorWorldMm);
  const zoom = useEditorStore((s) => s.zoom);
  const setZoomExact = useEditorStore((s) => s.setZoomExact);
  const activeSnapLabels = useEditorStore((s) => s.activeSnapLabels);

  const settings = useProjectStore((s) => s.project.settings);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  const xDisplay = cursorWorldMm
    ? formatLength(cursorWorldMm.x, settings.unit, { compact: true })
    : "—";
  const yDisplay = cursorWorldMm
    ? formatLength(cursorWorldMm.y, settings.unit, { compact: true })
    : "—";

  return (
    <footer className="flex h-7 shrink-0 items-center justify-between border-t border-slate-200 bg-white px-3 text-[11px] text-slate-600 select-none">
      {/* Left: Cursor coordinates + active snap indicator */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span className="text-slate-400">X</span>
          <span className="min-w-[54px] text-slate-800">{xDisplay}</span>
          <span className="text-slate-400">Y</span>
          <span className="min-w-[54px] text-slate-800">{yDisplay}</span>
        </div>

        <div className="h-3.5 w-px bg-slate-200" />

        <div className="hidden sm:flex items-center gap-1.5 text-slate-500">
          <span>Grid: {formatLength(settings.gridSizeMm, settings.unit)}</span>
          {activeSnapLabels.length > 0 && (
            <span className="rounded bg-blue-50 px-1.5 py-0.2 text-[10px] font-medium text-blue-700">
              Snap: {activeSnapLabels.join(", ")}
            </span>
          )}
        </div>
      </div>

      {/* Right: Unit switcher, Snap status, Grid status, Rulers, Zoom % */}
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded border border-slate-200 bg-slate-50 p-0.5">
          {UNITS.map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => updateSettings({ unit })}
              className={cn(
                "rounded-xs px-1.5 py-0.2 font-mono text-[10px] transition-colors cursor-pointer",
                settings.unit === unit
                  ? "bg-white font-semibold text-blue-600 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              {unit}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => updateSettings({ snapEnabled: !settings.snapEnabled })}
          title="Toggle snapping (N)"
          className={cn(
            "flex items-center gap-1 rounded px-2 py-0.5 transition-colors cursor-pointer",
            settings.snapEnabled
              ? "bg-blue-50 text-blue-700 font-medium"
              : "text-slate-500 hover:bg-slate-100"
          )}
        >
          <Magnet className="h-3 w-3" />
          <span>Snap {settings.snapEnabled ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ showGrid: !settings.showGrid })}
          title="Toggle grid"
          className={cn(
            "flex items-center gap-1 rounded px-2 py-0.5 transition-colors cursor-pointer",
            settings.showGrid
              ? "bg-slate-100 text-slate-800 font-medium"
              : "text-slate-400 hover:bg-slate-100"
          )}
        >
          <Grid3x3 className="h-3 w-3" />
          <span>Grid {settings.showGrid ? "ON" : "OFF"}</span>
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ showRulers: !settings.showRulers })}
          title="Toggle rulers"
          className={cn(
            "hidden md:flex items-center gap-1 rounded px-2 py-0.5 transition-colors cursor-pointer",
            settings.showRulers
              ? "bg-slate-100 text-slate-800 font-medium"
              : "text-slate-400 hover:bg-slate-100"
          )}
        >
          <Ruler className="h-3 w-3" />
          <span>Rulers</span>
        </button>

        <div className="h-3.5 w-px bg-slate-200" />

        <button
          type="button"
          onClick={() => setZoomExact(1)}
          title="Click to reset zoom to 100%"
          className="font-mono font-medium text-slate-700 hover:text-blue-600 tabular-nums cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>
      </div>
    </footer>
  );
}
