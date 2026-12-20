import type Konva from "konva";
import { create } from "zustand";
import type {
  DoorSwingDirection,
  ElectricalVariant,
  FenceStyle,
  PlanObject,
  PlotObject,
  Point2D,
  StairDesignValues,
} from "@/types/objects";
import type { ToolId } from "@/types/tools";
import { getToolDefinition } from "@/types/tools";
import type { SnapGuide, SnapKind } from "@/lib/snapping/snapEngine";
import { getCombinedBoundingBox } from "@/lib/geometry/math";
import {
  clampZoom,
  fitBoundsToViewport,
  zoomAroundScreenPoint,
} from "@/lib/geometry/viewport";
import { useProjectStore } from "./projectStore";
import { DEFAULT_FURNITURE_ASSET_ID, getFurnitureAssetById } from "@/lib/furniture/library";
import { getElectricalCatalogItem } from "@/lib/electrical/catalog";

export type InspectorTab = "layers" | "properties" | "areas" | "history";
type CanvasRegion = { kind: "reference" } | { kind: "enclosure"; loopId: string };

export interface TransformHudState {
  mode: "move" | "resize" | "rotate";
  x?: number;
  y?: number;
  width?: number;
  depth?: number;
  rotation?: number;
}

export interface ContextMenuState {
  screenX: number;
  screenY: number;
  worldPt: Point2D;
  targetObjectId: string | null;
}

export interface ContextualTipState {
  id: string;
  message: string;
  shortcut?: string;
}

export interface StairPlacementConfig extends StairDesignValues {
  configuredPlacement: boolean;
}

const SWING_CYCLE: DoorSwingDirection[] = [
  "left-in",
  "left-out",
  "right-in",
  "right-out",
];

interface EditorState {
  workspaceMode: "2d" | "3d";
  setWorkspaceMode: (mode: "2d" | "3d") => void;
  powerPreviewOpen: boolean;
  openPowerPreview: () => void;
  setPowerPreviewOpen: (open: boolean) => void;
  /** Completing an outline on pointer-down must not select the object underneath on the following click. */
  ignoreNextSelectionClick: boolean;
  activeTool: ToolId;
  selectedFurnitureAssetId: string | null;
  selectedElectricalVariant: ElectricalVariant | null;
  selectedFenceStyle: FenceStyle;
  selectedDoorStyleId: string;
  selectedWindowStyleId: string;
  stairPlacementConfig: StairPlacementConfig;
  electricalLinkSwitchId: string | null;
  selectedIds: string[];
  selectedRegion: CanvasRegion | null;
  selectRegion: (region: CanvasRegion) => void;
  selectedIdsByFloor: Record<string, string[]>;
  enteredGroupId: string | null;
  selectedGuideId: string | null;
  editingTextId: string | null;
  zoom: number;
  pan: Point2D;
  viewportSize: { width: number; height: number };
  cursorWorldMm: Point2D | null;
  cursorScreen: Point2D | null;
  isSpacePressed: boolean;
  isCtrlPressed: boolean;
  isShiftPressed: boolean;
  isAltPressed: boolean;
  freePlacement: boolean;
  setFreePlacement: (enabled: boolean) => void;
  isPanning: boolean;
  leftSidebarOpen: boolean;
  toolPanel: "build" | "furnish" | "annotate";
  setToolPanel: (panel: "build" | "furnish" | "annotate") => void;
  rightSidebarOpen: boolean;
  rightInspectorTab: InspectorTab;
  shortcutsDialogOpen: boolean;
  toolSearchOpen: boolean;
  settingsDialogOpen: boolean;
  onboardingOpen: boolean;
  activeSnapGuides: SnapGuide[];
  activeEndpointSnap: Point2D | null;
  activeSnapLabels: string[];
  activeSnapKind: SnapKind | null;
  activeTransformHud: TransformHudState | null;
  plotResizePreview: { source: PlotObject; next: PlotObject } | null;
  contextMenu: ContextMenuState | null;
  activeContextualTip: ContextualTipState | null;
  openingPlacementSwing: DoorSwingDirection;
  openingPlacementRotationOffset: number;
  pendingGuideDrag: { orientation: "horizontal" | "vertical"; positionMm: number } | null;
  clipboardObjects: PlanObject[];
  stageRef: Konva.Stage | null;

