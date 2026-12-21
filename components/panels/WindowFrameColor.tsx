"use client";

import { createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { getOpeningStyleById, windowFrameColor } from "@/lib/openings/styles";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { OpeningObject } from "@/types/objects";

export function WindowFrameColor({ opening }: { opening: OpeningObject }) {
  const layerLocked = useProjectStore((s) => s.project.layers.find((layer) => layer.id === opening.layerId)?.locked);
  const color = windowFrameColor(opening.frameColor, getOpeningStyleById(opening.styleId));
  const commit = (frameColor?: string) => {
    if (opening.locked || layerLocked || frameColor === opening.frameColor) return;
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{
      id: opening.id,
      before: { frameColor: opening.frameColor },
      after: { frameColor },
    }], "Change window frame color"));
  };

  return (
    <fieldset disabled={opening.locked || layerLocked} className="mt-3 space-y-1 disabled:opacity-60">
      <legend className="text-xs font-medium text-slate-600">Frame color</legend>
      <div className="flex items-center gap-2">
        <input type="color" aria-label="Window frame color" value={color}
          className="h-8 w-10 cursor-pointer rounded-md border border-slate-200 bg-white p-0.5"
          onChange={(event) => commit(event.target.value)} />
        <input key={opening.id + color} type="text" aria-label="Window frame hex color"
          defaultValue={color.toUpperCase()} maxLength={7} spellCheck={false}
          className="h-8 min-w-0 flex-1 rounded-md border border-slate-200 px-2 font-mono text-xs uppercase"
          onBlur={(event) => {
            const hex = event.currentTarget.value.trim().replace(/^#/, "");
            if (/^[0-9a-f]{6}$/i.test(hex) && "#" + hex.toLowerCase() !== color.toLowerCase()) {
              commit("#" + hex.toLowerCase());
            } else {
              event.currentTarget.value = color.toUpperCase();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              event.currentTarget.value = color.toUpperCase();
            }
            if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
          }} />
        <button type="button" onClick={() => commit()} disabled={!opening.frameColor}
          className="text-xs font-medium text-blue-700 disabled:text-slate-400">Reset</button>
      </div>
    </fieldset>
  );
}
