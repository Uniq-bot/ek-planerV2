"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  House,
  Check,
  ChevronDown,
  Download,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  ImagePlus,
  Layers,
  Loader2,
  Maximize,
  Move,
  Plus,
  Redo2,
  Ruler,
  Search,
  Share2,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { WALL_TEXTURES } from "@/lib/wallTextures/catalog";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { exportProjectAsJson } from "@/lib/export/exportJson";
import { CIRCUIT_COURTYARD_HOUSE_NAME, CIRCUIT_HOUSE_WORKSPACE_PATH } from "@/lib/storage/circuitCourtyardHouse";
import { createCurveCourtyardHouse, CURVE_COURTYARD_HOUSE_NAME } from "@/lib/storage/curveCourtyardHouse";
import { NAVY_BALCONY_STARTER_NAME } from "@/lib/storage/navyBalconyApartment";
import { createInitialPlannerProject } from "@/lib/storage/initialProject";
import { useAccount } from "@/components/auth/AccountProvider";
import { AccountControls } from "@/components/auth/AccountControls";
import { SharePlanDialog, SharedPlansDialog } from "./PlanShareDialogs";
import { HouseBuilderDialog } from "./HouseBuilderDialog";
import { exportStageAsPng } from "@/lib/export/exportPng";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import { createDeleteFloorCommand, createReferenceImageCommand } from "@/lib/commands/historyCommands";
import { actionDeleteReferenceImage } from "@/lib/interactions/editorActions";
import { planFloorDeletion } from "@/lib/floors/floorDeletion";
import type { ProjectData } from "@/types/project";
import type { ProjectFloor } from "@/types/project";
import {
  getFloorElevationFromWallTop,
  type FloorCreationMode,
} from "@/lib/floors/floorStacking";
import { formatLength, mmToUnit, unitToMm } from "@/lib/measurements/units";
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

function floorElevationLabel(elevationMm: number): string {
  const elevationCm = Math.round(elevationMm / 10);
  if (elevationCm === 0) return "±0 cm";
  return `${elevationCm > 0 ? "+" : "−"}${Math.abs(elevationCm)} cm`;
}

function FloorDimensionInput({
  label,
  valueMm,
  unit,
  minMm,
  maxMm,
  onChangeMm,
}: {
  label: string;
  valueMm: number;
  unit: ProjectData["settings"]["unit"];
  minMm: number;
  maxMm: number;
  onChangeMm: (value: number) => void;
}) {
  const step = unit === "mm" ? 10 : unit === "cm" ? 1 : 0.01;
  const precision = unit === "mm" ? 0 : unit === "cm" ? 1 : 2;
  const value = Number(mmToUnit(valueMm, unit).toFixed(precision));
  return (
    <label className="space-y-1 text-2xs font-medium text-slate-600">
      <span>{label} ({unit})</span>
      <Input
        type="number"
        value={value}
        min={mmToUnit(minMm, unit)}
        max={mmToUnit(maxMm, unit)}
        step={step}
        onChange={(event) => onChangeMm(unitToMm(Number(event.target.value), unit))}
      />
    </label>
  );
}

export type WorkspaceMode = "2d" | "3d";

