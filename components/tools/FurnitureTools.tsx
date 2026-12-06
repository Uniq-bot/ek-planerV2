"use client";

import { useMemo, useState, type SyntheticEvent } from "react";
import Image from "next/image";
import { Armchair, Bath, BedDouble, CookingPot, Lamp, Search, Sofa, Table2, Boxes, Trees } from "lucide-react";
import type { FurnitureCategory } from "@/types/objects";
import { formatLength } from "@/lib/measurements/units";
import { furnitureLibrary, getFurnitureLibraryCategories } from "@/lib/furniture/library";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { cn } from "@/lib/utils";

const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  living: "Living",
  bedroom: "Bedroom",
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  dining: "Dining",
  office: "Office",
  outdoor: "Outdoor",
  storage: "Storage",
  lighting: "Lighting",
  other: "Other",
  custom: "Custom",
};

const CATEGORY_ICONS: Partial<Record<FurnitureCategory, typeof Sofa>> = {
  outdoor: Trees,
  living: Sofa,
  bedroom: BedDouble,
  kitchen: CookingPot,
  bathroom: Bath,
  dining: Table2,
  lighting: Lamp,
  storage: Boxes,
  other: Boxes,
};

function formatDimensions(
  dimensions: { width: number; depth: number; height: number },
  unit: "mm" | "cm" | "m"
): string {
  const values = [dimensions.width, dimensions.depth, dimensions.height]
    .map((dimension) => formatLength(dimension, unit, { includeUnit: false, compact: true }));
  return `${values.join(" × ")} ${unit}`;
}

function revealPreviewFallback(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.classList.add("hidden");
  event.currentTarget.parentElement?.querySelector("[data-preview-fallback]")?.classList.remove("hidden");
}

export function FurnitureTools({ compact = false }: { compact?: boolean }) {
  const [categoryFilter, setCategoryFilter] = useState<FurnitureCategory | "all">("all");
  const [search, setSearch] = useState("");
  const activeTool = useEditorStore((state) => state.activeTool);
  const selectedAssetId = useEditorStore((state) => state.selectedFurnitureAssetId);
  const unit = useProjectStore((state) => state.project.settings.unit);
  const categories = useMemo(() => getFurnitureLibraryCategories(), []);
  const visibleAssets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return furnitureLibrary.filter((asset) => {
      const matchesCategory = categoryFilter === "all" || asset.category === categoryFilter;
      const matchesSearch = !query ||
        asset.name.toLocaleLowerCase().includes(query) ||
        CATEGORY_LABELS[asset.category].toLocaleLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [categoryFilter, search]);

  const selectAsset = (assetId: string) => {
    useEditorStore.getState().setSelectedFurnitureAssetId(assetId);
    useEditorStore.getState().setActiveTool("furniture-asset");
  };

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-1 border-b border-slate-100 py-1.5" aria-label="Furniture library">
        {furnitureLibrary.map((asset) => {
          const Icon = CATEGORY_ICONS[asset.category] ?? Armchair;
          const isActive = activeTool === "furniture-asset" && selectedAssetId === asset.id;
          return (
            <button
              key={asset.id}
              type="button"
              aria-label={`Select ${asset.name}`}
              title={`${asset.name} · ${CATEGORY_LABELS[asset.category]}`}
              onClick={() => selectAsset(asset.id)}
              className={cn(
                "flex h-9 w-9 items-center justify-center overflow-hidden rounded-md border cursor-pointer",
                isActive ? "border-blue-500 bg-blue-50 ring-1 ring-blue-200" : "border-slate-200 bg-white hover:bg-slate-50"
              )}
            >
              <span className="relative flex h-full w-full items-center justify-center">
                <Image src={asset.thumbnail} alt="" width={36} height={36} unoptimized onError={revealPreviewFallback} className="h-full w-full object-contain" />
                <Icon data-preview-fallback className="hidden h-4 w-4 text-slate-500" />
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <section className="border-b border-slate-100 py-2" aria-label="Furniture library" data-testid="furniture-library">
      <div className="flex items-center justify-between px-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Furniture library</h2>
        <span className="text-[10px] text-slate-400">{furnitureLibrary.length} models</span>
      </div>

      <label className="mx-2 mt-2 flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-2 text-slate-400 focus-within:border-blue-400">
        <Search className="h-3.5 w-3.5 shrink-0" />
        <input
          aria-label="Search furniture"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search models"
          className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400"
        />
      </label>

      <div className="mt-2 flex flex-wrap gap-1 px-2 pb-1" aria-label="Furniture categories">
        <button
          type="button"
          onClick={() => setCategoryFilter("all")}
          aria-pressed={categoryFilter === "all"}
          className={cn(
            "shrink-0 rounded-full px-2 py-1 text-[10px] font-medium cursor-pointer",
            categoryFilter === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          )}
        >
          All
        </button>
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setCategoryFilter(category)}
            aria-pressed={categoryFilter === category}
            className={cn(
              "shrink-0 rounded-full px-2 py-1 text-[10px] font-medium cursor-pointer",
              categoryFilter === category ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            {CATEGORY_LABELS[category]}
          </button>
        ))}
      </div>

      <div className="mt-1 flex flex-col gap-1 px-2">
        {visibleAssets.map((asset) => {
          const Icon = CATEGORY_ICONS[asset.category] ?? Armchair;
          const isActive = activeTool === "furniture-asset" && selectedAssetId === asset.id;
          return (
            <button
              key={asset.id}
              type="button"
              data-testid={`furniture-asset-${asset.id}`}
              aria-pressed={isActive}
              onClick={() => selectAsset(asset.id)}
              className={cn(
                "flex min-h-[62px] w-full items-center gap-2 rounded-md border p-1.5 text-left transition-colors cursor-pointer",
                isActive ? "border-blue-300 bg-blue-50 ring-1 ring-blue-200" : "border-transparent hover:border-slate-200 hover:bg-slate-50"
              )}
            >
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-100">
                <Image
                  src={asset.thumbnail}
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  onError={revealPreviewFallback}
                  className="h-full w-full object-contain"
                />
                <Icon data-preview-fallback className="hidden h-4 w-4 text-slate-500" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-slate-800">{asset.name}</span>
                <span className="mt-0.5 block text-[10px] text-slate-500">
                  {CATEGORY_LABELS[asset.category]} · {formatDimensions(asset.defaultDimensionsMm, unit)}
                </span>
              </span>
            </button>
          );
        })}
        {visibleAssets.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-slate-500">No matching furniture models.</p>
        )}
      </div>
      <details className="mx-3 mt-2 text-[10px] text-slate-500">
        <summary className="cursor-pointer">3D model credits</summary>
        <ul className="mt-1 space-y-1 pl-4">
          {furnitureLibrary.map((asset) => (
            <li key={asset.id}>
              {asset.source.platform === "Local" ? (
                <>{asset.name} by {asset.source.creator} · Original project asset</>
              ) : <>
              <a
                href={asset.source.modelUrl}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
              >
                {asset.name} by {asset.source.creator}
              </a>{" "}
              · <a
                href={asset.source.license === "CC-BY-NC-4.0" ? "https://creativecommons.org/licenses/by-nc/4.0/" : "https://creativecommons.org/licenses/by/4.0/"}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
              >
                {asset.source.license === "CC-BY-NC-4.0" ? "CC BY-NC 4.0 · noncommercial" : "CC BY 4.0"}
              </a>
              </>}
            </li>
          ))}
        </ul>
      </details>
      <p className="px-3 pt-2 text-[10px] text-slate-400">Choose a model, then click in the floor plan to place it.</p>
    </section>
  );
}
