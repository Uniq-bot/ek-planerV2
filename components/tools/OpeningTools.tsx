"use client";

import { ToolCategorySection } from "./ToolCategorySection";

export function OpeningTools({ compact = false }: { compact?: boolean }) {
  return (
    <ToolCategorySection
      categoryId="openings"
      compact={compact}
      defaultOpen={true}
    />
  );
}
