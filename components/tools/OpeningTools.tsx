"use client";

import { ToolCategorySection } from "./ToolCategorySection";
import { OpeningStyleCatalog } from "./OpeningStyleCatalog";
import { useEditorStore } from "@/store/editorStore";

export function OpeningTools({ compact = false }: { compact?: boolean }) {
  const activeTool = useEditorStore((state) => state.activeTool);
  return (
    <>
      <ToolCategorySection
        categoryId="openings"
        compact={compact}
        defaultOpen={true}
      />
      {!compact && activeTool === "door" && <OpeningStyleCatalog kind="door" />}
      {!compact && activeTool === "window" && <OpeningStyleCatalog kind="window" />}
    </>
  );
}
