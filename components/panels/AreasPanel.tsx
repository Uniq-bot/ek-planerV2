"use client";

import { useMemo, useState } from "react";
import { getFloorAreaSchedule, type RoomAreaRow } from "@/lib/measurements/areaSchedule";
import { useProjectStore } from "@/store/projectStore";
import { cn } from "@/lib/utils";

type Scope = "floor" | "building";
const formatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const asArea = (mm2: number) => `${formatter.format(mm2 / 1_000_000)} m²`;

function AreaRows({ rows }: { rows: RoomAreaRow[] }) {
  return (
    <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 px-2.5">
      {rows.map((row) => (
        <div key={row.id} className="flex items-start justify-between gap-2 py-2 text-xs">
          <dt className="min-w-0 break-words text-slate-700">{row.name}</dt>
          <dd className="shrink-0 tabular-nums font-medium text-slate-900">{asArea(row.areaMm2)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AreasPanel() {
  const project = useProjectStore((state) => state.project);
  const setActiveFloor = useProjectStore((state) => state.setActiveFloor);
  const [scope, setScope] = useState<Scope>("floor");
  const schedules = useMemo(() => {
    const floors = scope === "floor" ? project.floors.filter((floor) => floor.id === project.activeFloorId) : project.floors;
    return floors.map((floor) => getFloorAreaSchedule(project, floor));
  }, [project, scope]);

  const net = schedules.reduce((sum, schedule) => sum + schedule.netMm2, 0);
  const roomCount = schedules.reduce((sum, schedule) => sum + schedule.enclosed.length, 0);

  return (
    <div className="space-y-4 p-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Area schedule</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">Room area is measured between the inside faces of closed walls.</p>
      </div>
      <div role="group" aria-label="Area scope" className="flex rounded-md bg-slate-100 p-0.5">
        {([["floor", "This floor"], ["building", "All floors"]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={scope === value}
            className={cn("flex-1 rounded-sm py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-blue-600", scope === value ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900")}
            onClick={() => setScope(value)}>{label}</button>
        ))}
      </div>
      <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
        <p className="text-xs font-medium text-blue-800">Net enclosed area</p>
        <output className="mt-1 block text-xl font-semibold tabular-nums text-slate-900">{asArea(net)}</output>
        <p className="mt-1 text-xs text-slate-600">{roomCount} {roomCount === 1 ? "enclosed space" : "enclosed spaces"}</p>
      </div>

      {schedules.map(({ floor, enclosed, outlines, netMm2 }) => (
        <section key={floor.id} aria-label={floor.name} className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-xs font-semibold text-slate-900">{floor.name}</h4>
            {floor.id !== project.activeFloorId && (
              <button type="button" className="shrink-0 text-xs font-medium text-blue-700 hover:underline"
                onClick={() => setActiveFloor(floor.id)}>View floor</button>
            )}
          </div>
          {enclosed.length > 0 ? (
            <>
              <AreaRows rows={enclosed} />
              {scope === "building" && <p className="text-right text-xs text-slate-600">Floor subtotal: {asArea(netMm2)}</p>}
            </>
          ) : <p className="rounded-md border border-dashed border-slate-200 p-2.5 text-xs leading-relaxed text-slate-500">No enclosed rooms. Close a wall outline to calculate its clear area.</p>}
          {outlines.length > 0 && (
            <>
              <p className="pt-1 text-xs font-medium text-slate-700">Draft outlines</p>
              <p className="text-xs leading-relaxed text-slate-500">These aren’t enclosed by walls and don’t count toward the net total.</p>
              <AreaRows rows={outlines} />
            </>
          )}
        </section>
      ))}
      <p className="border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-500">This is not gross floor area. Slabs, finishes and outdoor surfaces are not counted as rooms.</p>
    </div>
  );
}
