"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown, ChevronRight } from "lucide-react";
import * as Collapsible from "@radix-ui/react-collapsible";
import type { ToolCategoryId, ToolId } from "@/types/tools";
import { TOOL_CATEGORIES } from "@/types/tools";
import { TOOL_ICONS } from "@/lib/tools/toolIcons";
import { getToolShortcutDisplay } from "@/lib/keyboard/shortcutRegistry";
import { useEditorStore } from "@/store/editorStore";
import { usePreferencesStore } from "@/store/preferencesStore";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface ToolCategorySectionProps {
  categoryId: ToolCategoryId;
  icons?: Partial<Record<ToolId, LucideIcon>>;
  compact?: boolean;
  defaultOpen?: boolean;
  toolIds?: ToolId[];
  label?: string;
  onToolSelect?: (tool: ToolId) => void;
  isToolExpanded?: (tool: ToolId) => boolean | undefined;
}

export function ToolCategorySection({
  categoryId,
  icons = TOOL_ICONS,
  compact = false,
  defaultOpen = true,
  toolIds,
  label,
  onToolSelect,
  isToolExpanded,
}: ToolCategorySectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const customShortcuts = usePreferencesStore((s) => s.preferences.customShortcuts);
  const showTooltips = usePreferencesStore((s) => s.preferences.showTooltips);

  const source = TOOL_CATEGORIES.find((c) => c.id === categoryId);
  if (!source) return null;
  const category = { ...source, label: label ?? source.label, tools: source.tools.filter((tool) => !toolIds || toolIds.includes(tool.id)) };

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-1 py-1.5 border-b border-slate-100 last:border-b-0">
        {category.tools.map((tool) => {
          const Icon = icons[tool.id];
          const isActive = activeTool === tool.id;
          const expanded = isToolExpanded?.(tool.id);
          const shortcutDisplay =
            getToolShortcutDisplay(tool.id, customShortcuts) ?? tool.shortcut;
          const buttonEl = (
            <button
              type="button"
              onClick={() => (onToolSelect ?? setActiveTool)(tool.id)}
              aria-expanded={expanded}
              aria-controls={expanded ? "editor-catalog" : undefined}
              aria-label={tool.name}
              aria-pressed={expanded === undefined ? isActive : undefined}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                (isActive || expanded)
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )}
            >
              {Icon && <Icon className="h-4 w-4" />}
            </button>
          );
          if (!showTooltips) return <div key={tool.id}>{buttonEl}</div>;
          return (
            <Tooltip key={tool.id}>
              <TooltipTrigger asChild>{buttonEl}</TooltipTrigger>
              <TooltipContent side="right" className="flex items-center gap-2">
                <span>{tool.name}</span>
                {shortcutDisplay && (
                  <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-2xs text-slate-200 border border-slate-700">
                    {shortcutDisplay}
                  </kbd>
                )}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    );
  }

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setOpen}
      className="mx-2 mb-1 rounded-lg last:mb-0"
    >
      <Collapsible.Trigger className="flex min-h-9 w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 cursor-pointer select-none">
        <span>{category.label}</span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        )}
      </Collapsible.Trigger>

      <Collapsible.Content className="mb-2 mt-1 flex flex-col gap-0.5 px-0.5">
        {category.tools.map((tool) => {
          const Icon = icons[tool.id];
          const isActive = activeTool === tool.id;
          const expanded = isToolExpanded?.(tool.id);
          const shortcutDisplay =
            getToolShortcutDisplay(tool.id, customShortcuts) ?? tool.shortcut;
          const rowButton = (
            <button
              type="button"
              onClick={() => (onToolSelect ?? setActiveTool)(tool.id)}
              aria-expanded={expanded}
              aria-controls={expanded ? "editor-catalog" : undefined}
              aria-pressed={expanded === undefined ? isActive : undefined}
              className={cn(
                "group flex min-h-9 w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors cursor-pointer text-left",
                (isActive || expanded)
                  ? "bg-blue-50 text-blue-800 font-medium"
                  : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
              )}
            >
              <span className="flex items-center gap-2 min-w-0">
                {Icon && (
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      (isActive || expanded)
                        ? "text-blue-600"
                        : "text-slate-500 group-hover:text-slate-700"
                    )}
                  />
                )}
                <span className="truncate">{tool.name}</span>
              </span>
              {expanded !== undefined && !shortcutDisplay && <ChevronRight aria-hidden="true" className="ml-1 size-3.5 shrink-0 text-slate-400" />}
              {shortcutDisplay && (
                <kbd
                  className={cn(
                    "ml-2 shrink-0 rounded border px-1.5 py-0.5 font-mono text-2xs leading-none",
                    (isActive || expanded)
                      ? "border-blue-200 bg-white text-blue-700"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  )}
                >
                  {shortcutDisplay}
                </kbd>
              )}
            </button>
          );
          if (!showTooltips) return <div key={tool.id}>{rowButton}</div>;
          return (
            <Tooltip key={tool.id} delayDuration={350}>
              <TooltipTrigger asChild>{rowButton}</TooltipTrigger>
              <TooltipContent side="right" className="max-w-[220px]">
                <div className="font-medium text-white flex items-center justify-between gap-2">
                  <span>{tool.name}</span>
                  {shortcutDisplay && (
                    <span className="font-mono text-2xs text-slate-300">
                      {shortcutDisplay}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-2xs text-slate-300 leading-snug">
                  {tool.description}
                </p>
              </TooltipContent>
            </Tooltip>
          );
        })}
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
