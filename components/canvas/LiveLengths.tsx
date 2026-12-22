import { useMemo } from "react";
import type { PlanObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";
import type { DrawingDraftState } from "./DrawingPreviewLayer";
import { draftEnd, newWallSpan, wallLengths, wallRun } from "@/lib/measurements/liveDimensions";
import { formatWallDimension } from "@/lib/measurements/wallDimensions";
import { unitToMm } from "@/lib/measurements/units";

export function LiveLengths({ project, preview, selected, draft }: {
  project: ProjectData;
  preview: Map<string, PlanObject>;
  selected: Set<string>;
  draft: DrawingDraftState | null;
}) {
  const { objects, activeFloorId, settings: { unit } } = project;
  const lengths = useMemo(() => wallLengths(
    preview.size ? objects.map(obj => preview.get(obj.id) ?? obj) : objects,
    activeFloorId, selected
  ), [objects, activeFloorId, preview, selected]);
  const start = draft?.points.at(-1);
  const end = draft?.tool === "wall" && start && draft.currentPoint
    ? draftEnd("wall", start, draft.currentPoint, unitToMm(Number(draft.typedDimension), unit))
    : null;
  const run = end && draft ? wallRun(draft.points, end) : null;
  const rows: [string, number][] = [];
  if (run) rows.push(["Segment", run.segment], ["Chain", run.chain]);
  else if (lengths.selection) rows.push(["Selected", lengths.selection]);
  const pending = start && end ? newWallSpan(start, end, objects, activeFloorId) : 0;
  rows.push(["Floor", lengths.floor + pending]);
  if (project.floors.length > 1) rows.push(["All floors", lengths.project + pending]);
  return (
    <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-5rem)] rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[11px] text-slate-700 shadow-sm">
      <p className="font-semibold text-slate-900">Wall centerlines{pending > 0 && " · preview"}</p>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 tabular-nums">
        {rows.map(([label, value]) => <div key={label} className="contents">
          <dt>{label}</dt><dd className="text-right font-medium text-blue-700">{formatWallDimension(value, unit)}</dd>
        </div>)}
      </dl>
    </div>
  );
}
