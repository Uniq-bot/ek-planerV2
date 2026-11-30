"use client";

import { ToolCategorySection } from "./ToolCategorySection";

export function StructureTools({ compact = false }: { compact?: boolean }) {
  return (
    <ToolCategorySection
      categoryId="structure"
      compact={compact}
      defaultOpen={true}
    />
  );
}
