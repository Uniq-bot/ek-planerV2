"use client";

import { ToolCategorySection } from "./ToolCategorySection";

export function ElectricalTools({ compact = false }: { compact?: boolean }) {
  return (
    <ToolCategorySection
      categoryId="electrical"
      compact={compact}
      defaultOpen={false}
    />
  );
}
