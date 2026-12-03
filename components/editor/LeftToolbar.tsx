"use client";

import {
  Hand,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { usePreferencesStore } from "@/store/preferencesStore";
import { getToolShortcutDisplay } from "@/lib/keyboard/shortcutRegistry";
import { StructureTools } from "@/components/tools/StructureTools";
import { OpeningTools } from "@/components/tools/OpeningTools";
import { FurnitureTools } from "@/components/tools/FurnitureTools";
import { FenceCatalog } from "@/components/tools/FenceCatalog";
import { MeasurementTools } from "@/components/tools/MeasurementTools";
import { LandscapeTools } from "@/components/tools/LandscapeTools";
import { ElectricalTools } from "@/components/tools/ElectricalTools";
import { ToolCategorySection } from "@/components/tools/ToolCategorySection";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function LeftToolbar() {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const open = useEditorStore((s) => s.leftSidebarOpen);
  const setOpen = useEditorStore((s) => s.setLeftSidebarOpen);
  const customShortcuts = usePreferencesStore((s) => s.preferences.customShortcuts);
  const selectKey = getToolShortcutDisplay("select", customShortcuts) ?? "V";
  const panKey = getToolShortcutDisplay("pan", customShortcuts) ?? "H";

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col border-r border-slate-200 bg-white transition-all duration-150 select-none",
        open ? "w-72" : "w-12"
      )}
    >
      {/* Top quick tools + sidebar collapse */}
      <div className="flex items-center justify-between gap-1.5 border-b border-slate-200 p-2">
        {open ? (
          <>
            <div className="flex flex-1 items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setActiveTool("select")}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      activeTool === "select"
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    )}
                  >
                    <MousePointer2 className="h-3.5 w-3.5" />
                    <span>Select</span>
                    <kbd className="text-[10px] opacity-75 font-mono">{selectKey}</kbd>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Select & transform ({selectKey})</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setActiveTool("pan")}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      activeTool === "pan"
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    )}
                  >
                    <Hand className="h-3.5 w-3.5" />
                    <span>Pan</span>
                    <kbd className="text-[10px] opacity-75 font-mono">{panKey}</kbd>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Pan canvas ({panKey} or Space + Drag)</TooltipContent>
              </Tooltip>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Collapse tool sidebar"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">Collapse sidebar</TooltipContent>
            </Tooltip>
          </>
        ) : (
          <div className="flex w-full flex-col items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  aria-label="Expand tool sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">Expand tools</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setActiveTool("select")}
                  aria-label="Select tool"
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-md cursor-pointer",
                    activeTool === "select"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  <MousePointer2 className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">Select ({selectKey})</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setActiveTool("pan")}
                  aria-label="Pan tool"
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-md cursor-pointer",
                    activeTool === "pan"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  <Hand className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">Pan ({panKey})</TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>

      {/* Expandable tool library categories */}
      <div className="flex-1 overflow-y-auto py-1">
        {activeTool === "fence" && open ? <FenceCatalog /> : <>
        <ToolCategorySection categoryId="floor" compact={!open} defaultOpen={true} />
        <StructureTools compact={!open} />
        <OpeningTools compact={!open} />
        <FurnitureTools compact={!open} />
        <MeasurementTools compact={!open} />
        <LandscapeTools compact={!open} />
        <ElectricalTools compact={!open} />
        </>}
      </div>
    </aside>
  );
}
