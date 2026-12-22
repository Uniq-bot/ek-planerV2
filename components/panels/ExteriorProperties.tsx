"use client";

import { useId, useMemo, useState } from "react";
import { Box, Copy, Lock, Trash2, Unlock } from "lucide-react";
import { isWallObject, type PlanObject, type RoofObject, type RoofStyle, type TerraceObject } from "@/types/objects";
import { exteriorBaseElevation, exteriorLocalOutline, exteriorOutlineFrame, ROOF_STYLES, terraceHasRailing, terraceKind } from "@/lib/geometry/exterior";
import { pointInPolygon } from "@/lib/geometry/floorOpening";
import { detectClosedWallLoops } from "@/lib/geometry/wallJoins";
import { polygonAreaMm2 } from "@/lib/geometry/math";
import { createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { actionDeleteSelection, actionDuplicateSelection } from "@/lib/interactions/editorActions";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import { FloorTexturePicker } from "./FloorTexturePicker";

export function NumberField({ label, value, unit, min = -100000, max = 100000, step = 0.1, onChange }: {
  label: string; value: number; unit?: string; min?: number; max?: number; step?: number; onChange: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() && Number.isFinite(Number(draft))) onChange(Math.min(max, Math.max(min, Number(draft))));
    setDraft(null);
  };
  return <label htmlFor={id} className="block space-y-1 text-2xs text-slate-600">
    <span className="flex justify-between"><span>{label}</span><span className="text-slate-400">{unit}</span></span>
    <input id={id} type="number" min={min} max={max} step={step} value={draft ?? Number(value.toFixed(4))}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.preventDefault(); setDraft(null); } }}
      className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 font-mono text-xs text-slate-800 outline-none focus:border-blue-500" />
  </label>;
}

function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input aria-label="Object name" value={draft ?? value} onChange={(e) => setDraft(e.target.value)}
    onBlur={() => { const next = (draft ?? value).trim(); if (next && next !== value) onChange(next); setDraft(null); }}
    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.preventDefault(); setDraft(null); } }}
    className="h-8 w-full rounded-md border border-slate-200 px-2 text-xs" />;
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="flex items-center justify-between gap-2 text-2xs text-slate-600">
    {label}<span className="flex items-center gap-1.5 font-mono text-2xs text-slate-400">{value}
      <input aria-label={label} type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-white p-0.5" />
    </span>
  </label>;
}

export function RoofPreview({ style, color = "#9b4b35" }: { style: RoofStyle; color?: string }) {
  const flat = ["flat-concrete", "timber-deck", "pergola"].includes(style);
  const shed = style === "shed" || style === "metal-sheet";
  return <svg viewBox="0 0 110 66" aria-hidden="true" className="h-14 w-full">
    <path d="M16 35 59 21 95 35 53 52Z" fill="#ecece9" />
    <path d="M16 35 53 52 53 64 16 47Z" fill="#b4b4b0" />
    <path d="M53 52 95 35 95 47 53 64Z" fill="#d2d2ce" />
    {flat ? <path d="M10 32 59 16 101 32 53 52Z" fill={color} /> : shed ? <>
      <path d="M10 16 59 1 101 32 53 52Z" fill={color} />
      <path d="M10 16 53 52 16 35Z" fill="#e1dfd8" />
    </> : <>
      <path d={style === "hip" ? "M10 33 36 14 76 14 101 33 53 53Z" : "M10 33 41 4 101 32 69 51Z"} fill={color} />
      <path d={style === "hip" ? "M10 33 36 14 53 53Z" : "M10 33 41 4 53 53Z"} fill={style === "hip" ? "#00000025" : "#dedbd2"} />
    </>}
    {style === "pergola" && [0,1,2,3,4,5,6].map((i) => <path key={i} d={`M${14+i*6.8} ${32-i*2.2} l39 18`} stroke="#fafaf9" strokeWidth="3.3" />)}
    {(style === "metal-sheet" || style === "timber-deck") && [0,1,2,3,4].map((i) => <path key={i} d={`M${21+i*8} ${style === "metal-sheet" ? 12-i*2.4 : 28-i*2.5} l39 ${style === "metal-sheet" ? 34 : 18}`} stroke="#ffffff40" strokeWidth="1.2" />)}
  </svg>;
}