  setActiveTool: (tool: ToolId) => void;
  setSelectedFurnitureAssetId: (assetId: string) => void;
  selectElectricalVariant: (variant: ElectricalVariant) => void;
  setSelectedFenceStyle: (style: FenceStyle) => void;
  setSelectedDoorStyleId: (styleId: string) => void;
  setSelectedWindowStyleId: (styleId: string) => void;
  setStairPlacementConfig: (config: StairPlacementConfig) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelectionId: (id: string) => void;
  activateFloorSelection: (floorId: string) => void;
  clearSelection: () => void;
  setEnteredGroupId: (groupId: string | null) => void;
  setSelectedGuideId: (guideId: string | null) => void;
  setEditingTextId: (id: string | null) => void;
  setClipboardObjects: (objects: PlanObject[]) => void;
  setZoomAndPan: (zoom: number, pan: Point2D) => void;
  zoomByFactor: (factor: number, anchorScreen?: Point2D) => void;
  setZoomExact: (zoom: number) => void;
  setPan: (pan: Point2D) => void;
  setViewportSize: (width: number, height: number) => void;
  fitToScreen: () => void;
  zoomToSelected: () => void;
  setCursorWorldMm: (pt: Point2D | null, screenPt?: Point2D | null) => void;
  setSpacePressed: (pressed: boolean) => void;
  setCtrlPressed: (pressed: boolean) => void;
  setShiftPressed: (pressed: boolean) => void;
  setAltPressed: (pressed: boolean) => void;
  setIsPanning: (panning: boolean) => void;
  setLeftSidebarOpen: (open: boolean) => void;
  setRightSidebarOpen: (open: boolean) => void;
  setRightInspectorTab: (tab: InspectorTab) => void;
  setShortcutsDialogOpen: (open: boolean) => void;
  setToolSearchOpen: (open: boolean) => void;
  setSettingsDialogOpen: (open: boolean) => void;
  setOnboardingOpen: (open: boolean) => void;
  setSnapVisuals: (
    guides: SnapGuide[],
    endpoint: Point2D | null,
    labels: string[],
    primaryKind?: SnapKind | null
  ) => void;
  setActiveTransformHud: (hud: TransformHudState | null) => void;
  setContextMenu: (menu: ContextMenuState | null) => void;
  setActiveContextualTip: (tip: ContextualTipState | null) => void;
  cycleOpeningPlacementSwing: (step?: 1 | -1) => void;
  rotateOpeningPlacementOffset: (deltaDeg?: number) => void;
  setPendingGuideDrag: (
    guide: { orientation: "horizontal" | "vertical"; positionMm: number } | null
  ) => void;
  setStageRef: (stage: Konva.Stage | null) => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  selectedFenceStyle: "picket",
  setSelectedFenceStyle: (selectedFenceStyle) => set({ selectedFenceStyle }),
  workspaceMode: "2d",
  setWorkspaceMode: (workspaceMode) => set({ workspaceMode, selectedRegion: null, electricalLinkSwitchId: null, powerPreviewOpen: false }),
  powerPreviewOpen: false,
  openPowerPreview: () => set({ workspaceMode: "3d", electricalLinkSwitchId: null, powerPreviewOpen: true }),
  setPowerPreviewOpen: (powerPreviewOpen) => set({ powerPreviewOpen }),
  ignoreNextSelectionClick: false,
  activeTool: "select",
  selectedFurnitureAssetId: DEFAULT_FURNITURE_ASSET_ID,
  selectedElectricalVariant: null,
  selectedDoorStyleId: "door-classic-model",
  selectedWindowStyleId: "window-single-light",
  stairPlacementConfig: {
    stairShape: "straight",
    stepCount: 15,
    stepDepthMm: 240,
    landingCount: 1,
    widthMm: 3600,
    depthMm: 1000,
    fromFloorId: "floor-ground",
    toFloorId: "",
    spiralOuterRadiusMm: 1100,
    spiralInnerRadiusMm: 115,
    spiralTurns: 1,
    clockwise: true,
    treadThicknessMm: 50,
    centralPoleEnabled: true,
    centralPoleRadiusMm: 80,
    centralPoleMaterial: "steel",
    outerRailingEnabled: true,
    leftRailingEnabled: true,
    rightRailingEnabled: true,
    innerRailingEnabled: false,
    railingStyle: "vertical-metal",
    railingMaterial: "stainless",
    railingColor: "#475569",
    glassOpacity: 0.34,
    railingHeightMm: 900,
    balusterSpacingMm: 110,
    handrailThicknessMm: 45,
    openingAuto: true,
    openingClearanceMm: 100,
    stairOpeningShape: "circle",
    wallAlignmentAuto: true,
    manualPositionOverride: false,
    wallAlignmentMode: "auto",
    wallSnapDistanceMm: 700,
    wallClearanceMm: 80,
    headroomClearanceMm: 2100,
    openingOffsetXmm: 0,
    openingOffsetYmm: 0,
    openingRotationDeg: 0,
    rotationDeg: 0,
    configuredPlacement: false,
  },
  electricalLinkSwitchId: null,
  selectedIds: [],
  selectedRegion: null,
  selectRegion: (selectedRegion) => {
    get().clearSelection();
    set({ selectedRegion, rightInspectorTab: "properties" });
  },
  selectedIdsByFloor: {},
  enteredGroupId: null,
  selectedGuideId: null,
  editingTextId: null,
  zoom: 0.8,
  pan: { x: 180, y: 120 },
  viewportSize: { width: 1000, height: 700 },
  cursorWorldMm: null,
  cursorScreen: null,
  isSpacePressed: false,
  isCtrlPressed: false,
  isShiftPressed: false,
  isAltPressed: false,
  freePlacement: false,
  isPanning: false,
  leftSidebarOpen: true,
  toolPanel: "build",
  setToolPanel: (toolPanel) => { get().setActiveTool("select"); set({ toolPanel }); },
  rightSidebarOpen: true,
  rightInspectorTab: "properties",
  shortcutsDialogOpen: false,
  toolSearchOpen: false,
  settingsDialogOpen: false,
  onboardingOpen: false,
  activeSnapGuides: [],
  activeEndpointSnap: null,
  activeSnapLabels: [],
  activeSnapKind: null,
  activeTransformHud: null,
  plotResizePreview: null,
  contextMenu: null,
  activeContextualTip: null,
  openingPlacementSwing: "left-in",
  openingPlacementRotationOffset: 0,
  pendingGuideDrag: null,
  clipboardObjects: [],
  stageRef: null,

