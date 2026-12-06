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
}

export function ToolCategorySection({
  categoryId,
  icons = TOOL_ICONS,
  compact = false,
  defaultOpen = true,
  toolIds,
  label,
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
          const shortcutDisplay =
            getToolShortcutDisplay(tool.id, customShortcuts) ?? tool.shortcut;
          const buttonEl = (
            <button
              type="button"
              onClick={() => setActiveTool(tool.id)}
              aria-label={tool.name}
              aria-pressed={isActive}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                isActive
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
                  <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200 border border-slate-700">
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
      className="border-b border-slate-100 py-2 last:border-b-0"
    >
      <Collapsible.Trigger className="flex w-full items-center justify-between px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-800 cursor-pointer select-none">
        <span>{category.label}</span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        )}
      </Collapsible.Trigger>

      <Collapsible.Content className="mt-1 flex flex-col gap-0.5 px-2">
        {category.tools.map((tool) => {
          const Icon = icons[tool.id];
          const isActive = activeTool === tool.id;
          const shortcutDisplay =
            getToolShortcutDisplay(tool.id, customShortcuts) ?? tool.shortcut;
          const rowButton = (
            <button
              type="button"
              onClick={() => setActiveTool(tool.id)}
              aria-pressed={isActive}
              className={cn(
                "group flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer text-left",
                isActive
                  ? "bg-blue-50 text-blue-700 font-medium ring-1 ring-blue-200"
                  : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-900"
              )}
            >
              <span className="flex items-center gap-2 min-w-0">
                {Icon && (
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      isActive
                        ? "text-blue-600"
                        : "text-slate-500 group-hover:text-slate-700"
                    )}
                  />
                )}
                <span className="truncate">{tool.name}</span>
              </span>
              {shortcutDisplay && (
                <kbd
                  className={cn(
                    "ml-2 shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none",
                    isActive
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
                    <span className="font-mono text-[10px] text-slate-300">
                      {shortcutDisplay}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[10px] text-slate-300 leading-snug">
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
