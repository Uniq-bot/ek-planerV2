"use client";

import {
  ClipboardList,
  ArrowRight,
  Hand,
  Hammer,
  Layers,
  Sofa,
  Ruler,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  Trees,
  Zap,
} from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { usePreferencesStore } from "@/store/preferencesStore";
import { getToolShortcutDisplay } from "@/lib/keyboard/shortcutRegistry";
import { getFurnitureLibraryCategories } from "@/lib/furniture/library";
import type { ToolId } from "@/types/tools";
import { FURNITURE_GROUP_LABELS, type CatalogId, type CatalogSelection } from "./CatalogSidebar";
import { ToolCategorySection } from "@/components/tools/ToolCategorySection";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const TOOL_CATALOG: Partial<Record<ToolId, CatalogId>> = {
  door: "door",
  window: "window",
  stairs: "stairs",
  fence: "fence",
  "roof-box": "roof",
  "terrace-box": "terrace",
  "slab-box": "slab",
};

const FURNITURE_CATEGORIES = getFurnitureLibraryCategories().filter((category) => category !== "lighting");

export function LeftToolbar({ inDrawer = false, catalog, onCatalogChange, onPlace }: {
  inDrawer?: boolean;
  catalog: CatalogSelection | null;
  onCatalogChange: (selection: CatalogSelection | null) => void;
  onPlace?: () => void;
}) {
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

  const openCatalog = (selection: CatalogSelection) => {
    if (catalog?.id !== selection.id) setActiveTool("select");
    onCatalogChange(selection);
  };
  const selectTool = (tool: ToolId) => {
    const id = TOOL_CATALOG[tool];
    if (id) {
      openCatalog({ id });
    } else {
      onCatalogChange(null);
      setActiveTool(tool);
      onPlace?.();
    }
  };
  const changeQuickTool = (tool: "select" | "pan") => {
    onCatalogChange(null);
    setActiveTool(tool);
    onPlace?.();
  };
  const catalogProps = {
    compact: !open,
    onToolSelect: selectTool,
    isToolExpanded: (tool: ToolId) => TOOL_CATALOG[tool] ? catalog?.id === TOOL_CATALOG[tool] : undefined,
  };

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col bg-white select-none",
        inDrawer ? "w-full border-r-0" : "w-full"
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
                    onClick={() => changeQuickTool("select")}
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
                    onClick={() => changeQuickTool("pan")}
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
                <TooltipContent side="bottom">Pan canvas (right-drag, Space + drag or {panKey})</TooltipContent>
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
                    onClick={() => changeQuickTool("select")}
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
                    onClick={() => changeQuickTool("pan")}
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

      <button type="button" title="Design brief" aria-label="Design brief"
        className="mx-2 mb-2 flex items-center justify-center gap-2 rounded-md bg-blue-50 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100"
        onClick={() => {
          onCatalogChange(null);
          onPlace?.();
          useEditorStore.setState({ designStep: 0 });
        }}>
        <ClipboardList size={16} />{open && "Design brief"}
      </button>
      <div className={cn("border-b border-slate-100 px-3 pb-3 pt-1", open ? "flex gap-1.5" : "flex flex-col gap-1")} aria-label="Tool collections">
        {([
          ["build", "Build", Hammer],
          ["furnish", "Furnish", Sofa],
          ["annotate", "Annotate", Ruler],
        ] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" aria-label={label} aria-pressed={panel === id}
            title={label} onClick={() => { setPanel(id); if (!open) setOpen(true); onCatalogChange(id === "furnish" ? { id: "furniture" } : null); }}
            className={cn("flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-lg py-2.5 text-2xs font-medium transition-colors",
              panel === id ? "bg-blue-50/80 text-blue-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800")}>
            <Icon className="h-4 w-4" />
            {open && label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2">
        {panel === "build" && <>
          <ToolCategorySection categoryId="structure" toolIds={["wall", "room", "slab-box", "stairs"]} {...catalogProps} />
          <ToolCategorySection categoryId="openings" {...catalogProps} />
          <div className="py-1">
            <CatalogLink label="Floor" icon={Layers} expanded={catalog?.id === "floor"} compact={!open}
              onClick={() => openCatalog({ id: "floor" })} />
          </div>
          <ToolCategorySection categoryId="structure" label="Roof & outdoor" defaultOpen toolIds={["roof-box", "terrace-box", "fence"]} {...catalogProps} />
          <div className="py-1">
            <CatalogLink label="Landscape catalog" icon={Trees} expanded={catalog?.id === "landscape"} compact={!open}
              onClick={() => openCatalog({ id: "landscape" })} />
          </div>
          <ToolCategorySection categoryId="structure" label="Drafting & structure" defaultOpen={false} toolIds={["plot", "rectangle", "aligned-dimension", "column", "beam"]} {...catalogProps} />
        </>}
        {panel === "furnish" && <>
          <CatalogLink label="Furniture catalog" icon={Sofa} expanded={catalog?.id === "furniture" && !catalog.furnitureCategory}
            compact={!open} onClick={() => openCatalog({ id: "furniture" })} />
          {open && FURNITURE_CATEGORIES.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 px-3 pb-3" aria-label="Furniture category shortcuts">
              {FURNITURE_CATEGORIES.map((category) => (
                <button key={category} type="button" onClick={() => openCatalog({ id: "furniture", furnitureCategory: category })}
                  aria-pressed={catalog?.id === "furniture" && catalog.furnitureCategory === category}
                  className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 aria-pressed:border-blue-200 aria-pressed:bg-blue-50 aria-pressed:text-blue-800">
                  {FURNITURE_GROUP_LABELS[category]}
                </button>
              ))}
            </div>
          )}
        </>}
        {panel === "annotate" && <>
          <CatalogLink label="Electrical catalog" icon={Zap} expanded={catalog?.id === "electrical"}
            compact={!open} onClick={() => openCatalog({ id: "electrical" })} />
          <ToolCategorySection categoryId="measurements" {...catalogProps} />
        </>}
      </div>
    </aside>
  );
}

function CatalogLink({ label, icon: Icon, expanded, compact, onClick }: {
  label: string;
  icon: typeof Sofa;
  expanded: boolean;
  compact: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-label={label} title={label} aria-expanded={expanded} aria-controls={expanded ? "editor-catalog" : undefined}
      onClick={onClick} className={cn(
        "mx-auto flex min-h-9 items-center rounded-lg border border-slate-200 text-xs  text-slate-800 hover:border-blue-300 hover:bg-blue-50 aria-expanded:border-blue-200 aria-expanded:bg-blue-50 aria-expanded:text-blue-900",
        compact ? "w-8 justify-center" : "w-[calc(100%-1.5rem)] gap-2 px-2.5 text-left",
      )}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {!compact && <><span className="min-w-0 flex-1">{label}</span></>}
    </button>
  );
}