  setActiveTool: (tool) =>
    set({
      activeTool: tool,
      selectedRegion: null,
      selectedElectricalVariant: null,
      electricalLinkSwitchId: null,
      ...(tool === "select" || tool === "pan" ? {} : {
        toolPanel: tool === "furniture-asset" ? (getFurnitureAssetById(get().selectedFurnitureAssetId)?.category === "lighting" ? "annotate" : "furnish") :
          ["measurements", "electrical"].includes(getToolDefinition(tool).category ?? "") ? "annotate" : "build",
      }),
      ...(tool === "fence" ? { leftSidebarOpen: true } : {}),
      activeSnapGuides: [],
      activeEndpointSnap: null,
      activeSnapLabels: [],
      activeSnapKind: null,
      openingPlacementRotationOffset: 0,
    }),

  setSelectedFurnitureAssetId: (assetId) => set({ selectedFurnitureAssetId: assetId }),
  selectElectricalVariant: (variant) => {
    const item = getElectricalCatalogItem(variant);
    if (!item) return;
    get().setActiveTool(item.tool);
    set({ selectedElectricalVariant: variant });
  },
  setSelectedDoorStyleId: (styleId) => set({ selectedDoorStyleId: styleId }),
  setSelectedWindowStyleId: (styleId) => set({ selectedWindowStyleId: styleId }),
  setStairPlacementConfig: (config) => set({ stairPlacementConfig: config }),

