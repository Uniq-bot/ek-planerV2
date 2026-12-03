"use client";

import { Box, Copy, Lock, Trash2, Unlock } from "lucide-react";
import type { FenceObject, PlanObject } from "@/types/objects";
import { FENCE_CATALOG, getFencePreset, isGateStyle } from "@/lib/fences/catalog";
import { fenceLengthMm, fenceLocalPath, fencePosts, validFencePath } from "@/lib/fences/geometry";
import { createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { actionDeleteSelection, actionDuplicateSelection } from "@/lib/interactions/editorActions";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { NumberField } from "./ExteriorProperties";
import { FencePreview } from "@/components/tools/FenceCatalog";
import { toast } from "sonner";

export function FenceProperties({ object, in3D = false }: { object: FenceObject; in3D?: boolean }) {
  const layerLocked = useProjectStore((s) => s.project.layers.find((layer) => layer.id === object.layerId)?.locked);
  const locked = object.locked || layerLocked;
  const gate = isGateStyle(object.fenceStyle);
  const preset = getFencePreset(object.fenceStyle);
  const length = fenceLengthMm(object);
  const commit = (patch: Partial<FenceObject>) => {
    if (layerLocked || (object.locked && patch.locked === undefined)) return;
    const next = { ...object, ...patch };
    if (!validFencePath(fenceLocalPath(next), next.closed)) { toast.error("Keep each fence segment between 0.1 and 200 m."); return; }
    const before = Object.fromEntries(Object.keys(patch).map((key) => [key, object[key as keyof FenceObject]]));
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{ id: object.id, before, after: patch as Partial<PlanObject> }], `Edit ${object.name}`));
  };
  const select = () => useEditorStore.getState().setSelectedIds([object.id]);
  return <div className="space-y-4 p-3 text-xs" data-testid="fence-properties">
    <div className="flex items-start justify-between border-b border-slate-100 pb-3">
      <div><p className="text-[10px] font-semibold uppercase tracking-wider text-blue-600">{gate ? "Gate" : preset.category === "Railings" ? "Railing" : "Fence"}</p><h3 className="mt-1 font-semibold text-slate-900">{object.name}</h3><p className="mt-1 text-[11px] text-slate-500">{(length / 1000).toFixed(2)} m · {fencePosts(object).length} posts</p></div>
      <div className="flex gap-1">
        <button aria-label={object.locked ? "Unlock fence" : "Lock fence"} disabled={layerLocked} onClick={() => commit({ locked: !object.locked })} className="rounded p-1.5 hover:bg-slate-100">{object.locked ? <Lock size={13}/> : <Unlock size={13}/>}</button>
        <button aria-label="Duplicate fence" disabled={locked} onClick={() => { select(); actionDuplicateSelection(); }} className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-40"><Copy size={13}/></button>
        <button aria-label="Delete fence" disabled={locked} onClick={() => { select(); actionDeleteSelection(); }} className="rounded p-1.5 hover:bg-red-50 disabled:opacity-40"><Trash2 size={13}/></button>
      </div>
    </div>
    <FencePreview preset={{ ...preset, color: object.color }}/>
    {!in3D && <button className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-slate-800 text-white" onClick={() => { select(); useEditorStore.getState().setActiveTool("select"); useEditorStore.getState().setWorkspaceMode("3d"); }}><Box size={14}/>See in 3D</button>}
    <fieldset disabled={locked} className="space-y-3 disabled:opacity-60">
      <label className="block space-y-1 text-slate-600">Name<input aria-label="Fence name" key={object.name} defaultValue={object.name} onBlur={(e) => { if (e.target.value.trim()) commit({ name: e.target.value.trim() }); }} className="h-8 w-full rounded border border-slate-200 px-2" /></label>
      <label className="block space-y-1 text-slate-600">Style<select aria-label="Fence style" value={object.fenceStyle} onChange={(e) => {
        const next = getFencePreset(e.target.value as FenceObject["fenceStyle"]);
        commit({ fenceStyle: next.id, color: next.color, thicknessMm: next.thicknessMm, postSpacingMm: next.postSpacingMm, gateOpenAngle: 0,
          name: object.name === preset.name ? next.name : object.name });
      }} className="h-8 w-full rounded border border-slate-200 bg-white px-2">{FENCE_CATALOG.map((p) => <option key={p.id} value={p.id} disabled={isGateStyle(p.id) && (object.path.length !== 2 || object.closed)}>{p.name}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Height" unit="m" value={object.height / 1000} min={0.3} max={4} onChange={(n) => commit({ height: n * 1000 })}/>
        <NumberField label="Length" unit="m" value={length / 1000} min={0.1} max={2000} onChange={(n) => commit({ width: object.width * n * 1000 / length, depth: object.depth * n * 1000 / length })}/>
      </div>
      {!gate && <NumberField label="Maximum post spacing" unit="m" value={object.postSpacingMm / 1000} min={0.4} max={4} onChange={(n) => commit({ postSpacingMm: n * 1000 })}/>}
      <NumberField label="Post thickness" unit="cm" value={object.thicknessMm / 10} min={4} max={60} step={1} onChange={(n) => commit({ thicknessMm: n * 10 })}/>
      <label className="flex items-center justify-between text-slate-600">Fence color<input aria-label="Fence color" type="color" value={object.color} onChange={(e) => commit({ color: e.target.value })} className="h-8 w-12 rounded border border-slate-200 bg-white"/></label>
      {gate ? <NumberField label="Gate opening" unit="°" value={object.gateOpenAngle} min={0} max={110} step={5} onChange={(gateOpenAngle) => commit({ gateOpenAngle })}/> : object.path.length > 2 && <label className="flex items-center justify-between text-slate-600">Closed boundary<input type="checkbox" checked={object.closed} onChange={(e) => commit({ closed: e.target.checked })}/></label>}
      <div className="space-y-3 border-t border-slate-100 pt-3"><h4 className="font-semibold text-slate-800">Position</h4>
        <div className="grid grid-cols-2 gap-2"><NumberField label="Position X" unit="m" value={object.x / 1000} onChange={(n) => commit({ x: n * 1000 })}/><NumberField label="Position Y" unit="m" value={object.y / 1000} onChange={(n) => commit({ y: n * 1000 })}/></div>
        <NumberField label="Raised above level" unit="m" value={object.elevationMm / 1000} min={-10} max={100} onChange={(n) => commit({ elevationMm: n * 1000 })}/>
        <NumberField label="Rotation" unit="°" value={object.rotation} min={-360} max={360} step={1} onChange={(rotation) => commit({ rotation })}/>
      </div>
      <p className="text-[10px] leading-4 text-slate-500">Drag corner handles in 2D to reshape the path. Gates are separate spans: draw them between fence endpoints. Edits support Undo and Redo.</p>
    </fieldset>
  </div>;
}
