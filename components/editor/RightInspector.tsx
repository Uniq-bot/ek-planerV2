"use client";

import { useEffect } from "react";
import { Layers, PanelRightClose, PanelRightOpen, SlidersHorizontal } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AreasPanel } from "@/components/panels/AreasPanel";
import { LayersPanel } from "@/components/panels/LayersPanel";
import { PropertiesPanel } from "@/components/panels/PropertiesPanel";

export function RightInspector({ inDrawer = false }: { inDrawer?: boolean }) {
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const desktopOpen = useEditorStore((s) => s.rightSidebarOpen);
  const open = inDrawer || desktopOpen;
  const setOpen = useEditorStore((s) => s.setRightSidebarOpen);
  const activeTab = useEditorStore((s) => s.rightInspectorTab);
  const setActiveTab = useEditorStore((s) => s.setRightInspectorTab);
  const selectedWallsKey = useProjectStore((s) =>
    s.project.objects
      .filter((object) => selectedIds.includes(object.id) && object.type === "wall")
      .map((object) => object.id)
      .join("|")
  );

  useEffect(() => {
    if (!inDrawer && selectedWallsKey && !useEditorStore.getState().rightSidebarOpen) setOpen(true);
  }, [inDrawer, selectedWallsKey, setOpen]);

  if (!open) {
    return (
      <aside className="flex h-full w-10 shrink-0 flex-col items-center border-l border-slate-200 bg-white py-2 gap-2 select-none">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Expand inspector"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="left">Expand Inspector</TooltipContent>
        </Tooltip>
      </aside>
    );
  }

  return (
    <aside className={`flex h-full min-h-0 shrink-0 flex-col bg-white select-none ${inDrawer ? "w-full" : "w-[17rem] xl:w-72"}`}>
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "layers" | "properties" | "areas")}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-3">
          <TabsList className="h-9 min-w-0 flex-1 rounded-lg bg-slate-50">
            <TabsTrigger value="properties" className="gap-1 px-1.5">
              <SlidersHorizontal className="size-3.5 shrink-0 lg:hidden xl:block" />
              Properties
            </TabsTrigger>
            <TabsTrigger value="layers" className="gap-1 px-1.5">
              <Layers className="size-3.5 shrink-0 lg:hidden xl:block" />
              Layers
            </TabsTrigger>
            <TabsTrigger value="areas" className="px-1.5">
              Areas
            </TabsTrigger>
          </TabsList>

          {!inDrawer && <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Collapse inspector"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <PanelRightClose className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">Collapse Inspector</TooltipContent>
          </Tooltip>}
        </div>

        <TabsContent
          value="properties"
          className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <PropertiesPanel />
        </TabsContent>

        <TabsContent
          value="layers"
          className="flex-1 overflow-hidden mt-0"
        >
          <LayersPanel />
        </TabsContent>

        <TabsContent value="areas" className="min-h-0 flex-1 overflow-y-auto mt-0">
          <AreasPanel />
        </TabsContent>
      </Tabs>
    </aside>
  );
}