export function ExteriorProperties({ object: obj, in3D = false }: { object: RoofObject | TerraceObject; in3D?: boolean }) {
  const project = useProjectStore((s) => s.project);
  const floor = project.floors.find((f) => f.id === (obj.floorId ?? project.activeFloorId)) ?? project.floors[0];
  const fitOutline = useMemo(() => {
    if (obj.type !== "roof" || obj.cutout) return undefined;
    const visibleLayerIds = new Set(project.layers.filter(layer => layer.visible).map(layer => layer.id));
    const walls = project.objects.filter(isWallObject).filter(wall =>
      wall.visible && visibleLayerIds.has(wall.layerId) && (wall.floorId ?? floor.id) === floor.id
    );
    return detectClosedWallLoops(walls)
      .filter(loop => pointInPolygon(obj, loop.centerlinePolygon))
      .sort((a, b) => b.areaMm2 - a.areaMm2)[0]?.centerlinePolygon;
  }, [obj, floor.id, project.layers, project.objects]);
  const layerLocked = project.layers.find((l) => l.id === obj.layerId)?.locked;
  const locked = obj.locked || layerLocked;
  const commit = (patch: Partial<RoofObject> | Partial<TerraceObject>) => {
    const before = Object.fromEntries(Object.keys(patch).map((key) => [key, (obj as unknown as Record<string, unknown>)[key]]));
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{ id: obj.id, before, after: patch as Partial<PlanObject> }], `Edit ${obj.name}`));
  };
  const base = exteriorBaseElevation(obj, project.objects, project.floors, project.activeFloorId);
  const isSlab = obj.type === "terrace" && obj.surfaceType === "slab";
  const name = obj.type === "roof" ? "Roof" : isSlab ? "Slab" : terraceKind(obj, floor.elevationMm) === "balcony" ? "Balcony" : "Terrace";
  const field = (label: string, value: number, onChange: (n: number) => void, unit = "m", min = 0, max = 100000) =>
    <NumberField label={label} value={value} onChange={onChange} unit={unit} min={min} max={max} />;
  return <div className="space-y-4 p-3 text-xs" data-testid="exterior-properties">
    <div className="flex items-start justify-between border-b border-slate-100 pb-3">
      <div><div className="text-2xs font-semibold uppercase tracking-wider text-blue-600">{name}</div>
        <h3 className="mt-1 font-semibold text-slate-900">{obj.name}</h3>
        <p className="mt-1 text-2xs text-slate-500">{(polygonAreaMm2(exteriorLocalOutline(obj))/1e6).toFixed(2)} m² · {obj.outline.length} corners</p></div>
      <div className="flex gap-1">
        <button aria-label={obj.locked ? "Unlock object" : "Lock object"} className="rounded p-1.5 hover:bg-slate-100" onClick={() => commit({ locked: !obj.locked })}>{obj.locked ? <Lock size={13}/> : <Unlock size={13}/>}</button>
        <button aria-label="Duplicate object" disabled={locked} className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-40" onClick={() => { useEditorStore.getState().setSelectedIds([obj.id]); actionDuplicateSelection(); }}><Copy size={13}/></button>
        <button aria-label="Delete object" disabled={locked} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40" onClick={() => { useEditorStore.getState().setSelectedIds([obj.id]); actionDeleteSelection(); }}><Trash2 size={13}/></button>
      </div>
    </div>
    {!in3D && <button className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-slate-800 font-medium text-white hover:bg-slate-700" onClick={() => {
      const editor = useEditorStore.getState(); editor.setSelectedIds([obj.id]); editor.setActiveTool("select"); editor.setWorkspaceMode("3d");
    }}><Box size={14}/>See in 3D</button>}
    <fieldset disabled={locked} className="space-y-4 disabled:opacity-60">
      <label className="block space-y-1 text-2xs text-slate-600">Name<NameField key={obj.id} value={obj.name} onChange={(name) => commit({ name })} /></label>
      {obj.type === "roof" ? <>
        <div><h4 className="mb-2 font-semibold text-slate-800">Roof catalog</h4><div className="grid grid-cols-2 gap-2">
          {ROOF_STYLES.map((style) => <button key={style.id} type="button" aria-pressed={obj.roofStyle === style.id} onClick={() => commit({ roofStyle: style.id, finish: style.finish, color: style.color })}
            className={`rounded-lg border p-2 text-center transition-colors ${obj.roofStyle === style.id ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500" : "border-slate-200 bg-stone-50 hover:border-slate-400"}`}>
            <RoofPreview style={style.id} color={style.color}/><span className="block text-2xs font-semibold text-slate-800">{style.name}</span><span className="mt-1 block text-[9px] leading-3 text-slate-500">{style.description}</span>
          </button>)}
        </div></div>
        {!["flat-concrete", "timber-deck", "pergola"].includes(obj.roofStyle) && <div className="space-y-2">
          {field("Pitch", obj.pitchDeg, (pitchDeg) => commit({ pitchDeg }), "°", 0, 70)}
          <input aria-label="Roof pitch slider" type="range" min="0" max="70" value={obj.pitchDeg} onChange={(e) => commit({ pitchDeg: Number(e.target.value) })} className="w-full accent-blue-600" />
        </div>}
        {obj.roofStyle === "gable" && <label className="block space-y-1 text-2xs text-slate-600">
          Ridge direction
          <select aria-label="Ridge direction" value={obj.ridgeAxis ?? "auto"}
            onChange={e => commit({ ridgeAxis: e.target.value === "auto" ? undefined : e.target.value as RoofObject["ridgeAxis"] })}
            className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs">
            <option value="auto">Automatic (longer side)</option><option value="x">Along local width</option><option value="y">Along local depth</option>
          </select>
        </label>}
        {obj.cutout && <p className="text-2xs leading-4 text-slate-500">This roof includes a dormer opening. Regenerate the house to resize the dormer and its opening together.</p>}
        {field("Overhang", obj.overhangMm/10, (n) => commit({ overhangMm: n*10 }), "cm", 0, 200)}
        <label className="flex items-center justify-between gap-2 text-2xs text-slate-600">Match nearby wall height<input type="checkbox" checked={obj.autoElevation} onChange={(e) => commit({ autoElevation: e.target.checked, elevationMm: base - floor.elevationMm })} className="accent-blue-600"/></label>
        {field("Eave height above level", (base-floor.elevationMm)/1000, (n) => commit({ autoElevation: false, elevationMm: n*1000 }), "m", -100)}
        <p className="text-2xs leading-4 text-slate-500">{obj.autoElevation
          ? "Uses walls along the roof outline, or this level’s ceiling height if none match."
          : "Custom eave height on this level."}</p>
        {fitOutline && <button type="button"
          className="w-full rounded-md border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          onClick={() => commit({ ...exteriorOutlineFrame(fitOutline), autoElevation: true })}>
          Fit outline to walls
        </button>}
        <label className="block space-y-1 text-2xs text-slate-600">Finish<select aria-label="Roof finish" value={obj.finish} onChange={(e) => commit({ finish: e.target.value as RoofObject["finish"] })} className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs">
          <option value="tiles">Roof tiles</option><option value="metal">Metal panels</option><option value="concrete">Concrete</option><option value="timber">Timber boards</option>
        </select></label>
        <ColorField label="Roof colour" value={obj.color} onChange={(color) => commit({ color })}/>
        <ColorField label="Edge colour" value={obj.edgeColor} onChange={(edgeColor) => commit({ edgeColor })}/>
      </> : isSlab ? <>
        <div className="space-y-2">
          <h4 className="font-semibold text-slate-800">Slab elevation</h4>
          <p className="text-2xs text-slate-500">The top is measured from {floor.name}. Thickness extends downward.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="rounded border border-slate-200 px-2 py-2 text-2xs hover:bg-slate-50" onClick={() => commit({ elevationMm: 0 })}>At floor level</button>
            <button type="button" className="rounded border border-slate-200 px-2 py-2 text-2xs hover:bg-slate-50" onClick={() => commit({ elevationMm: floor.defaultCeilingHeightMm + obj.height })}>Above ceiling</button>
          </div>
          {field("Top above level", obj.elevationMm/1000, (n) => commit({ elevationMm: n*1000 }))}
        </div>
        <FloorTexturePicker textureId={obj.floorTextureId} onChange={(floorTextureId) => commit({ floorTextureId })}/>
        <ColorField label="Slab colour" value={obj.color} onChange={(color) => commit({ color })}/>
        <p className="text-2xs text-slate-500">Walls, existing floors and stair openings are kept clear automatically in 3D, including when you adjust the slab height.</p>
      </> : <>
        <div><h4 className="mb-2 font-semibold text-slate-800">Type</h4><div className="grid grid-cols-3 gap-1">
          {(["auto", "terrace", "balcony"] as const).map((surfaceType) => <button key={surfaceType} aria-pressed={obj.surfaceType === surfaceType} onClick={() => commit({ surfaceType })}
            className={`rounded-md border px-1 py-2 text-2xs capitalize ${obj.surfaceType === surfaceType ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200"}`}>{surfaceType === "auto" ? `Auto (${name})` : surfaceType}</button>)}
        </div></div>
        {field("Raised above level", obj.elevationMm/1000, (n) => commit({ elevationMm: n*1000 }))}
        <FloorTexturePicker textureId={obj.floorTextureId} onChange={(floorTextureId) => commit({ floorTextureId })}/>
        <ColorField label="Floor colour" value={obj.color} onChange={(color) => commit({ color })}/>
        <div className="space-y-3 border-t border-slate-100 pt-3"><h4 className="font-semibold text-slate-800">Railing</h4>
          <label className="block space-y-1 text-2xs text-slate-600">Style<select aria-label="Railing style" value={obj.railingStyle} onChange={(e) => commit({ railingStyle: e.target.value as TerraceObject["railingStyle"] })} className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs">
            <option value="none">No railing</option><option value="glass">Frameless glass</option><option value="vertical-metal">Vertical metal</option><option value="horizontal-bars">Horizontal bars</option><option value="wood">Timber balusters</option><option value="solid">Solid parapet</option>
          </select></label>
          {obj.railingStyle !== "none" && <>
            {field("Railing height", obj.railingHeightMm/1000, (n) => commit({ railingHeightMm: n*1000 }), "m", 0.3, 2)}
            <div className="flex gap-1">{[900,1000,1100].map((h) => <button key={h} aria-pressed={obj.railingHeightMm === h} onClick={() => commit({ railingHeightMm: h })} className={`flex-1 rounded border py-1 text-2xs ${obj.railingHeightMm === h ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200"}`}>{(h/1000).toFixed(2)} m</button>)}</div>
            <ColorField label="Railing colour" value={obj.railingColor} onChange={(railingColor) => commit({ railingColor })}/>
            <div><p className="mb-2 text-2xs text-slate-500">Toggle railing on each numbered edge</p><div className="flex flex-wrap gap-1">{obj.outline.map((_, i) => <button key={i} aria-label={`Railing edge ${i+1}`} aria-pressed={obj.railingEdges[i]} onClick={() => commit({ railingEdges: obj.outline.map((_, j) => i === j ? !obj.railingEdges[j] : obj.railingEdges[j] ?? true) })} className={`h-7 w-7 rounded border ${obj.railingEdges[i] ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-400"}`}>{i+1}</button>)}</div></div>
            {!terraceHasRailing(obj, floor.elevationMm) && <p className="rounded bg-amber-50 p-2 text-2xs leading-4 text-amber-800">Railing appears from 45 cm above ground, or choose Balcony to show it at any height.</p>}
          </>}
        </div>
      </>}
      <div className="space-y-3 border-t border-slate-100 pt-3"><h4 className="font-semibold text-slate-800">Dimensions & position</h4>
        <div className="grid grid-cols-2 gap-2">{field("Width", obj.width/1000, (n) => commit({ width: n*1000 }), "m", 0.2)}{field("Depth", obj.depth/1000, (n) => commit({ depth: n*1000 }), "m", 0.2)}</div>
        {field("Thickness", obj.height/1000, (n) => commit({ height: n*1000 }), "m", 0.02, 0.6)}
        <div className="grid grid-cols-2 gap-2">{field("Position X", obj.x/1000, (n) => commit({ x: n*1000 }), "m", -100000)}{field("Position Y", obj.y/1000, (n) => commit({ y: n*1000 }), "m", -100000)}</div>
        {field("Rotation", obj.rotation, (rotation) => commit({ rotation }), "°", -360, 360)}
        <p className="text-2xs leading-4 text-slate-400">{isSlab ? "Drag the slab to move. In 2D, use the resize handles to adjust width and depth separately or the rotation handle to turn it. In 3D, use G, R and S." : "Drag the outline to move. In 2D, drag corner handles to reshape. In 3D, use G to move, R to rotate and S to scale."}</p>
      </div>
    </fieldset>
  </div>;
}
