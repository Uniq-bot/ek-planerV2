"use client";

import { ArrowLeft, X } from "lucide-react";
import { FenceCatalog } from "@/components/tools/FenceCatalog";
import { FurnitureTools } from "@/components/tools/FurnitureTools";
import { OpeningStyleCatalog } from "@/components/tools/OpeningStyleCatalog";
import { StairStyleCatalog } from "@/components/tools/StairStyleCatalog";
import { ElectricalCatalog } from "@/components/tools/ElectricalCatalog";
import { TOOL_ICONS } from "@/lib/tools/toolIcons";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/store/editorStore";
import type { FurnitureCategory } from "@/types/objects";
import { getToolDefinition, type ToolId } from "@/types/tools";

export const FURNITURE_GROUP_LABELS: Record<FurnitureCategory, string> = {
  living: "Living", bedroom: "Bedroom", kitchen: "Kitchen", bathroom: "Bathroom",
  dining: "Dining", office: "Office", outdoor: "Outdoor", storage: "Storage",
  lighting: "Lighting", other: "Other", custom: "Custom",
};

export type CatalogId = "door" | "window" | "stairs" | "fence" | "roof" | "terrace" | "slab" | "floor" | "landscape" | "electrical" | "furniture";

export type CatalogSelection = {
  id: CatalogId;
  furnitureCategory?: FurnitureCategory;
};

const CATALOG_DETAILS = {
  door: ["Doors", "Choose a style, then click a wall to place it."],
  window: ["Windows", "Choose a style, then click a wall to place it."],
  stairs: ["Stairs", "Choose a flight, spiral, or custom stair."],
  fence: ["Fences, gates & railings", "Choose a design, then trace its path on the plan."],
  roof: ["Roof", "Choose how to draw a roof. Change its shape and finish in Properties."],
  slab: ["Slab", "Draw a solid slab freely. Adjust its top elevation and thickness in Properties."],
  terrace: ["Balcony & terrace", "Choose a rectangle or trace a custom outline."],
  floor: ["Floor", "Add a slab or draw a region for a separate finish."],
  landscape: ["Landscape", "Place greenery, site features, or paths."],
  electrical: ["Electrical catalog", "Place fixtures, power points, controls, and building services."],
  furniture: ["Furniture catalog", "Choose a model, then click the plan to place it."],
} satisfies Record<CatalogId, readonly [string, string]>;

type ToolCard = { id: ToolId; title?: string; detail?: string };
const BUILT_IN_OPTIONS = {
  slab: [
    { id: "slab-box", title: "Rectangle", detail: "Draw between two opposite corners." },
    { id: "slab-pen", title: "Draw outline", detail: "Click corners for an irregular slab or overhang." },
  ],
  roof: [
    { id: "roof-box", title: "Rectangle", detail: "Click opposite corners of the roof." },
    { id: "roof-pen", title: "Draw outline", detail: "Trace an irregular roof footprint." },
  ],
  terrace: [
    { id: "terrace-box", title: "Rectangle", detail: "Click two opposite corners." },
    { id: "terrace-pen", title: "Draw outline", detail: "Trace a custom balcony or terrace." },
  ],
  floor: [
    { id: "floor-box", title: "Rectangle", detail: "Click two opposite corners." },
    { id: "floor-pen", title: "Draw outline", detail: "Click the corners of a custom footprint." },
  ],
  landscape: [{ id: "tree" }, { id: "plant" }, { id: "outdoor-furniture" }, { id: "path" }],
} satisfies Record<"roof" | "terrace" | "slab" | "floor" | "landscape", ToolCard[]>;

function ToolCards({ options, onPlace }: { options: readonly ToolCard[]; onPlace?: () => void }) {
  const activeTool = useEditorStore((state) => state.activeTool);
  const setActiveTool = useEditorStore((state) => state.setActiveTool);
  return (
    <div className="grid grid-cols-2 gap-2 p-3">
      {options.map(({ id, title, detail }) => {
        const Icon = TOOL_ICONS[id];
        const definition = getToolDefinition(id);
        return (
          <button key={id} type="button" aria-pressed={activeTool === id}
            onClick={() => { setActiveTool(id); onPlace?.(); }}
            className="flex min-h-28 min-w-0 flex-col items-start gap-2 rounded-md border border-slate-200 bg-slate-50/80 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/70 aria-pressed:border-blue-400 aria-pressed:bg-blue-50">
            <Icon aria-hidden="true" className="size-4 text-blue-800" />
            <span className="text-xs font-semibold text-slate-900">{title ?? definition.name}</span>
            <span className="text-xs leading-snug text-slate-600">{detail ?? definition.description}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CatalogSidebar({ selection, inDrawer = false, insetForRuler = false, onClose, onPlace }: {
  selection: CatalogSelection;
  inDrawer?: boolean;
  insetForRuler?: boolean;
  onClose: () => void;
  onPlace?: () => void;
}) {
  const { id, furnitureCategory } = selection;
  const [title, description] = CATALOG_DETAILS[id];
  return (
    <aside
      id="editor-catalog"
      aria-label={title}
      data-catalog={id}
      className={cn(
        "flex min-h-0 flex-col overflow-hidden bg-white",
        inDrawer
          ? "h-full w-full"
          : "absolute bottom-3 top-9  z-30 w-[clamp(15rem,22vw,21rem)] max-w-[calc(100%-3.25rem)] rounded-xl border border-slate-200 shadow-xl shadow-slate-950/15",
        !inDrawer && (insetForRuler ? "left-10" : "left-3"),
      )}
    >
      <header className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-200/80 px-4 py-3">
        <div className="min-w-0">
          {inDrawer && (
            <button type="button" onClick={onClose}
              className="mb-2 inline-flex min-h-7 items-center gap-1.5 text-xs font-medium text-blue-800 hover:underline">
              <ArrowLeft aria-hidden="true" className="size-3.5" /> All tools
            </button>
          )}
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
        </div>
        {!inDrawer && (
          <button type="button" onClick={onClose} aria-label="Close catalog"
            className="grid size-8 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900">
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </header>
      <div key={`${id}:${furnitureCategory ?? "all"}`} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {id === "electrical" && <ElectricalCatalog onPlace={onPlace} />}
        {id === "furniture" && <FurnitureTools initialCategory={furnitureCategory ?? "all"} onPlace={onPlace} />}
        {(id === "door" || id === "window") && <OpeningStyleCatalog kind={id} onPlace={onPlace} />}
        {id === "stairs" && <StairStyleCatalog onPlace={onPlace} />}
        {id === "fence" && <FenceCatalog embedded onPlace={onPlace} />}
        {id in BUILT_IN_OPTIONS && <ToolCards options={BUILT_IN_OPTIONS[id as keyof typeof BUILT_IN_OPTIONS]} onPlace={onPlace} />}
      </div>
    </aside>
  );
}
