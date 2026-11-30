"use client";

import { ToolCategorySection } from "./ToolCategorySection";

export function FurnitureTools({ compact = false }: { compact?: boolean }) {
  return (
    <ToolCategorySection
      categoryId="furniture"
      compact={compact}
      defaultOpen={true}
    />
  );
}
