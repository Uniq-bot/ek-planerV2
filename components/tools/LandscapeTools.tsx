"use client";

import { ToolCategorySection } from "./ToolCategorySection";

export function LandscapeTools({ compact = false }: { compact?: boolean }) {
  return (
    <ToolCategorySection
      categoryId="landscape"
      compact={compact}
      defaultOpen={false}
    />
  );
}
