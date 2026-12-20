import type { MeasurementUnit } from "@/types/project";
import { getEffectiveScale } from "@/lib/geometry/viewport";
import { formatRulerLabel, getRulerStepMm } from "@/lib/measurements/units";

export function CanvasScaleBar({ zoom, unit }: { zoom: number; unit: MeasurementUnit }) {
  const scale = getEffectiveScale(zoom);
  const { majorStepMm } = getRulerStepMm(scale, unit);
  const label = unit === "mm" ? `${formatRulerLabel(majorStepMm, unit)} mm`
    : formatRulerLabel(majorStepMm, unit).replace(/(cm|m|ft|in)$/, " $1");
  return <div aria-label={`Plan scale: ${label}`}
    className="pointer-events-none absolute bottom-3 left-3 rounded bg-white/90 px-2.5 py-1.5 font-mono text-[9px] leading-tight text-slate-700 shadow-sm">
    <div className="flex h-1.5 overflow-hidden rounded-[1px] border border-slate-600" style={{ width: majorStepMm * scale }}>
      <span className="w-1/2 bg-slate-700" /><span className="w-1/2 bg-white" />
    </div>
    <div className="mt-0.5 flex justify-between whitespace-nowrap"><span>0</span><span>{label}</span></div>
  </div>;
}
