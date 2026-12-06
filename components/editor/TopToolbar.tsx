"use client";

import { useRef, useState } from "react";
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
  Plus,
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
import { createGardenHouseProject, createGalleryLoungeProject, createJuniperReadingRoomProject, createLinenBedroomProject, createSunlitLoungeProject } from "@/lib/storage/sampleProject";
import { useAccount } from "@/components/auth/AccountProvider";
import { AccountControls } from "@/components/auth/AccountControls";
import { SharePlanDialog, SharedPlansDialog } from "./PlanShareDialogs";
import { HouseBuilderDialog } from "./HouseBuilderDialog";
import { exportStageAsPng } from "@/lib/export/exportPng";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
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
    <label className="space-y-1 text-[11px] font-medium text-slate-600">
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

const INTERIOR_TEMPLATES = [
  { name: "Juniper Reading Room", description: "A juniper-green feature wall, walnut library, and an ember-coloured reading chair.",
    preview: "/models/furniture/previews/juniper-library.svg", create: createJuniperReadingRoomProject },
  { name: "Gallery Lounge", description: "Stone upholstery, ivory barrel chairs and tall black-framed glazing.",
    preview: "/models/furniture/previews/gallery-sofa.svg", create: createGalleryLoungeProject },
  { name: "Linen & Oak Bedroom", description: "A slatted oak bed, a sage wall and matching nightstands.",
    preview: "/models/furniture/previews/oak-platform-bed.svg", create: createLinenBedroomProject },
  { name: "Sunlit Lounge", description: "Cream linen, cane seating and a round woven coffee table.",
    preview: "/models/furniture/previews/linen-sofa.svg", create: createSunlitLoungeProject },
] as const;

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const referenceFileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [sharedPlansOpen, setSharedPlansOpen] = useState(false);
  const [floorCreationOpen, setFloorCreationOpen] = useState(false);
  const [floorSettingsOpen, setFloorSettingsOpen] = useState(false);
  const [houseOpen, setHouseOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [pendingInterior, setPendingInterior] = useState<(typeof INTERIOR_TEMPLATES)[number] | null>(null);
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
  const loadSampleProject = useProjectStore((s) => s.loadSampleProject);
  const setProject = useProjectStore((s) => s.setProject);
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
      draft.ceilingThicknessMm >= 30 && draft.ceilingThicknessMm <= 400 &&
      draft.slabInsetMm >= 0 && draft.slabInsetMm <= 500 &&
      [draft.floorToFloorHeightMm, draft.defaultCeilingHeightMm, draft.slabThicknessMm,
        draft.ceilingThicknessMm, draft.slabInsetMm].every(Number.isFinite);
    if (!valid) {
      toast.error("Check the floor dimensions and try again");
      return;
    }
    patchFloor(draft.id, {
      name: draft.name.trim(),
      floorToFloorHeightMm: draft.floorToFloorHeightMm,
      defaultCeilingHeightMm: draft.defaultCeilingHeightMm,
      slabThicknessMm: draft.slabThicknessMm,
      ceilingThicknessMm: draft.ceilingThicknessMm,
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
    useEditorStore.getState().clearSelection();
    useEditorStore.getState().fitToScreen();
    toast.success("Created new blank project");
  };

  const handleLoadSample = () => {
    setTemplateOpen(false);
    clearHistory();
    loadSampleProject();
    useEditorStore.getState().clearSelection();
    setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
    toast.success("Loaded Cedar House sample plan");
  };

  const handleLoadGarden = () => {
    setTemplateOpen(false);
    clearHistory();
    setProject(createGardenHouseProject());
    useProjectStore.getState().saveNow();
    useEditorStore.getState().clearSelection();
    setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
    toast.success("Loaded Garden Cottage sample plan");
  };

  const handleLoadInterior = () => {
    if (!pendingInterior) return;
    const next = pendingInterior.create();
    clearHistory();
    setProject(next);
    const saved = useProjectStore.getState().saveNow();
    useEditorStore.getState().clearSelection();
    useEditorStore.getState().setWorkspaceMode("2d");
    setTimeout(() => useEditorStore.getState().fitToScreen(), 50);
    setPendingInterior(null);
    setTemplateOpen(false);
    if (saved) toast.success(`Loaded ${next.name}`);
    else toast.warning(`Loaded ${next.name}, but browser storage could not save it.`);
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

  const chooseImport = (kind: "json" | "image") => {
    if (account) {
      (kind === "json" ? fileInputRef : referenceFileInputRef).current?.click();
      return;
    }
    setPrompt({
      mode: "signin",
      reason: kind === "json"
        ? "Sign in to open an EK Planner JSON file. You can still build as a guest."
        : "Sign in to import a reference image. You can still build as a guest.",
    });
  };

  const handleImportReferenceImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !account) return;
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
      if (!await checkFileAccess()) return;
      setProject({ ...useProjectStore.getState().project, referenceImage }, true);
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
    setProject({
      ...project,
      referenceImage: {
        ...image,
        widthMm,
        x: unitToMm(referenceXDraft, project.settings.unit),
        y: unitToMm(referenceYDraft, project.settings.unit),
        opacity: Math.max(0, Math.min(1, referenceOpacityDraft)),
      },
    }, true);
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
            <DropdownMenuItem onClick={() => setHouseOpen(true)}>
              <House className="h-3.5 w-3.5" />
              Build a House...
            </DropdownMenuItem>
            {workspaceMode === "2d" && (
              <>
                <DropdownMenuItem onClick={handleNewBlank}>
                  <FilePlus2 className="h-3.5 w-3.5" />
                  New Blank Project
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTemplateOpen(true)}>
                  <Square className="h-3.5 w-3.5" />
                  Browse Starter Templates...
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => chooseImport("image")}>
                  <ImagePlus className="h-3.5 w-3.5" />
                  {project.referenceImage ? "Replace Plan Reference Image..." : "Import Plan Reference Image..."}
                  {!account && <span className="ml-auto text-xs text-slate-500">Sign in</span>}
                </DropdownMenuItem>
                {project.referenceImage && (
                  <DropdownMenuItem onClick={openReferenceSettings}>
                    <Ruler className="h-3.5 w-3.5" />
                    Scale and Adjust Reference Image...
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => chooseImport("json")}>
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
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportJson}
            />
            <input
              ref={referenceFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/*"
              className="hidden"
              onChange={handleImportReferenceImage}
            />
          </>
        )}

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
            className="min-w-0 max-w-[190px] truncate rounded px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            {project.name}
          </button>
        ) : (
          <span className="min-w-0 max-w-[190px] truncate px-2 py-1 text-xs font-medium text-slate-800">
            {project.name}
          </span>
        )}

        {activeFloor && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Select floor, current floor ${activeFloor.name}`}
                className="flex min-w-[3rem] max-w-[150px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Layers className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="truncate">{activeFloor.name}</span>
                <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">Floors</div>
              {[...project.floors]
                .sort((a, b) => b.elevationMm - a.elevationMm)
                .map((floor) => (
                  <DropdownMenuItem
                    key={floor.id}
                    onSelect={() => {
                      setActiveFloor(floor.id);
                      useEditorStore.getState().activateFloorSelection(floor.id);
                    }}
                    className="justify-between gap-3"
                    aria-current={floor.id === activeFloor.id ? "true" : undefined}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${floor.id === activeFloor.id ? "bg-blue-600" : "bg-slate-200"}`} />
                      <span className="truncate">{floor.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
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
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Save Status */}
        <div className="hidden xl:flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-600">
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
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 p-0.5">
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

        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" aria-pressed={freePlacement}
              onClick={() => useEditorStore.getState().setFreePlacement(!freePlacement)}
              className={`whitespace-nowrap rounded border px-2 py-1 text-[11px] font-medium ${freePlacement ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              Free Placement
            </button>
          </TooltipTrigger>
          <TooltipContent>Place without terrace or stair snapping, and allow 3D overlaps.</TooltipContent>
        </Tooltip>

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
              <span className="hidden xl:inline">Search commands...</span>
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
          </>
        )}
        <AccountControls />
      </div>

      <Dialog open={floorCreationOpen} onOpenChange={setFloorCreationOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create a floor above</DialogTitle>
            <DialogDescription>
              Choose a base level and decide what architectural data the new floor starts with. Its elevation follows the top of the base floor&apos;s walls.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <label className="block space-y-1 text-[11px] font-medium text-slate-600">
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
            <label className="block space-y-1 text-[11px] font-medium text-slate-600">
              <span>Floor name</span>
              <Input value={newFloorName} onChange={(event) => setNewFloorName(event.target.value)} />
            </label>
            {(() => {
              const source = project.floors.find((floor) => floor.id === creationBaseFloorId);
              return source ? (
                <p className="rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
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
              <div className="text-[11px] font-semibold text-slate-700">Starting layout</div>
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
                  <div className="mt-1 text-[11px] leading-4 text-slate-500">{description}</div>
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
              <label className="block space-y-1 text-[11px] font-medium text-slate-600">
                <span>Floor name</span>
                <Input
                  value={floorSettingsDraft.name}
                  onChange={(event) => setFloorSettingsDraft((current) => current
                    ? { ...current, name: event.target.value }
                    : current
                  )}
                />
              </label>
              <div className="rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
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
                  label="Ceiling thickness"
                  valueMm={floorSettingsDraft.ceilingThicknessMm}
                  unit={project.settings.unit}
                  minMm={30}
                  maxMm={400}
                  onChangeMm={(value) => setFloorSettingsDraft((current) => current
                    ? { ...current, ceilingThicknessMm: value }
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
              <p className="text-[10px] leading-4 text-slate-400">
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

      <Dialog open={templateOpen} onOpenChange={(open) => {
        setTemplateOpen(open);
        if (!open) setPendingInterior(null);
      }}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{pendingInterior ? `Load ${pendingInterior.name}?` : "Start from a template"}</DialogTitle>
            <DialogDescription>
              {pendingInterior
                ? `This replaces the open plan in this browser. ${isArchitect ? "Download a backup first if you want to keep it." : "This cannot be undone."}`
                : "Choose a starter layout, then adjust the rooms and dimensions to fit your project."}
            </DialogDescription>
          </DialogHeader>
          {pendingInterior ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setPendingInterior(null)}>Back</Button>
              {isArchitect && <Button variant="outline" onClick={handleExportJson}>Download current plan</Button>}
              <Button onClick={handleLoadInterior}>Replace with template</Button>
            </div>
          ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {INTERIOR_TEMPLATES.map((template) => (
              <button key={template.name} type="button" onClick={() => setPendingInterior(template)}
                className="rounded-lg border border-stone-200 p-3 text-left transition-colors hover:border-amber-500 hover:bg-amber-50/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={template.preview} alt="" className="mb-2 h-20 w-full rounded-md bg-stone-100 object-contain" />
                <span className="block text-sm font-semibold text-slate-800">{template.name}</span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{template.description}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={handleLoadGarden}
              className="rounded-lg border border-emerald-200 p-4 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50/50 sm:col-span-2"
            >
              <div className="mb-3 flex h-24 items-center justify-center gap-3 rounded-md bg-emerald-50 p-3" aria-hidden="true">
                <span className="h-12 w-12 rounded-full bg-emerald-300 ring-4 ring-emerald-100" />
                <div className="grid h-full w-28 grid-cols-2 gap-1 rounded border-4 border-amber-700 bg-amber-50 p-1">
                  <span className="rounded-sm bg-amber-200" /><span className="row-span-2 rounded-sm bg-orange-100" /><span className="rounded-sm bg-cyan-100" />
                </div>
                <span className="h-16 w-8 rounded border-2 border-stone-300 bg-stone-200" />
              </div>
              <div className="text-sm font-semibold text-slate-800">Garden Cottage</div>
              <p className="mt-1 text-xs leading-5 text-slate-500">A simple one-bedroom house with a pitched roof, oak trees, planted beds, a pebble path, patio swing and driveway.</p>
            </button>
            <button
              type="button"
              onClick={() => {
                setTemplateOpen(false);
                handleNewBlank();
              }}
              className="rounded-lg border border-slate-200 p-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/50"
            >
              <div className="mb-3 flex h-24 items-center justify-center rounded-md bg-slate-50 text-slate-400">
                <FilePlus2 className="h-8 w-8" />
              </div>
              <div className="text-sm font-semibold text-slate-800">Blank plan</div>
              <p className="mt-1 text-xs leading-5 text-slate-500">Start with an empty canvas and draw your own layout.</p>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="rounded-lg border border-slate-200 p-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/50"
            >
              <div className="mb-3 flex h-24 items-center justify-center rounded-md bg-slate-50 p-3">
                <div className="grid h-full w-full grid-cols-3 grid-rows-2 gap-1 rounded border-2 border-slate-500 p-1">
                  <span className="col-span-2 rounded-sm bg-blue-100" />
                  <span className="rounded-sm bg-cyan-100" />
                  <span className="rounded-sm bg-amber-100" />
                  <span className="col-span-2 rounded-sm bg-emerald-100" />
                </div>
              </div>
              <div className="text-sm font-semibold text-slate-800">Cedar House</div>
              <p className="mt-1 text-xs leading-5 text-slate-500">A three-storey family home with four bedrooms, warm oak floors, connected stairs and a roof terrace.</p>
            </button>
          </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={referenceOpen} onOpenChange={setReferenceOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Plan reference image</DialogTitle>
            <DialogDescription>
              Enter a known overall width to scale the image. Position uses the plan origin; adjust opacity so new walls remain easy to see.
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
                  onChange={(event) => setProject({ ...project, referenceImage: { ...project.referenceImage!, visible: event.target.checked } }, true)}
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
                    const { referenceImage: _removed, ...withoutReference } = project;
                    setProject(withoutReference, true);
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