export function TopToolbar({
  workspaceMode,
  onWorkspaceModeChange,
}: {
  workspaceMode: WorkspaceMode;
  onWorkspaceModeChange: (mode: WorkspaceMode) => void;
}) {
  const { account, setPrompt, checkFileAccess } = useAccount();
  const isArchitect = account?.role === "ARCHITECT";
  const isClient = account?.role === "CLIENT";
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const referenceFileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [sharedPlansOpen, setSharedPlansOpen] = useState(false);
  const [floorCreationOpen, setFloorCreationOpen] = useState(false);
  const [floorSettingsOpen, setFloorSettingsOpen] = useState(false);
  const [deleteFloorId, setDeleteFloorId] = useState<string | null>(null);
  const [houseOpen, setHouseOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState<"navy" | "courtyard" | null>(null);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [referenceWidthDraft, setReferenceWidthDraft] = useState(8);
  const [referenceXDraft, setReferenceXDraft] = useState(0);
  const [referenceYDraft, setReferenceYDraft] = useState(0);
  const [referenceOpacityDraft, setReferenceOpacityDraft] = useState(0.4);
  const [floorSettingsDraft, setFloorSettingsDraft] = useState<ProjectFloor | null>(null);
  const [creationBaseFloorId, setCreationBaseFloorId] = useState("");
  const [creationMode, setCreationMode] = useState<FloorCreationMode>("duplicate");
  const [newFloorName, setNewFloorName] = useState("");

  const project = useProjectStore((s) => s.project);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const renameProject = useProjectStore((s) => s.renameProject);
  const newBlankProject = useProjectStore((s) => s.newBlankProject);
  const setProject = useProjectStore((s) => s.setProject);
  const executeCommand = useHistoryStore((s) => s.executeCommand);
  const updateSettings = useProjectStore((s) => s.updateSettings);
  const setActiveFloor = useProjectStore((s) => s.setActiveFloor);
  const addFloor = useProjectStore((s) => s.addFloor);
  const patchFloor = useProjectStore((s) => s.patchFloor);

  const freePlacement = useEditorStore((s) => s.freePlacement);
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
  const activeFloor = project.floors.find((floor) => floor.id === project.activeFloorId) ?? project.floors[0];

  const floorDeletion = deleteFloorId ? planFloorDeletion(project, deleteFloorId) : null;
  const confirmFloorDeletion = () => {
    if (!floorDeletion) return;
    const command = createDeleteFloorCommand(floorDeletion.floor.id);
    if (!command) return;
    useHistoryStore.getState().executeCommand(command);
    setDeleteFloorId(null);
    toast.success(`Deleted ${floorDeletion.floor.name}. Use Undo to restore it.`);
  };

  const openFloorCreation = () => {
    setCreationBaseFloorId(activeFloor?.id ?? project.floors[0]?.id ?? "");
    setCreationMode("duplicate");
    setNewFloorName(`Floor ${project.floors.length + 1}`);
    setFloorCreationOpen(true);
  };

  const openFloorSettings = () => {
    if (!activeFloor) return;
    setFloorSettingsDraft({ ...activeFloor });
    setFloorSettingsOpen(true);
  };

  const createFloor = () => {
    const sourceFloor = project.floors.find((floor) => floor.id === creationBaseFloorId);
    if (!sourceFloor) {
      toast.error("Choose a floor to build above");
      return;
    }
    const floorId = addFloor(sourceFloor.id, creationMode, newFloorName);
    if (!floorId) return;
    useEditorStore.getState().clearSelection();
    setFloorCreationOpen(false);
    toast.success(`${newFloorName.trim() || "New floor"} created above ${sourceFloor.name}`);
  };

  const saveFloorSettings = () => {
    if (!floorSettingsDraft) return;
    const draft = floorSettingsDraft;
    const valid = draft.name.trim().length > 0 &&
      draft.floorToFloorHeightMm >= 100 && draft.floorToFloorHeightMm <= 10000 &&
      draft.defaultCeilingHeightMm >= 100 && draft.defaultCeilingHeightMm <= 10000 &&
      draft.slabThicknessMm >= 50 && draft.slabThicknessMm <= 600 &&
      draft.slabInsetMm >= 0 && draft.slabInsetMm <= 500 &&
      [draft.floorToFloorHeightMm, draft.defaultCeilingHeightMm, draft.slabThicknessMm,
        draft.slabInsetMm].every(Number.isFinite);
    if (!valid) {
      toast.error("Check the floor dimensions and try again");
      return;
    }
    patchFloor(draft.id, {
      name: draft.name.trim(),
      floorToFloorHeightMm: draft.floorToFloorHeightMm,
      defaultCeilingHeightMm: draft.defaultCeilingHeightMm,
      slabThicknessMm: draft.slabThicknessMm,
      ceilingTextureId: draft.ceilingTextureId,
      slabInsetMm: draft.slabInsetMm,
    });
    setFloorSettingsOpen(false);
    toast.success(`${draft.name.trim()} settings saved`);
  };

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
    useEditorStore.getState().setActiveTool("select");
    useEditorStore.getState().clearSelection();
    useEditorStore.getState().fitToScreen();
    toast.success("Created new blank project");
  };

  const openEditablePlan = (next: ProjectData) => {
    clearHistory();
    setProject(next);
    const saved = useProjectStore.getState().saveNow();
    const editor=useEditorStore.getState();
    editor.setWorkspaceMode("2d");
    editor.setActiveTool("select");
    editor.clearSelection();
    setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
    if (saved) toast.success(`Opened ${next.name}`);
    else toast.warning(`Opened ${next.name}, but browser storage could not save it.`);
  };

  const openReferenceSettings = () => {
    const reference = project.referenceImage;
    setReferenceWidthDraft(Number(mmToUnit(reference?.widthMm ?? 8000, project.settings.unit).toFixed(2)));
    setReferenceXDraft(Number(mmToUnit(reference?.x ?? 0, project.settings.unit).toFixed(2)));
    setReferenceYDraft(Number(mmToUnit(reference?.y ?? 0, project.settings.unit).toFixed(2)));
    setReferenceOpacityDraft(reference?.opacity ?? 0.4);
    setReferenceOpen(true);
  };

  const chooseJsonImport = () => {
    if (account) {
      jsonFileInputRef.current?.click();
      return;
    }
    setPrompt({
      mode: "signin",
      reason: "Sign in to open an EK Planner JSON file. You can still build as a guest.",
    });
  };

  const handleImportReferenceImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choose a floor-plan image or photo");
      return;
    }
    try {
      const sourceUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Image read failed"));
        reader.onerror = () => reject(new Error("Image read failed"));
        reader.readAsDataURL(file);
      });
      const compressedImage = await new Promise<{ dataUrl: string; aspectRatio: number }>((resolve, reject) => {
        const source = new window.Image();
        source.onload = () => {
          const factor = Math.min(1, 2000 / Math.max(source.naturalWidth, source.naturalHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(source.naturalWidth * factor));
          canvas.height = Math.max(1, Math.round(source.naturalHeight * factor));
          const context = canvas.getContext("2d");
          if (!context) return reject(new Error("Could not process the image"));
          context.fillStyle = "#FFFFFF";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(source, 0, 0, canvas.width, canvas.height);
          resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.82), aspectRatio: source.naturalWidth / source.naturalHeight });
        };
        source.onerror = () => reject(new Error("Could not decode the image"));
        source.src = sourceUrl;
      });
      const referenceImage = {
        dataUrl: compressedImage.dataUrl,
        x: 0,
        y: 0,
        widthMm: 8000,
        aspectRatio: compressedImage.aspectRatio,
        opacity: 0.4,
        visible: true,
      };
      executeCommand(createReferenceImageCommand(referenceImage, "Import reference image"));
      setReferenceWidthDraft(Number(mmToUnit(referenceImage.widthMm, project.settings.unit).toFixed(2)));
      setReferenceXDraft(0);
      setReferenceYDraft(0);
      setReferenceOpacityDraft(referenceImage.opacity);
      setReferenceOpen(true);
      setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
      toast.success("Reference image added. Set its width to a known plan measurement to scale it.");
    } catch {
      toast.error("Could not import this image");
    }
  };

  const saveReferenceSettings = () => {
    const image = project.referenceImage;
    const widthMm = unitToMm(referenceWidthDraft, project.settings.unit);
    if (!image || !Number.isFinite(widthMm) || widthMm < 100 || widthMm > 100_000) {
      toast.error("Enter a reference width between 0.1 m and 100 m");
      return;
    }
    if (![referenceXDraft, referenceYDraft, referenceOpacityDraft].every(Number.isFinite)) {
      toast.error("Check the reference position and opacity");
      return;
    }
    const x = unitToMm(referenceXDraft, project.settings.unit);
    const y = unitToMm(referenceYDraft, project.settings.unit);
    const opacity = Math.max(0, Math.min(1, referenceOpacityDraft));
    if (widthMm !== image.widthMm || x !== image.x || y !== image.y || opacity !== image.opacity) {
      executeCommand(createReferenceImageCommand({ ...image, widthMm, x, y, opacity }, "Adjust reference image"));
    }
    const editor = useEditorStore.getState();
    if (image.visible && editor.activeTool === "select") editor.selectRegion({ kind: "reference" });
    setReferenceOpen(false);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !account) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = ProjectDataSchema.safeParse(parsed);
      if (!result.success) {
        toast.error("Invalid EK Planner JSON file");
        return;
      }
      if (!await checkFileAccess()) return;
      clearHistory();
      setProject(result.data as ProjectData, true);
      useEditorStore.getState().clearSelection();
      setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
      toast.success(`Imported "${result.data.name}"`);
    } catch {
      toast.error("Could not read JSON file");
    }
  };

  const handleExportPng = async () => {
    if (!await checkFileAccess("ARCHITECT")) return;
    if (!stageRef) {
      toast.error("Canvas is not ready yet");
      return;
    }
    exportStageAsPng(stageRef, project.name);
    toast.success("Exported floor plan as PNG");
  };

  const handleExportJson = async () => {
    if (!await checkFileAccess("ARCHITECT")) return;
    exportProjectAsJson(project);
    toast.success("Exported project JSON");
  };

  return (
    <header className="editor-topbar shrink-0 select-none border-b border-slate-200/70 bg-white">
      {/* Left: Brand, Project Menu, Name & Save Status */}
      <div className="editor-project flex min-w-0 items-center gap-2 lg:gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Image
            src="/brand/ek-planner-logo.png"
            alt="EK Planner"
            width={256}
            height={119}
            loading="eager"
            unoptimized
            className="h-6 w-auto sm:h-7"
          />
        </div>

        <div className="h-4 w-px bg-slate-200" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" aria-label="File" className="gap-1 px-1.5 text-slate-600 sm:px-2">
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="hidden md:inline">File</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onClick={() => setHouseOpen(true)}>
              <House className="h-3.5 w-3.5" />
              Build a House...
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={CIRCUIT_HOUSE_WORKSPACE_PATH} target="_blank" rel="noopener noreferrer">
                <House className="h-3.5 w-3.5" />
                Open {CIRCUIT_COURTYARD_HOUSE_NAME}
                <span className="ml-auto text-xs text-slate-500">New tab</span>
              </a>
            </DropdownMenuItem>
            {workspaceMode === "2d" && (
              <>
                <DropdownMenuItem onClick={handleNewBlank}>
                  <FilePlus2 className="h-3.5 w-3.5" />
                  New Blank Project
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTemplateOpen("navy")}>
                  <House className="h-3.5 w-3.5" />
                  Open {NAVY_BALCONY_STARTER_NAME}…
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTemplateOpen("courtyard")}>
                  <House className="h-3.5 w-3.5" />
                  Open {CURVE_COURTYARD_HOUSE_NAME}…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => referenceFileInputRef.current?.click()}>
                  <ImagePlus className="h-3.5 w-3.5" />
                  {project.referenceImage ? "Replace Plan Reference Image..." : "Import Plan Reference Image..."}
                </DropdownMenuItem>
                {project.referenceImage && (
                  <DropdownMenuItem onClick={openReferenceSettings}>
                    <Ruler className="h-3.5 w-3.5" />
                    Scale and Adjust Reference Image...
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={chooseJsonImport}>
                  <FolderOpen className="h-3.5 w-3.5" />
                  Import Project JSON...
                  {!account && <span className="ml-auto text-xs text-slate-500">Sign in</span>}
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

        {account && (
          <input
            ref={jsonFileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportJson}
          />
        )}
        <input
          ref={referenceFileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/*"
          className="hidden"
          onChange={handleImportReferenceImage}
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
            className="h-7 min-w-0 w-48 text-xs font-medium"
          />
        ) : workspaceMode === "2d" ? (
          <button
            type="button"
            onClick={startRename}
            title="Click to rename project"
            className="min-w-0 max-w-[240px] truncate rounded px-1 py-1 text-xs font-semibold sm:px-2 text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            {project.name}
          </button>
        ) : (
          <span className="min-w-0 max-w-[240px] truncate px-1 py-1 text-xs font-semibold sm:px-2 text-slate-800">
            {project.name}
          </span>
        )}

        {activeFloor && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Select floor, current floor ${activeFloor.name}`}
                className="flex shrink-0 min-w-[2.5rem] max-w-[min(38vw,9.5rem)] items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1.5 text-xs sm:gap-1.5 sm:px-2 font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Layers className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="truncate">{activeFloor.name}</span>
                <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <div className="px-2.5 py-1.5 text-2xs font-semibold text-slate-500">Floors</div>
              {[...project.floors]
                .sort((a, b) => b.elevationMm - a.elevationMm)
                .map((floor) => (
                  <DropdownMenuItem
                    key={floor.id}
                    onSelect={() => {
                      setActiveFloor(floor.id);
                      useEditorStore.getState().activateFloorSelection(floor.id);
                      useEditorStore.getState().fitToScreen();
                    }}
                    className="justify-between gap-3"
                    aria-current={floor.id === activeFloor.id ? "true" : undefined}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${floor.id === activeFloor.id ? "bg-blue-600" : "bg-slate-200"}`} />
                      <span className="truncate">{floor.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-2xs text-slate-400">
                      {floorElevationLabel(floor.elevationMm)}
                    </span>
                  </DropdownMenuItem>
                ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={openFloorSettings}>
                <Ruler className="h-3.5 w-3.5" />
                Floor settings
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={openFloorCreation}>
                <Plus className="h-3.5 w-3.5" />
                Add floor
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={project.floors.length <= 1}
                onSelect={() => setDeleteFloorId(activeFloor.id)}
                className="text-red-700 focus:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete floor…
              </DropdownMenuItem>
              {project.floors.length <= 1 && (
                <p className="px-2.5 py-1 text-2xs text-slate-500">Keep at least one floor.</p>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Save Status */}
        <div className="hidden shrink-0 items-center gap-1.5 px-1 text-2xs text-slate-600 xl:flex">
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
      <div className="editor-view-actions flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2.5">
        <div className="flex shrink-0 items-center whitespace-nowrap rounded-lg bg-slate-100/85 p-0.5">
          {(["2d", "3d"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => changeWorkspaceMode(mode)}
              aria-pressed={workspaceMode === mode}
              aria-label={mode === "2d" ? "2D Plan" : "3D View"}
              className={`min-h-8 rounded px-2 py-1 text-xs font-semibold transition-colors sm:px-2.5 ${
                workspaceMode === mode
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {mode === "2d" ? "2D" : "3D"}<span className="hidden min-[23rem]:inline">{mode === "2d" ? " Plan" : " View"}</span>
            </button>
          ))}
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" aria-label="Free placement" aria-pressed={freePlacement}
              onClick={() => useEditorStore.getState().setFreePlacement(!freePlacement)}
              className={`inline-flex min-h-8 shrink-0 items-center justify-center whitespace-nowrap rounded border px-2 py-1 text-xs font-medium ${freePlacement ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              <Move aria-hidden="true" className="size-4 sm:hidden" />
              <span className="hidden sm:inline">Free Placement</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>Place without terrace or stair snapping, and allow 3D overlaps.</TooltipContent>
        </Tooltip>

        {workspaceMode === "2d" && (
          <>
        {/* Undo / Redo */}
        <div className="flex shrink-0 items-center gap-0.5">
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

        <div className="hidden h-4 w-px bg-slate-200 sm:block" />

        {/* Zoom Controls */}
        <div className="flex shrink-0 items-center gap-0.5 rounded-lg bg-slate-50 px-1 py-0.5">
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
              className="hidden sm:inline-flex"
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
      <div className="editor-account-actions flex min-w-0 flex-wrap items-center justify-end gap-1.5">
        {workspaceMode === "2d" && (
          <>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setToolSearchOpen(true)}
              aria-label="Search commands (Ctrl/Cmd+K)"
              className="flex h-8 shrink-0 items-center gap-2 rounded-lg bg-slate-100/75 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span className="hidden 2xl:inline">Commands</span>
              <kbd className="hidden min-[1750px]:inline-block rounded bg-white px-1.5 py-0.5 font-mono text-2xs text-slate-500">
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

        {isClient && (
          <Button variant="outline" size="sm" onClick={() => setShareOpen(true)}>
            <Share2 className="h-3.5 w-3.5" />
            Share
          </Button>
        )}

        {isArchitect && (
          <>
            <Button variant="outline" size="sm" onClick={() => setSharedPlansOpen(true)}>
              Shared plans
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="gap-1.5">
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden min-[23rem]:inline">Export</span><span className="sr-only min-[23rem]:hidden">Export</span>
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
          </>
        )}
        <AccountControls />
      </div>

      <Dialog open={Boolean(floorDeletion)} onOpenChange={(open) => { if (!open) setDeleteFloorId(null); }}>
        {floorDeletion && (
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="break-words">Delete {floorDeletion.floor.name}?</DialogTitle>
              <DialogDescription className="break-words">
                {floorDeletion.objectCount > 0
                  ? `This removes the floor and its ${floorDeletion.objectCount} ${floorDeletion.objectCount === 1 ? "object" : "objects"}.`
                  : "This removes the selected floor."}
                {floorDeletion.linkedStairCount > 0 && ` It also removes ${floorDeletion.linkedStairCount} linked ${floorDeletion.linkedStairCount === 1 ? "staircase" : "staircases"} on other floors.`}
                {floorDeletion.affectsStack && " Floors above move down."}
                {floorDeletion.affectsInheritedSlabs && " Slabs inherited from this floor may change."}
                {" You can undo this in the editor."}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDeleteFloorId(null)}>Cancel</Button>
              <Button variant="destructive" size="sm" onClick={confirmFloorDeletion}>Delete floor</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={floorCreationOpen} onOpenChange={setFloorCreationOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create a floor above</DialogTitle>
            <DialogDescription>
              Choose a base level and decide what architectural data the new floor starts with. Its elevation follows the top of the base floor&apos;s walls.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <label className="block space-y-1 text-2xs font-medium text-slate-600">
              <span>Build above</span>
              <select
                value={creationBaseFloorId}
                onChange={(event) => setCreationBaseFloorId(event.target.value)}
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              >
                {[...project.floors]
                  .sort((a, b) => a.elevationMm - b.elevationMm)
                  .map((floor) => (
                    <option key={floor.id} value={floor.id}>
                      {floor.name} · {formatLength(floor.elevationMm, project.settings.unit)}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block space-y-1 text-2xs font-medium text-slate-600">
              <span>Floor name</span>
              <Input value={newFloorName} onChange={(event) => setNewFloorName(event.target.value)} />
            </label>
            {(() => {
              const source = project.floors.find((floor) => floor.id === creationBaseFloorId);
              return source ? (
                <p className="rounded-md bg-slate-50 px-3 py-2 text-2xs text-slate-500">
                  New elevation: {formatLength(
                    getFloorElevationFromWallTop(
                      source,
                      project.objects,
                      project.activeFloorId,
                      project.settings.defaultWallHeightMm
                    ),
                    project.settings.unit
                  )}
                  <span className="ml-1">(top of {source.name}&apos;s walls)</span>
                </p>
              ) : null;
            })()}
            <div className="space-y-2">
              <div className="text-2xs font-semibold text-slate-700">Starting layout</div>
              {([
                ["duplicate", "Duplicate entire floor", "Copy rooms, walls, openings, and structural elements. Furniture and room contents stay on the lower floor."],
                ["walls-only", "Walls only", "Copy the wall layout and dimensions. Enclosed rooms are generated from the copied walls in 3D."],
                ["slab-only", "Structural slab only", "Create an empty level with a slab that follows the selected floor’s footprint."],
              ] as Array<[FloorCreationMode, string, string]>).map(([mode, title, description]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={creationMode === mode}
                  onClick={() => setCreationMode(mode)}
                  className={`w-full rounded-md border p-3 text-left transition-colors ${
                    creationMode === mode
                      ? "border-blue-500 bg-blue-50/70"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-800">{title}</div>
                  <div className="mt-1 text-2xs leading-4 text-slate-500">{description}</div>
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="outline" size="sm" onClick={() => setFloorCreationOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={createFloor} disabled={!creationBaseFloorId}>Create floor</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={floorSettingsOpen} onOpenChange={setFloorSettingsOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Floor settings</DialogTitle>
            <DialogDescription>
              Height changes move linked floors above this one. All values are stored in millimetres and shown in your project unit.
            </DialogDescription>
          </DialogHeader>
          {floorSettingsDraft && (
            <div className="space-y-4 text-xs">
              <label className="block space-y-1 text-2xs font-medium text-slate-600">
                <span>Floor name</span>
                <Input
                  value={floorSettingsDraft.name}
                  onChange={(event) => setFloorSettingsDraft((current) => current
                    ? { ...current, name: event.target.value }
                    : current
                  )}
                />
              </label>
              <div className="rounded-md bg-slate-50 px-3 py-2 text-2xs text-slate-500">
                Floor elevation · {formatLength(floorSettingsDraft.elevationMm, project.settings.unit)}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FloorDimensionInput
                  label="Floor-to-floor height"
                  valueMm={floorSettingsDraft.floorToFloorHeightMm}
                  unit={project.settings.unit}
                  minMm={100}
                  maxMm={10000}
                  onChangeMm={(value) => setFloorSettingsDraft((current) => current
                    ? { ...current, floorToFloorHeightMm: value }
                    : current
                  )}
                />
                <FloorDimensionInput
                  label="Ceiling height"
                  valueMm={floorSettingsDraft.defaultCeilingHeightMm}
                  unit={project.settings.unit}
                  minMm={100}
                  maxMm={10000}
                  onChangeMm={(value) => setFloorSettingsDraft((current) => current
                    ? { ...current, defaultCeilingHeightMm: value }
                    : current
                  )}
                />
                <FloorDimensionInput
                  label="Slab thickness"
                  valueMm={floorSettingsDraft.slabThicknessMm}
                  unit={project.settings.unit}
                  minMm={50}
                  maxMm={600}
                  onChangeMm={(value) => setFloorSettingsDraft((current) => current
                    ? { ...current, slabThicknessMm: value }
                    : current
                  )}
                />
                <FloorDimensionInput
                  label="Slab perimeter inset"
                  valueMm={floorSettingsDraft.slabInsetMm}
                  unit={project.settings.unit}
                  minMm={0}
                  maxMm={500}
                  onChangeMm={(value) => setFloorSettingsDraft((current) => current
                    ? { ...current, slabInsetMm: value }
                    : current
                  )}
                />
              </div>
              <label className="block space-y-1 text-2xs font-medium text-slate-600">
                <span>Ceiling finish</span>
                <select
                  className="flex h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
                  value={floorSettingsDraft.ceilingTextureId ?? ""}
                  disabled={!project.floors.some((floor) => floor.parentFloorId === floorSettingsDraft.id)}
                  onChange={(event) => {
                    const ceilingTextureId = event.target.value || undefined;
                    setFloorSettingsDraft((current) => current ? { ...current, ceilingTextureId } : current);
                  }}
                >
                  <option value="">Plain plaster</option>
                  {WALL_TEXTURES.map((texture) => <option key={texture.id} value={texture.id}>{texture.name}</option>)}
                </select>
                <span className="block text-slate-500">
                  {project.floors.some((floor) => floor.parentFloorId === floorSettingsDraft.id)
                    ? "Applied to the underside of the floor above, with no added thickness."
                    : "No floor above. This storey stays open to the roof."}
                </span>
              </label>
              <p className="text-2xs leading-4 text-slate-400">
                The inset applies to the slab core. The visible floor finish extends to the wall line to avoid edge gaps.
              </p>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <Button variant="outline" size="sm" onClick={() => setFloorSettingsOpen(false)}>Cancel</Button>
                <Button size="sm" onClick={saveFloorSettings}>Save settings</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {isClient && <SharePlanDialog open={shareOpen} onOpenChange={setShareOpen} project={project} />}
      {isArchitect && <SharedPlansDialog
        key={account.id}
        open={sharedPlansOpen}
        onOpenChange={setSharedPlansOpen}
        onLoad={(next) => { setSharedPlansOpen(false); openEditablePlan(next); }}
      />}

      <HouseBuilderDialog open={houseOpen} onOpenChange={setHouseOpen} currentProject={project} onLoad={openEditablePlan} />

      <Dialog open={Boolean(templateOpen)} onOpenChange={(open) => { if (!open) setTemplateOpen(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Open {templateOpen === "courtyard" ? CURVE_COURTYARD_HOUSE_NAME : NAVY_BALCONY_STARTER_NAME}?</DialogTitle>
            <DialogDescription>
              Opening this editable starter replaces the current plan saved in this browser.
              {" "}{isArchitect ? "Download a backup first if you want to keep it." : "This cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setTemplateOpen(null)}>Cancel</Button>
            {isArchitect && <Button variant="outline" onClick={handleExportJson}>Download current plan</Button>}
            <Button onClick={() => {
              openEditablePlan(templateOpen === "courtyard" ? createCurveCourtyardHouse() : createInitialPlannerProject());
              setTemplateOpen(null);
            }}>Replace with starter</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={referenceOpen} onOpenChange={setReferenceOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Plan reference image</DialogTitle>
            <DialogDescription>
              Enter a known width to scale the image. Use Select to drag it into place, or enter the coordinates of its top-left corner.
              Hold Shift while dragging to select objects over the image.
            </DialogDescription>
          </DialogHeader>
          {project.referenceImage && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <label className="space-y-1 text-xs text-slate-600">
                  <span>Known width ({project.settings.unit})</span>
                  <Input type="number" min="0.1" step="0.1" value={referenceWidthDraft} onChange={(event) => setReferenceWidthDraft(Number(event.target.value))} />
                </label>
                <label className="space-y-1 text-xs text-slate-600">
                  <span>Origin X ({project.settings.unit})</span>
                  <Input type="number" step="0.1" value={referenceXDraft} onChange={(event) => setReferenceXDraft(Number(event.target.value))} />
                </label>
                <label className="space-y-1 text-xs text-slate-600">
                  <span>Origin Y ({project.settings.unit})</span>
                  <Input type="number" step="0.1" value={referenceYDraft} onChange={(event) => setReferenceYDraft(Number(event.target.value))} />
                </label>
              </div>
              <label className="block space-y-2 text-xs text-slate-600">
                <span className="flex justify-between"><span>Opacity</span><span>{Math.round(referenceOpacityDraft * 100)}%</span></span>
                <input type="range" min="0.1" max="1" step="0.05" value={referenceOpacityDraft} onChange={(event) => setReferenceOpacityDraft(Number(event.target.value))} className="w-full accent-blue-600" />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={project.referenceImage.visible}
                  onChange={(event) => executeCommand(createReferenceImageCommand(
                    { ...project.referenceImage!, visible: event.target.checked }, "Change reference visibility"
                  ))}
                  className="accent-blue-600"
                />
                Show reference while drafting
              </label>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => {
                    actionDeleteReferenceImage();
                    setReferenceOpen(false);
                  }}
                >Remove reference</Button>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setReferenceOpen(false)}>Cancel</Button>
                  <Button size="sm" onClick={saveReferenceSettings}>Apply</Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </header>
  );
}
