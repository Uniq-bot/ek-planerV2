"use client";

import { useState } from "react";
import {
  AirVent, Bell, Camera, CircleDot, Fan, Gauge, Lamp, LampCeiling, Lightbulb, Network,
  PanelTop, Plug, Plus, Search, ShieldAlert, SlidersHorizontal, ToggleLeft, Usb, Zap,
  type LucideIcon,
} from "lucide-react";
import { ELECTRICAL_CATALOG, ELECTRICAL_GROUPS, getElectricalCatalogItem, type ElectricalGroup } from "@/lib/electrical/catalog";
import type { ElectricalVariant } from "@/types/objects";
import { useEditorStore } from "@/store/editorStore";
import { FurnitureTools } from "./FurnitureTools";

const icons: Record<ElectricalVariant, LucideIcon> = {
  "ceiling-light": LampCeiling, "recessed-light": CircleDot, "pendant-light": Lightbulb,
  "linear-light": PanelTop, "wall-sconce": Lamp, "ceiling-fan": Fan, "exhaust-fan": Fan, "split-ac": AirVent,
  "single-switch": ToggleLeft, "double-switch": SlidersHorizontal, "dimmer-switch": Gauge, "smart-switch": Zap,
  "duplex-outlet": Plug, "gfci-outlet": Plug, "usb-outlet": Usb, "weatherproof-outlet": Plug,
  "smoke-alarm": ShieldAlert, "co-alarm": ShieldAlert, "doorbell": Bell, "security-camera": Camera,
  "distribution-panel": PanelTop, "data-jack": Network,
};

export function ElectricalCatalog({ onPlace }: { onPlace?: () => void }) {
  const [group, setGroup] = useState<ElectricalGroup | "All">("All");
  const [search, setSearch] = useState("");
  const selected = useEditorStore((state) => state.selectedElectricalVariant);
  const active = useEditorStore((state) => state.activeTool);
  const select = useEditorStore((state) => state.selectElectricalVariant);
  const chosen = getElectricalCatalogItem(selected);
  const query = search.trim().toLowerCase();
  return <section aria-label="Electrical fixtures" className="space-y-3 px-3 pb-4 pt-1">
    <label className="flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 focus-within:border-blue-400">
      <Search aria-hidden="true" className="size-4 text-slate-500" />
      <input aria-label="Search electrical fixtures" value={search} onChange={(event) => setSearch(event.target.value)}
        placeholder="Search fixtures" className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-slate-500" />
    </label>
    <div aria-label="Electrical categories" className="flex flex-wrap gap-1.5">
      {(["All", ...ELECTRICAL_GROUPS] as const).map((category) =>
        <button type="button" key={category} onClick={() => setGroup(category)} aria-pressed={group === category}
          className="rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50 aria-pressed:border-blue-200 aria-pressed:bg-blue-50 aria-pressed:text-blue-900">{category}</button>
      )}
    </div>
    {chosen && active === chosen.tool && <p role="status" className="rounded-md bg-blue-50 px-2.5 py-2 text-xs text-blue-950">
      {chosen.name} selected. {chosen.mount === "wall" ? "Click near a wall face to place it." : "Click on the plan to place it overhead."}
    </p>}
    {ELECTRICAL_GROUPS.filter((key) => group === "All" || group === key).map((key) => {
      const fixtures = ELECTRICAL_CATALOG.filter((item) => item.group === key &&
        (!query || [item.name, item.description, item.group, item.id].some((value) => value.toLowerCase().includes(query))));
      if (!fixtures.length) return null;
      return <section key={key} aria-label={key}>
        <h3 className="mb-1.5 text-xs font-semibold text-slate-700">{key}</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {fixtures.map((item) => {
            const Icon = icons[item.id];
            return <button key={item.id} type="button" title={item.description} aria-label={`Place ${item.name}`}
              aria-pressed={selected === item.id && active === item.tool}
              onClick={() => { select(item.id); onPlace?.(); }}
              className="group relative flex min-h-24 min-w-0 flex-col items-start gap-1 rounded-md border border-slate-200 bg-white p-2 text-left hover:border-slate-400 aria-pressed:border-blue-400 aria-pressed:bg-blue-50">
              <Icon className="mb-0.5 size-5" style={{ color: item.color }} aria-hidden="true" />
              <Plus className="absolute right-2 top-2 size-3.5 text-slate-500" aria-hidden="true" />
              <span className="text-xs font-semibold leading-tight text-slate-900">{item.name}</span>
              <span className="text-[11px] leading-tight text-slate-500">{item.mount === "wall" ? "Wall mount" : "Ceiling mount"}</span>
            </button>;
          })}
        </div>
      </section>;
    })}
    {(group === "All" || group === "Lighting") && <FurnitureTools mode="lighting" searchQuery={search} onPlace={onPlace} />}
    <p className="text-xs leading-relaxed text-slate-500">Select a switch on the plan to link its lights. Other items are placement models, not a wiring diagram.</p>
  </section>;
}
