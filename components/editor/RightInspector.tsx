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

export function RightInspector() {
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const open = useEditorStore((s) => s.rightSidebarOpen);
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
    if (selectedWallsKey && !useEditorStore.getState().rightSidebarOpen) setOpen(true);
  }, [selectedWallsKey, setOpen]);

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
    <aside className="flex h-full w-64 shrink-0 flex-col border-l border-slate-200 bg-white select-none">
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "layers" | "properties" | "areas")}
        className="flex h-full flex-col"
      >
        <div className="flex items-center gap-1.5 border-b border-slate-200 px-2.5 py-2">
          <TabsList className="flex-1">
            <TabsTrigger value="properties" className="gap-1 px-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Properties
            </TabsTrigger>
            <TabsTrigger value="layers" className="gap-1 px-1.5">
              <Layers className="h-3.5 w-3.5" />
              Layers
            </TabsTrigger>
            <TabsTrigger value="areas" className="px-1.5">
              Areas
            </TabsTrigger>
          </TabsList>

          <Tooltip>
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
          </Tooltip>
        </div>

        <TabsContent
          value="properties"
          className="flex-1 overflow-y-auto mt-0"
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
