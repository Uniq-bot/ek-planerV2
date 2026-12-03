"use client";

import { getFloorTextureById, FLOOR_TEXTURES } from "@/lib/floorTextures/catalog";
import { Label } from "@/components/ui/label";

export function FloorTexturePicker({
  textureId,
  onChange,
}: {
  textureId?: string;
  onChange: (textureId: string | undefined) => void;
}) {
  const selected = getFloorTextureById(textureId);

  return (
    <div className="space-y-1.5">
      <Label htmlFor="floor-texture-select">Floor texture</Label>
      <select
        id="floor-texture-select"
        value={textureId ?? "default"}
        onChange={(event) => onChange(event.target.value === "default" ? undefined : event.target.value)}
        className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
      >
        <option value="default">Default finish</option>
        {(["indoor", "outdoor"] as const).map((category) => (
          <optgroup key={category} label={category === "outdoor" ? "Outdoor · garden & ground" : "Indoor floors"}>
            {FLOOR_TEXTURES.filter((texture) => texture.category === category).map((texture) => (
              <option key={texture.id} value={texture.id}>{texture.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <div className="flex items-center gap-2 rounded-md border border-slate-100 bg-slate-50 p-1.5">
        {selected ? (
          <div
            role="img"
            aria-label={`${selected.name} preview`}
            className="h-10 w-14 rounded border border-slate-200 bg-cover bg-center"
            style={{ backgroundImage: `url(${selected.previewUrl})` }}
          />
        ) : (
          <div className="h-10 w-14 rounded border border-slate-200 bg-gradient-to-br from-amber-100 to-amber-700" />
        )}
        <span className="text-[10px] leading-4 text-slate-500">
          {selected?.name ?? "Built-in finish"} · visible in 2D and 3D
        </span>
      </div>
    </div>
  );
}
