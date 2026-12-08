"use client";

import { useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { FENCE_CATALOG, FENCE_CATEGORIES, type FencePreset } from "@/lib/fences/catalog";
import { useEditorStore } from "@/store/editorStore";

/** Small vector elevations keep catalog previews quick and available offline. */
export function FencePreview({ preset }: { preset: FencePreset }) {
  const id = preset.id;
  const horizontal = ["horizontal-slats", "wpc", "ranch"].includes(id);
  const mesh = id === "wire-mesh" || id === "chain-link";
  const gate = preset.category === "Gates";
  return <svg viewBox="0 0 140 90" role="img" aria-label={`${preset.name} preview`} className="h-20 w-full rounded bg-slate-100">
    <path d="M12 77h116" stroke="#d3d9d3" strokeWidth="4" />
    <g transform="translate(17 13) skewY(7)" fill={preset.color} stroke={preset.color}>
      {id === "gabion" ? <><rect y="3" width="105" height="50" fill="#85857a" />{Array.from({ length: 24 }, (_, i) => <rect key={i} x={i % 8 * 13 + 1} y={Math.floor(i / 8) * 16 + 6} width="10" height="12" rx="3" fill={i % 3 ? "#a6a497" : "#696d64"} stroke="none" />)}</> : id === "glass-railing" ? <><rect y="4" width="105" height="48" fill="#b3d7dc" opacity=".5" stroke="none" /><path d="M0 4h105" strokeWidth="3" /></> : horizontal ? Array.from({ length: id === "ranch" ? 3 : 8 }, (_, i) => <rect key={i} x="0" y={id === "ranch" ? 9 + i * 17 : i * 7} width="105" height={id === "ranch" ? 4 : 5} stroke="none" />) : <>
        <path d="M0 15h105M0 45h105" strokeWidth="3" />
        {Array.from({ length: mesh ? 19 : 13 }, (_, i) => <path key={i} d={id === "chain-link" ? `M${i * 5.5} 4l-15 48m15-48 15 48` : `M${i * (mesh ? 5.5 : 8.5)} 2v51`} strokeWidth={mesh ? 0.7 : id === "wood-privacy" ? 8 : id === "security" || id === "driveway-gate" ? 2 : 4} />)}
        {mesh && Array.from({ length: 7 }, (_, i) => <path key={i} d={`M0 ${5 + i * 7}h105`} strokeWidth=".7" />)}
      </>}
      <path d="M0 0v58M105 0v58" strokeWidth="5" />
      {gate && <><path d="M0 0h105v53H0z" fill="none" strokeWidth="2" /><circle cx="95" cy="30" r="2" fill="#303e39" />{id === "driveway-gate" && <path d="M52 0v53" strokeWidth="3" />}</>}
    </g>
  </svg>;
}

export function FenceCatalog({ embedded = false, onPlace }: { embedded?: boolean; onPlace?: () => void } = {}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const selected = useEditorStore((s) => s.selectedFenceStyle);
  const presets = FENCE_CATALOG.filter((p) => (category === "All" || p.category === category) && `${p.name} ${p.category}`.toLowerCase().includes(query.toLowerCase()));
  return <section className="space-y-3 p-3" aria-label="Fence catalog">
    {!embedded && <><button className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900" onClick={() => useEditorStore.getState().setActiveTool("select")}><ArrowLeft size={13} />All tools</button>
    <div><h2 className="text-sm font-semibold text-slate-900">Fences, Gates & Railings</h2><p className="mt-1 text-2xs text-slate-500">12 styles · adjustable height · 2D & 3D</p></div></>}
    <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-2 text-slate-400"><Search size={14}/><input aria-label="Search fences" placeholder="Search fences, gates, railings…" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-0 flex-1 text-xs text-slate-700 outline-none" /></label>
    <div className="flex flex-wrap gap-1">{["All", ...FENCE_CATEGORIES].map((c) => <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)} className={`rounded-full border px-2 py-1 text-2xs ${category === c ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 text-slate-600"}`}>{c}</button>)}</div>
    <div className="grid grid-cols-2 gap-2">{presets.map((preset) => <button key={preset.id} aria-pressed={selected === preset.id} onClick={() => { const editor = useEditorStore.getState(); editor.setSelectedFenceStyle(preset.id); if (embedded) editor.setActiveTool("fence"); onPlace?.(); }} className={`overflow-hidden rounded-lg border p-1.5 text-center ${selected === preset.id ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "border-slate-200 bg-stone-50 hover:border-slate-400"}`}>
      <FencePreview preset={preset}/><span className="mt-2 block text-2xs font-semibold text-slate-800">{preset.name}</span><span className="mt-1 block font-mono text-[9px] text-slate-500">{(preset.postSpacingMm / 1000).toFixed(2)} m × {(preset.heightMm / 1000).toFixed(2)} m</span>
    </button>)}</div>
    {presets.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No matching fence styles.</p>}
    <p className="sticky bottom-0 rounded-lg border border-blue-100 bg-blue-50 p-2 text-2xs leading-5 text-blue-900">Choose a style, then click points on the plan. Enter or double-click finishes. Click the first point to close a fence. Gates need two endpoints. Esc cancels.</p>
  </section>;
}
