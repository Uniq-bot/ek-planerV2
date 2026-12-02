"use client";

import { ToolCategorySection } from "./ToolCategorySection";
import { useEditorStore } from "@/store/editorStore";
import { StairStyleCatalog } from "./StairStyleCatalog";

export function StructureTools({ compact = false }: { compact?: boolean }) {
  const activeTool = useEditorStore((state) => state.activeTool);
  return (
    <>
      <ToolCategorySection
        categoryId="structure"
        compact={compact}
        defaultOpen={true}
      />
      {!compact && activeTool === "stairs" && <StairStyleCatalog />}
    </>
  );
}
