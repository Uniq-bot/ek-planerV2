"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { nanoid } from "nanoid";
import { Check, Paintbrush2, Search } from "lucide-react";
import type { WallMaterialAssignment, WallMaterialType } from "@/types/objects";
import { WALL_TEXTURES } from "@/lib/wallTextures/catalog";
import { DEFAULT_WALL_COLOR, makeWallMaterialAssignment } from "@/lib/wallTextures/assignment";
import { Input } from "@/components/ui/input";

const CATEGORY_FILTERS: Array<{ id: "all" | WallMaterialType; label: string }> = [
  { id: "all", label: "All" },
  { id: "paint", label: "Paint" },
  { id: "concrete", label: "Concrete" },
  { id: "brick", label: "Brick" },
  { id: "stone", label: "Stone" },
  { id: "wood", label: "Wood" },
  { id: "wallpaper", label: "Wallpaper" },
  { id: "tiles", label: "Tiles" },
  { id: "other", label: "Other" },
];

function setAssignmentValue<K extends "scaleX" | "scaleY" | "roughness">(
  assignment: WallMaterialAssignment,
  key: K,
  value: number
): WallMaterialAssignment {
  return { ...assignment, [key]: value };
}

export function WallMaterialPicker({
  assignment,
  onChange,
  heading = "Paint & finish",
  surfaceLabel = "Wall material",
}: {
  assignment: WallMaterialAssignment;
  onChange: (assignment: WallMaterialAssignment) => void;
  heading?: string;
  surfaceLabel?: string;
}) {
  const [category, setCategory] = useState<"all" | WallMaterialType>("all");
  const [searchText, setSearchText] = useState("");
  const selectedTexture = WALL_TEXTURES.find(
    (texture) => texture.id === assignment.textureAssetId
  );
  const filteredTextures = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return WALL_TEXTURES.filter((texture) => {
      const categoryMatches = category === "all" || texture.category === category;
      const searchMatches = !query ||
        texture.name.toLowerCase().includes(query) ||
        texture.category.toLowerCase().includes(query);
      return categoryMatches && searchMatches;
    });
  }, [category, searchText]);

  const selectTexture = (textureId: string | null, type: WallMaterialType, scaleX: number, scaleY: number, roughness: number) => {
    onChange(makeWallMaterialAssignment(nanoid(10), textureId, type, { scaleX, scaleY, roughness }));
  };

  const commitNumber = (
    key: "scaleX" | "scaleY" | "roughness",
    value: string,
    input: HTMLInputElement
  ) => {
    const parsed = Number(value);
    const min = key === "roughness" ? 0 : 0.05;
    const max = key === "roughness" ? 1 : 100;
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
      input.value = String(assignment[key]);
      return;
    }
    if (parsed !== assignment[key]) onChange(setAssignmentValue(assignment, key, parsed));
  };

  return (
    <section className="space-y-3 border-t border-slate-100 pt-3">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-slate-600">
          <Paintbrush2 className="h-3.5 w-3.5" />
          {heading}
        </h4>
        <span className="text-2xs text-slate-400">{surfaceLabel}</span>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
        <div className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-slate-400">
          Selected finish
        </div>
        <div className="flex items-center gap-2.5">
          {selectedTexture ? (
            <Image
              src={selectedTexture.previewUrl}
              alt={`${selectedTexture.name} texture preview`}
              width={58}
              height={48}
              unoptimized
              className="h-12 w-14 shrink-0 rounded-md border border-slate-200 object-cover"
            />
          ) : (
            <div
              aria-label="No texture preview"
              className="h-12 w-14 shrink-0 rounded-md border border-slate-200"
              style={{ backgroundColor: assignment.colorTint ?? (assignment.materialType === "concrete" ? DEFAULT_WALL_COLOR : "#D6D3D1") }}
            />
          )}
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-800">
              {selectedTexture?.name ?? "No texture"}
            </div>
            <div className="mt-0.5 text-2xs capitalize text-slate-500">
              {selectedTexture?.category ?? "Default surface finish"}
            </div>
            {selectedTexture && (
              <div className="mt-0.5 text-2xs text-slate-400">
                {assignment.scaleX} × {assignment.scaleY} m repeat
              </div>
            )}
          </div>
          {selectedTexture && <Check className="ml-auto h-4 w-4 shrink-0 text-blue-600" />}
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Search textures"
          aria-label={`Search ${surfaceLabel.toLowerCase()} textures`}
          className="h-8 pl-8 text-2xs"
        />
      </div>

      <div className="flex gap-1 overflow-x-auto pb-1" aria-label="Texture categories">
        {CATEGORY_FILTERS.map((filter) => (
          <button
            key={filter.id}
            type="button"
            onClick={() => setCategory(filter.id)}
            aria-pressed={category === filter.id}
            className={`shrink-0 rounded-full border px-2 py-1 text-2xs transition-colors ${
              category === filter.id
                ? "border-slate-800 bg-slate-800 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => selectTexture(null, assignment.materialType, assignment.scaleX, assignment.scaleY, assignment.roughness)}
          aria-pressed={!assignment.textureAssetId}
          className={`overflow-hidden rounded-lg border text-left transition-colors ${
            !assignment.textureAssetId
              ? "border-blue-600 ring-1 ring-blue-500"
              : "border-slate-200 hover:border-slate-400"
          }`}
        >
          <div className="flex h-[58px] items-center justify-center bg-[linear-gradient(135deg,#eeeae3_25%,#f8f7f4_25%,#f8f7f4_50%,#eeeae3_50%,#eeeae3_75%,#f8f7f4_75%)] bg-[length:14px_14px]">
            <span className="rounded bg-white/90 px-2 py-0.5 text-2xs text-slate-500">Plain</span>
          </div>
          <div className="truncate px-2 py-1.5 text-2xs font-medium text-slate-700">No texture</div>
        </button>

        {filteredTextures.map((texture) => {
          const isSelected = assignment.textureAssetId === texture.id;
          return (
            <button
              key={texture.id}
              type="button"
              onClick={() => selectTexture(
                texture.id,
                texture.category,
                texture.defaultScaleX,
                texture.defaultScaleY,
                texture.defaultRoughness
              )}
              aria-pressed={isSelected}
              title={`Apply ${texture.name}`}
              className={`overflow-hidden rounded-lg border text-left transition-colors ${
                isSelected
                  ? "border-blue-600 ring-1 ring-blue-500"
                  : "border-slate-200 hover:border-slate-400"
              }`}
            >
              <Image
                src={texture.previewUrl}
                alt={`${texture.name} texture`}
                width={128}
                height={58}
                unoptimized
                loading="lazy"
                sizes="128px"
                className="h-[58px] w-full object-cover"
              />
              <div className="flex min-w-0 items-center justify-between gap-1 px-2 py-1.5">
                <span className="truncate text-2xs font-medium text-slate-700">{texture.name}</span>
                <span className="shrink-0 text-[9px] capitalize text-slate-400">{texture.category}</span>
              </div>
            </button>
          );
        })}
      </div>
      {filteredTextures.length === 0 && (
        <p className="rounded-md bg-slate-50 px-2 py-3 text-center text-2xs text-slate-500">
          No textures in this category yet. Add source maps under public/textures.
        </p>
      )}

      <div className="space-y-2 rounded-lg border border-slate-200 p-2.5">
        <div>
          <div className="text-2xs font-semibold text-slate-700">Texture settings</div>
          <p className="mt-0.5 text-2xs text-slate-400">Scale sets the real surface size covered by one repeat.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(["scaleX", "scaleY"] as const).map((key) => (
            <label key={`${assignment.materialId}-${key}`} className="space-y-1">
              <span className="text-2xs text-slate-500">{key === "scaleX" ? "Scale X (m)" : "Scale Y (m)"}</span>
              <input
                key={`${assignment.materialId}-${key}-${assignment[key]}`}
                type="number"
                min={0.05}
                max={100}
                step={0.1}
                defaultValue={assignment[key]}
                aria-label={key === "scaleX" ? "Texture scale X in metres" : "Texture scale Y in metres"}
                onBlur={(event) => commitNumber(key, event.target.value, event.currentTarget)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                className="h-7 w-full rounded-md border border-slate-200 bg-white px-2 font-mono text-2xs text-slate-800 outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-200"
              />
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-2xs text-slate-500">Roughness</span>
            <input
              key={`${assignment.materialId}-roughness-${assignment.roughness}`}
              type="number"
              min={0}
              max={1}
              step={0.05}
              defaultValue={assignment.roughness}
              aria-label="Wall material roughness"
              onBlur={(event) => commitNumber("roughness", event.target.value, event.currentTarget)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className="h-7 w-full rounded-md border border-slate-200 bg-white px-2 font-mono text-2xs text-slate-800 outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-200"
            />
          </label>
          <label className="space-y-1">
            <span className="text-2xs text-slate-500">Color tint</span>
            <input
              type="color"
              value={assignment.colorTint ?? "#ffffff"}
              aria-label="Wall material color tint"
              onChange={(event) => {
                const tint = event.target.value.toLowerCase();
                const withoutTint = { ...assignment };
                delete withoutTint.colorTint;
                onChange(tint === "#ffffff" ? withoutTint : { ...assignment, colorTint: tint });
              }}
              className="h-7 w-full cursor-pointer rounded-md border border-slate-200 bg-white p-0.5"
            />
          </label>
        </div>
      </div>
    </section>
  );
}
