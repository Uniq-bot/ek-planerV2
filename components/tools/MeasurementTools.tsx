"use client";

import { ToolCategorySection } from "./ToolCategorySection";

export function MeasurementTools({ compact = false }: { compact?: boolean }) {
  return (
    <ToolCategorySection
      categoryId="measurements"
      compact={compact}
      defaultOpen={true}
    />
  );
}