  setSelectedIds: (ids) =>
    set((state) => {
      const project = useProjectStore.getState().project;
      const selectionKey = `${project.id}:${project.activeFloorId}`;
      return {
        selectedIds: ids,
        selectedRegion: null,
        selectedIdsByFloor: { ...state.selectedIdsByFloor, [selectionKey]: ids },
        selectedGuideId: ids.length > 0 ? null : state.selectedGuideId,
        rightInspectorTab:
          ids.length > 0 && state.rightInspectorTab === "layers"
            ? "properties"
            : state.rightInspectorTab,
      };
    }),

  toggleSelectionId: (id) =>
    set((state) => {
      const project = useProjectStore.getState().project;
      const selectionKey = `${project.id}:${project.activeFloorId}`;
      const exists = state.selectedIds.includes(id);
      const next = exists
        ? state.selectedIds.filter((item) => item !== id)
        : [...state.selectedIds, id];
      return {
        selectedIds: next,
        selectedRegion: null,
        selectedIdsByFloor: { ...state.selectedIdsByFloor, [selectionKey]: next },
        selectedGuideId: next.length > 0 ? null : state.selectedGuideId,
        rightInspectorTab:
          next.length > 0 && state.rightInspectorTab === "layers"
            ? "properties"
            : state.rightInspectorTab,
      };
    }),

  activateFloorSelection: (floorId) =>
    set((state) => {
      const project = useProjectStore.getState().project;
      const selectionKey = `${project.id}:${floorId}`;
      const validObjectIds = new Set(
        project.objects
          .filter((object) => (object.floorId ?? project.activeFloorId) === floorId)
          .map((object) => object.id)
      );
      return {
        selectedIds: (state.selectedIdsByFloor[selectionKey] ?? []).filter((id) => validObjectIds.has(id)),
        selectedRegion: null,
        enteredGroupId: null,
        selectedGuideId: null,
        editingTextId: null,
      };
    }),

  clearSelection: () =>
    set((state) => {
      const project = useProjectStore.getState().project;
      const selectionKey = `${project.id}:${project.activeFloorId}`;
      return {
        selectedIds: [],
        selectedRegion: null,
        selectedIdsByFloor: { ...state.selectedIdsByFloor, [selectionKey]: [] },
        enteredGroupId: null,
        selectedGuideId: null,
        editingTextId: null,
      };
    }),

  setEnteredGroupId: (groupId) => set({ enteredGroupId: groupId }),
  setSelectedGuideId: (guideId) =>
    set((state) => {
      const project = useProjectStore.getState().project;
      const selectionKey = `${project.id}:${project.activeFloorId}`;
      const selectedIds = guideId ? [] : state.selectedIds;
      return {
        selectedGuideId: guideId,
        selectedRegion: null,
        selectedIds,
        ...(guideId ? { selectedIdsByFloor: { ...state.selectedIdsByFloor, [selectionKey]: [] } } : {}),
      };
    }),
  setEditingTextId: (id) => set({ editingTextId: id }),

  setClipboardObjects: (objects) => set({ clipboardObjects: objects }),

  setZoomAndPan: (zoom, pan) => set({ zoom: clampZoom(zoom), pan }),

  zoomByFactor: (factor, anchorScreen) => {
    const { zoom, pan, viewportSize } = get();
    const anchor = anchorScreen ?? {
      x: viewportSize.width / 2,
      y: viewportSize.height / 2,
    };
    const next = zoomAroundScreenPoint(pan, zoom, zoom * factor, anchor);
    set({ zoom: next.zoom, pan: next.pan });
  },

  setZoomExact: (targetZoom) => {
    const { zoom, pan, viewportSize } = get();
    const anchor = {
      x: viewportSize.width / 2,
      y: viewportSize.height / 2,
    };
    const next = zoomAroundScreenPoint(pan, zoom, targetZoom, anchor);
    set({ zoom: next.zoom, pan: next.pan });
  },

  setPan: (pan) => set({ pan }),

  setViewportSize: (width, height) =>
    set((state) => ({
      viewportSize: { width, height },
      // Keep the same world point centered when panels open or close.
      pan: {
        x: state.pan.x + (width - state.viewportSize.width) / 2,
        y: state.pan.y + (height - state.viewportSize.height) / 2,
      },
    })),

