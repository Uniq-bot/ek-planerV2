import type Konva from "konva";
import { create } from "zustand";
import type {
  DoorSwingDirection,
  PlanObject,
  Point2D,
} from "@/types/objects";
import type { ToolId } from "@/types/tools";
import type { SnapGuide, SnapKind } from "@/lib/snapping/snapEngine";
import { getCombinedBoundingBox } from "@/lib/geometry/math";
import {
  clampZoom,
  fitBoundsToViewport,
  zoomAroundScreenPoint,
} from "@/lib/geometry/viewport";
import { useProjectStore } from "./projectStore";

export type InspectorTab = "layers" | "properties" | "history";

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

const SWING_CYCLE: DoorSwingDirection[] = [
  "left-in",
  "left-out",
  "right-in",
  "right-out",
];

interface EditorState {
  activeTool: ToolId;
  selectedIds: string[];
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
  isPanning: boolean;
  isAltZooming: boolean;
  leftSidebarOpen: boolean;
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
  contextMenu: ContextMenuState | null;
  activeContextualTip: ContextualTipState | null;
  openingPlacementSwing: DoorSwingDirection;
  openingPlacementRotationOffset: number;
  pendingGuideDrag: { orientation: "horizontal" | "vertical"; positionMm: number } | null;
  clipboardObjects: PlanObject[];
  stageRef: Konva.Stage | null;

  setActiveTool: (tool: ToolId) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelectionId: (id: string) => void;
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
  setIsAltZooming: (zooming: boolean) => void;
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
  activeTool: "select",
  selectedIds: [],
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
  isPanning: false,
  isAltZooming: false,
  leftSidebarOpen: true,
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
      activeSnapGuides: [],
      activeEndpointSnap: null,
      activeSnapLabels: [],
      activeSnapKind: null,
      openingPlacementRotationOffset: 0,
    }),

  setSelectedIds: (ids) =>
    set((state) => ({
      selectedIds: ids,
      selectedGuideId: ids.length > 0 ? null : state.selectedGuideId,
      rightInspectorTab:
        ids.length > 0 && state.rightInspectorTab === "layers"
          ? "properties"
          : state.rightInspectorTab,
    })),

  toggleSelectionId: (id) =>
    set((state) => {
      const exists = state.selectedIds.includes(id);
      const next = exists
        ? state.selectedIds.filter((item) => item !== id)
        : [...state.selectedIds, id];
      return {
        selectedIds: next,
        selectedGuideId: next.length > 0 ? null : state.selectedGuideId,
        rightInspectorTab:
          next.length > 0 && state.rightInspectorTab === "layers"
            ? "properties"
            : state.rightInspectorTab,
      };
    }),

  clearSelection: () =>
    set({
      selectedIds: [],
      enteredGroupId: null,
      selectedGuideId: null,
      editingTextId: null,
    }),

  setEnteredGroupId: (groupId) => set({ enteredGroupId: groupId }),
  setSelectedGuideId: (guideId) =>
    set({
      selectedGuideId: guideId,
      selectedIds: guideId ? [] : get().selectedIds,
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
    set({ viewportSize: { width, height } }),

  fitToScreen: () => {
    const { viewportSize } = get();
    const objects = useProjectStore
      .getState()
      .project.objects.filter((o) => o.visible);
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
  setAltPressed: (pressed) => set({ isAltPressed: pressed }),
  setIsPanning: (panning) => set({ isPanning: panning }),
  setIsAltZooming: (zooming) => set({ isAltZooming: zooming }),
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
