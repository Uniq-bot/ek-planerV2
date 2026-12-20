"use client";

import { Grid3x3, Magnet, Ruler } from "lucide-react";
import { MEASUREMENT_UNITS, type MeasurementUnit } from "@/types/project";
import { formatLength } from "@/lib/measurements/units";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { cn } from "@/lib/utils";

export function BottomStatusBar() {
  const zoom = useEditorStore((s) => s.zoom);
  const setZoomExact = useEditorStore((s) => s.setZoomExact);
  const activeSnapLabels = useEditorStore((s) => s.activeSnapLabels);

  const settings = useProjectStore((s) => s.project.settings);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  return (
    <footer className="flex min-h-9 shrink-0 items-center justify-end border-t border-slate-200 bg-white px-2 text-2xs text-slate-600 select-none sm:justify-between sm:px-3">
      {/* Left: Cursor coordinates + active snap indicator */}
      <div className="hidden min-w-0 items-center gap-2 sm:flex lg:gap-3">
        <CursorCoordinates unit={settings.unit} />

        <div className="h-3.5 w-px bg-slate-200" />

        <div className="hidden items-center gap-1.5 text-slate-500 lg:flex">
          <span>Grid: {formatLength(settings.gridSizeMm, settings.unit)}</span>
          {activeSnapLabels.length > 0 && (
            <span className="rounded bg-blue-50 px-1.5 py-0.2 text-2xs font-medium text-blue-700">
              Snap: {activeSnapLabels.join(", ")}
            </span>
          )}
        </div>
      </div>

      {/* Right: Unit switcher, Snap status, Grid status, Rulers, Zoom % */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <div className="flex items-center rounded border border-slate-200 bg-slate-50 p-0.5">
          {MEASUREMENT_UNITS.map((unit) => (
            <button
              key={unit}
              type="button"
              aria-pressed={settings.unit === unit}
              onClick={() => updateSettings({ unit })}
              className={cn(
                "rounded-xs px-1.5 py-0.2 font-mono text-2xs transition-colors cursor-pointer",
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
          aria-pressed={settings.snapEnabled}
          className={cn(
            "flex items-center gap-1 rounded px-2 py-0.5 transition-colors cursor-pointer",
            settings.snapEnabled
              ? "bg-blue-50 text-blue-700 font-medium"
              : "text-slate-500 hover:bg-slate-100"
          )}
        >
          <Magnet className="h-3 w-3" />
          <span>Snap <span className="hidden min-[25rem]:inline">{settings.snapEnabled ? "ON" : "OFF"}</span></span>
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ showGrid: !settings.showGrid })}
          title="Toggle grid"
          aria-pressed={settings.showGrid}
          className={cn(
            "flex items-center gap-1 rounded px-2 py-0.5 transition-colors cursor-pointer",
            settings.showGrid
              ? "bg-slate-100 text-slate-800 font-medium"
              : "text-slate-400 hover:bg-slate-100"
          )}
        >
          <Grid3x3 className="h-3 w-3" />
          <span>Grid <span className="hidden min-[25rem]:inline">{settings.showGrid ? "ON" : "OFF"}</span></span>
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ showRulers: !settings.showRulers })}
          title="Toggle rulers"
          aria-label="Toggle rulers"
          aria-pressed={settings.showRulers}
          className={cn(
            "flex items-center gap-1 rounded px-2 py-0.5 transition-colors cursor-pointer",
            settings.showRulers
              ? "bg-slate-100 text-slate-800 font-medium"
              : "text-slate-400 hover:bg-slate-100"
          )}
        >
          <Ruler className="h-3 w-3" />
          <span className="hidden md:inline">Rulers</span>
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

function CursorCoordinates({ unit }: { unit: MeasurementUnit }) {
  const cursorWorldMm = useEditorStore((s) => s.cursorWorldMm);
  const xDisplay = cursorWorldMm
    ? formatLength(cursorWorldMm.x, unit, { compact: true })
    : "—";
  const yDisplay = cursorWorldMm
    ? formatLength(cursorWorldMm.y, unit, { compact: true })
    : "—";

  return (
    <div className="flex items-center gap-2 font-mono tabular-nums">
      <span className="text-slate-400">X</span>
      <span className="min-w-[54px] text-slate-800">{xDisplay}</span>
      <span className="text-slate-400">Y</span>
      <span className="min-w-[54px] text-slate-800">{yDisplay}</span>
    </div>
  );
}
