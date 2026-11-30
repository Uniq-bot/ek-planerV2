"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Download,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  Loader2,
  Maximize,
  Redo2,
  Ruler,
  Search,
  Share2,
  Square,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { exportProjectAsJson } from "@/lib/export/exportJson";
import { exportStageAsPng } from "@/lib/export/exportPng";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import type { ProjectData } from "@/types/project";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2, 4];

export type WorkspaceMode = "2d" | "3d";

export function TopToolbar({
  workspaceMode,
  onWorkspaceModeChange,
}: {
  workspaceMode: WorkspaceMode;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [shareOpen, setShareOpen] = useState(false);

  const project = useProjectStore((s) => s.project);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const renameProject = useProjectStore((s) => s.renameProject);
  const newBlankProject = useProjectStore((s) => s.newBlankProject);
  const loadSampleProject = useProjectStore((s) => s.loadSampleProject);
  const setProject = useProjectStore((s) => s.setProject);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  const zoom = useEditorStore((s) => s.zoom);
  const zoomByFactor = useEditorStore((s) => s.zoomByFactor);
  const setZoomExact = useEditorStore((s) => s.setZoomExact);
  const fitToScreen = useEditorStore((s) => s.fitToScreen);
  const stageRef = useEditorStore((s) => s.stageRef);
  const setShortcutsDialogOpen = useEditorStore(
    (s) => s.setShortcutsDialogOpen
  );
  const setToolSearchOpen = useEditorStore((s) => s.setToolSearchOpen);

  const pastCount = useHistoryStore((s) => s.past.length);
  const futureCount = useHistoryStore((s) => s.future.length);
  const undo = useHistoryStore((s) => s.undo);
  const redo = useHistoryStore((s) => s.redo);
  const clearHistory = useHistoryStore((s) => s.clearHistory);

  const zoomPercent = Math.round(zoom * 100);

  const startRename = () => {
    setNameDraft(project.name);
    setEditingName(true);
  };

  const changeWorkspaceMode = (mode: WorkspaceMode) => {
    if (mode === "3d") setEditingName(false);
    onWorkspaceModeChange(mode);
  };

  const commitRename = () => {
    setEditingName(false);
    if (nameDraft.trim()) {
      renameProject(nameDraft);
    }
  };

  const handleUndo = () => {
    const label = undo();
    if (label) toast.message(`Undo: ${label}`);
  };

  const handleRedo = () => {
    const label = redo();
    if (label) toast.message(`Redo: ${label}`);
  };

  const handleNewBlank = () => {
    clearHistory();
    newBlankProject("Untitled Floor Plan");
    useEditorStore.getState().clearSelection();
    useEditorStore.getState().fitToScreen();
    toast.success("Created new blank project");
  };

  const handleLoadSample = () => {
    clearHistory();
    loadSampleProject();
    useEditorStore.getState().clearSelection();
    setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
    toast.success("Loaded Studio Residence sample plan");
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = ProjectDataSchema.safeParse(parsed);
      if (!result.success) {
        toast.error("Invalid EK Planner JSON file");
        return;
      }
      clearHistory();
      setProject(result.data as ProjectData, true);
      useEditorStore.getState().clearSelection();
      setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
      toast.success(`Imported "${result.data.name}"`);
    } catch {
      toast.error("Could not read JSON file");
    }
  };

  const handleExportPng = () => {
    if (!stageRef) {
      toast.error("Canvas is not ready yet");
      return;
    }
    exportStageAsPng(stageRef, project.name);
    toast.success("Exported floor plan as PNG");
  };

  const handleExportJson = () => {
    exportProjectAsJson(project);
    toast.success("Exported project JSON");
  };

  const handleCopyProjectJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(project, null, 2));
      toast.success("Project JSON copied to clipboard");
    } catch {
      toast.error("Clipboard write unavailable");
    }
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 select-none">
      {/* Left: Brand, Project Menu, Name & Save Status */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="M4 20V4h16v16H4z" />
              <path d="M4 12h9V4" />
              <path d="M13 12v8" />
            </svg>
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-900 hidden sm:inline">
            EK Planner
          </span>
        </div>

        <div className="h-4 w-px bg-slate-200" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-1 px-2 text-slate-600">
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="hidden md:inline">File</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {workspaceMode === "2d" && (
              <>
                <DropdownMenuItem onClick={handleNewBlank}>
                  <FilePlus2 className="h-3.5 w-3.5" />
                  New Blank Project
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLoadSample}>
                  <Square className="h-3.5 w-3.5" />
                  Load Sample Floor Plan
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                  <FolderOpen className="h-3.5 w-3.5" />
                  Import Project JSON...
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem
              onClick={() => {
                if (useProjectStore.getState().saveNow()) {
                  toast.success("Project saved locally");
                }
              }}
            >
              <Check className="h-3.5 w-3.5" />
              Save Locally{workspaceMode === "2d" ? " (Ctrl+S)" : ""}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleImportJson}
        />

        {/* Project Name */}
        {editingName && workspaceMode === "2d" ? (
          <Input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") setEditingName(false);
            }}
            className="h-7 w-48 text-xs font-medium"
          />
        ) : workspaceMode === "2d" ? (
          <button
            type="button"
            onClick={startRename}
            title="Click to rename project"
            className="max-w-[190px] truncate rounded px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            {project.name}
          </button>
        ) : (
          <span className="max-w-[190px] truncate px-2 py-1 text-xs font-medium text-slate-800">
            {project.name}
          </span>
        )}

        {/* Save Status */}
        <div className="hidden lg:flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-600">
          {saveStatus === "saving" && (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
              <span>Saving...</span>
            </>
          )}
          {saveStatus === "saved" && (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              <span>Saved</span>
            </>
          )}
          {saveStatus === "unsaved" && (
            <>
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              <span>Unsaved changes</span>
            </>
          )}
          {saveStatus === "error" && (
            <>
              <AlertCircle className="h-3 w-3 text-red-600" />
              <span className="text-red-600">Error saving</span>
            </>
          )}
        </div>
      </div>

      {/* Center: Undo/Redo + Zoom */}
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
          {(["2d", "3d"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => changeWorkspaceMode(mode)}
              aria-pressed={workspaceMode === mode}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                workspaceMode === mode
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {mode === "2d" ? "2D Plan" : "3D View"}
            </button>
          ))}
        </div>

        {workspaceMode === "2d" && (
          <>
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                disabled={pastCount === 0}
                onClick={handleUndo}
                aria-label="Undo"
              >
                <Undo2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Undo (Ctrl/Cmd + Z)</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                disabled={futureCount === 0}
                onClick={handleRedo}
                aria-label="Redo"
              >
                <Redo2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Redo (Ctrl/Cmd + Shift + Z)</TooltipContent>
          </Tooltip>
        </div>

        <div className="h-4 w-px bg-slate-200" />

        {/* Zoom Controls */}
        <div className="flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1 py-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => zoomByFactor(1 / 1.2)}
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Zoom out</TooltipContent>
          </Tooltip>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="min-w-[46px] rounded px-1.5 py-0.5 text-center font-mono text-xs font-medium text-slate-700 hover:bg-slate-100 tabular-nums cursor-pointer"
              >
                {zoomPercent}%
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="min-w-[110px]">
              {ZOOM_PRESETS.map((z) => (
                <DropdownMenuItem
                  key={z}
                  onClick={() => setZoomExact(z)}
                  className="justify-between font-mono"
                >
                  <span>{Math.round(z * 100)}%</span>
                  {Math.abs(zoom - z) < 0.02 && (
                    <Check className="h-3 w-3 text-blue-600" />
                  )}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={fitToScreen}>
                Fit to screen
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => zoomByFactor(1.2)}
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Zoom in</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={fitToScreen}
                aria-label="Fit to screen"
              >
                <Maximize className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Fit drawing to screen (Shift + 1)</TooltipContent>
          </Tooltip>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={project.settings.showRulers ? "secondary" : "ghost"}
              size="icon"
              onClick={() =>
                updateSettings({ showRulers: !project.settings.showRulers })
              }
              aria-label="Toggle rulers"
            >
              <Ruler className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {project.settings.showRulers ? "Hide rulers" : "Show rulers"}
          </TooltipContent>
        </Tooltip>
          </>
        )}
      </div>

      {/* Right: Tool Search, Shortcuts Help, Share, Export */}
      <div className="flex items-center gap-1.5">
        {workspaceMode === "2d" && (
          <>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setToolSearchOpen(true)}
              aria-label="Search commands (Ctrl/Cmd+K)"
              className="flex h-7 items-center gap-2 rounded-md border border-slate-200 bg-slate-50/80 px-2.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span className="hidden lg:inline">Search commands...</span>
              <kbd className="hidden sm:inline-block rounded border border-slate-200 bg-white px-1.5 py-0.2 font-mono text-[10px] text-slate-500">
                Ctrl+K
              </kbd>
            </button>
          </TooltipTrigger>
          <TooltipContent>Search commands & tools (Ctrl/Cmd+K)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShortcutsDialogOpen(true)}
              aria-label="Keyboard shortcuts"
            >
              <HelpCircle className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Keyboard shortcuts (?)</TooltipContent>
        </Tooltip>
          </>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={() => setShareOpen(true)}
          className="hidden sm:inline-flex"
        >
          <Share2 className="h-3.5 w-3.5" />
          Share
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
              <ChevronDown className="h-3 w-3 opacity-80" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {workspaceMode === "2d" && (
              <DropdownMenuItem onClick={handleExportPng}>
                Export Canvas as PNG
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={handleExportJson}>
              Export Project as JSON
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Share Project</DialogTitle>
            <DialogDescription>
              Prototype 1 stores projects locally in your browser. Share your
              floor plan by copying or exporting the project JSON.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="font-medium text-slate-800">{project.name}</div>
              <div className="text-slate-500">
                {project.objects.length} objects · {project.layers.length} layers
                · Unit: {project.settings.unit}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={handleExportJson}>
                Download .json
              </Button>
              <Button size="sm" onClick={handleCopyProjectJson}>
                Copy Project JSON
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
