"use client";

import {
  Hand,
  Box,
  Hammer,
  Sofa,
  Ruler,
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

export function LeftToolbar({ inDrawer = false }: { inDrawer?: boolean }) {
  const panel = useEditorStore((s) => s.toolPanel);
  const setPanel = useEditorStore((s) => s.setToolPanel);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const desktopOpen = useEditorStore((s) => s.leftSidebarOpen);
  const open = inDrawer || desktopOpen;
  const setOpen = useEditorStore((s) => s.setLeftSidebarOpen);
  const customShortcuts = usePreferencesStore((s) => s.preferences.customShortcuts);
  const selectKey = getToolShortcutDisplay("select", customShortcuts) ?? "V";
  const panKey = getToolShortcutDisplay("pan", customShortcuts) ?? "H";

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col bg-white select-none",
        inDrawer ? "w-full border-r-0" : open ? "w-64" : "w-12"
      )}
    >
      {/* Top quick tools + sidebar collapse */}
      <div className={cn("flex items-center justify-between gap-2 pb-2 pt-3", open ? "px-3" : "px-1.5")}>
        {open ? (
          <>
            <div className="flex flex-1 items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-pressed={activeTool === "select"}
                    onClick={() => setActiveTool("select")}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      activeTool === "select"
                        ? "bg-blue-50 text-blue-800"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <MousePointer2 className="h-3.5 w-3.5" />
                    <span>Select</span>
                    <kbd className="text-2xs opacity-75 font-mono">{selectKey}</kbd>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Select & transform ({selectKey})</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-pressed={activeTool === "pan"}
                    onClick={() => setActiveTool("pan")}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      activeTool === "pan"
                        ? "bg-blue-50 text-blue-800"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <Hand className="h-3.5 w-3.5" />
                    <span>Pan</span>
                    <kbd className="text-2xs opacity-75 font-mono">{panKey}</kbd>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Pan canvas ({panKey} or Space + Drag)</TooltipContent>
              </Tooltip>
            </div>

            {!inDrawer && <Tooltip>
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
            </Tooltip>}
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
                  aria-pressed={activeTool === "select"}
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
                  aria-pressed={activeTool === "pan"}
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

      <div className={cn("border-b border-slate-100 px-3 pb-3 pt-1", open ? "flex gap-1.5" : "flex flex-col gap-1")} aria-label="Tool collections">
        {([
          ["build", "Build", Hammer],
          ["furnish", "Furnish", Sofa],
          ["annotate", "Annotate", Ruler],
        ] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" aria-label={label} aria-pressed={panel === id}
            title={label} onClick={() => { setPanel(id); if (!open) setOpen(true); }}
            className={cn("flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-lg py-2.5 text-2xs font-medium transition-colors",
              panel === id ? "bg-blue-50/80 text-blue-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800")}>
            <Icon className="h-4 w-4" />
            {open && label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2">
        {panel === "build" && <>
          <StructureTools compact={!open} />
          {activeTool === "fence" && open && <FenceCatalog />}
          <OpeningTools compact={!open} />
          <ToolCategorySection categoryId="floor" compact={!open} defaultOpen={false} />
          <LandscapeTools compact={!open} />
        </>}
        {panel === "furnish" && <FurnitureTools compact={!open} />}
        {panel === "annotate" && <>
          <MeasurementTools compact={!open} />
          <ElectricalTools compact={!open} />
        </>}
      </div>
      {!inDrawer && <div className="shrink-0 border-t border-slate-100 p-3">
        <button type="button" aria-label="View in 3D" onClick={() => useEditorStore.getState().setWorkspaceMode("3d")}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-50 py-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100">
          <Box className="h-4 w-4" />{open && "View in 3D"}
        </button>
      </div>}
    </aside>
  );
}
