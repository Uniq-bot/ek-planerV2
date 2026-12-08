"use client";

import { ToolCategorySection } from "./ToolCategorySection";

export function ElectricalTools({ compact = false }: { compact?: boolean }) {
  return (
    <>
    <ToolCategorySection
      categoryId="electrical"
      compact={compact}
      defaultOpen={false}
    />
    {!compact && (
      <p className="px-3 pb-2 text-2xs leading-4 text-slate-400" aria-label="Electrical symbol legend">
        Stamp a point, then select a switch to link lights. Wall points snap near walls. Plan key: <span className="font-semibold text-amber-700">L</span> ceiling light · <span className="font-semibold text-blue-700">S</span> switch · paired bars outlet
      </p>
    )}
    </>
  );
}