  fitToScreen: () => {
    const { viewportSize } = get();
    const project = useProjectStore.getState().project;
    const layerVisibility = new Map(project.layers.map((layer) => [layer.id, layer.visible]));
    const objects: PlanObject[] = project.objects.filter((o) =>
      o.visible &&
      (o.floorId ?? project.activeFloorId) === project.activeFloorId &&
      layerVisibility.get(o.layerId) !== false
    );
    const reference = project.referenceImage;
    if (reference?.visible) {
      const heightMm = reference.widthMm / reference.aspectRatio;
      objects.push({
        id: "reference-image-fit-bounds",
        type: "room",
        name: "Plan reference image",
        x: reference.x + reference.widthMm / 2,
        y: reference.y + heightMm / 2,
        width: reference.widthMm,
        depth: heightMm,
        height: 0,
        elevationMm: 0,
        rotation: 0,
        layerId: "reference-image",
        visible: true,
        locked: true,
        roomCategory: "custom",
        floorMaterial: "concrete",
        fillColor: "#FFFFFF",
        showArea: false,
      });
    }
    const bounds = getCombinedBoundingBox(objects);
    const next = fitBoundsToViewport(
      bounds,
      viewportSize.width,
      viewportSize.height
    );
    set({ zoom: next.zoom, pan: next.pan });
  },

  zoomToSelected: () => {
    const { selectedIds, viewportSize } = get();
    if (selectedIds.length === 0) return;
    const selectedSet = new Set(selectedIds);
    const objects = useProjectStore
      .getState()
      .project.objects.filter((o) => selectedSet.has(o.id));
    const bounds = getCombinedBoundingBox(objects);
    const next = fitBoundsToViewport(
      bounds,
      viewportSize.width,
      viewportSize.height,
      110
    );
    set({ zoom: next.zoom, pan: next.pan });
  },

  setCursorWorldMm: (pt, screenPt) =>
    set((state) => ({
      cursorWorldMm: pt,
      cursorScreen: screenPt !== undefined ? screenPt : pt === null ? null : state.cursorScreen,
    })),
  setSpacePressed: (pressed) => set({ isSpacePressed: pressed }),
  setCtrlPressed: (pressed) => set({ isCtrlPressed: pressed }),
  setShiftPressed: (pressed) => set({ isShiftPressed: pressed }),
  setFreePlacement: (enabled) => set({ freePlacement: enabled }),
  setAltPressed: (pressed) => set({ isAltPressed: pressed }),
  setIsPanning: (panning) => set({ isPanning: panning }),
  setLeftSidebarOpen: (open) => set({ leftSidebarOpen: open }),
  setRightSidebarOpen: (open) => set({ rightSidebarOpen: open }),
  setRightInspectorTab: (tab) => set({ rightInspectorTab: tab }),
  setShortcutsDialogOpen: (open) => set({ shortcutsDialogOpen: open }),
  setToolSearchOpen: (open) => set({ toolSearchOpen: open }),
  setSettingsDialogOpen: (open) => set({ settingsDialogOpen: open }),
  setOnboardingOpen: (open) => set({ onboardingOpen: open }),
  setSnapVisuals: (guides, endpoint, labels, primaryKind = null) =>
    set({
      activeSnapGuides: guides,
      activeEndpointSnap: endpoint,
      activeSnapLabels: labels,
      activeSnapKind: primaryKind ?? (labels[0] as SnapKind | undefined) ?? null,
    }),
  setActiveTransformHud: (hud) => set({ activeTransformHud: hud }),
  setContextMenu: (menu) => set({ contextMenu: menu }),
  setActiveContextualTip: (tip) => set({ activeContextualTip: tip }),
  cycleOpeningPlacementSwing: (step = 1) =>
    set((state) => {
      const idx = SWING_CYCLE.indexOf(state.openingPlacementSwing);
      const nextIdx = (idx + step + SWING_CYCLE.length) % SWING_CYCLE.length;
      return { openingPlacementSwing: SWING_CYCLE[nextIdx] };
    }),
  rotateOpeningPlacementOffset: (deltaDeg = 90) =>
    set((state) => ({
      openingPlacementRotationOffset:
        (state.openingPlacementRotationOffset + deltaDeg) % 360,
    })),
  setPendingGuideDrag: (guide) => set({ pendingGuideDrag: guide }),
  setStageRef: (stage) => set({ stageRef: stage }),
}));
