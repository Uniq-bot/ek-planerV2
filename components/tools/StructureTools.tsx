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
        toolIds={["wall", "room", "stairs"]}
      />
      {!compact && activeTool === "stairs" && <StairStyleCatalog />}
      <ToolCategorySection categoryId="structure" label="Roof & outdoor" compact={compact}
        defaultOpen={false} toolIds={["roof-box", "roof-pen", "terrace-box", "terrace-pen", "fence"]} />
      <ToolCategorySection categoryId="structure" label="Drafting & structure" compact={compact}
        defaultOpen={false} toolIds={["plot", "rectangle", "aligned-dimension", "column", "beam"]} />
    </>
  );
}
