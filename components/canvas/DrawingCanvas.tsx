"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import { Circle, Group, Layer, Line, Stage } from "react-konva";
import { toast } from "sonner";
import { LockKeyhole, Trash2, Undo2 } from "lucide-react";
import { startsCanvasPan, trackCanvasPan } from "@/lib/interactions/mouseHandlers";
import { actionDeleteReferenceImage } from "@/lib/interactions/editorActions";
import {
  isRoomObject,
  isElectricalObject,
  isFurnitureObject,
  isLandscapeObject,
  isOpeningObject,
  isWallObject,
  type FurnitureObject,
  type PlanObject,
  type Point2D,
  type RoomObject,
  type WallObject,
} from "@/types/objects";
import { getToolDefinition } from "@/types/tools";
import {
  distanceBetween,
  getObjectBoundingBox,
  polygonAreaMm2,
  snapAngle45,
} from "@/lib/geometry/math";
import { computeWallTopology } from "@/lib/geometry/wallJoins";
import {
  getEffectiveScale,
  screenToWorld,
  zoomAroundScreenPoint,
} from "@/lib/geometry/viewport";
import {
  createLandscapePath,
  createMeasurementDimension,
  createPolylineMeasurement,
  createPlot,
  createFloorSurface,
  createRoomWithWalls,
  createStampObject,
  getOpeningStampWidth,
  getDefaultLayerIdForType,
  createStructureBox,
  createStructureTwoPoint,
  createWallFromEndpoints,
} from "@/lib/geometry/objectFactory";
import { getWallEndpoints } from "@/lib/geometry/wall";
import { LiveLengths } from "./LiveLengths";
import { attachWallDimension, draftEnd } from "@/lib/measurements/liveDimensions";
import { findReferencedMeasurementUpdates } from "@/lib/history/historyManager";
import { unitToMm } from "@/lib/measurements/units";
import { fitFloorToWalls, floorBoxPoints, resolveFloorRegionParent } from "@/lib/geometry/floorFit";
import { isSimplePolygon, pointInPolygon } from "@/lib/geometry/floorOpening";
import { insetPolygon } from "@/lib/geometry/insetPolygon";
import { validateFloorCurveLayout, worldPointToRoom } from "@/lib/geometry/floorCurve";
import { assignWallLoopFootprints, followCurvedFloorEdges, recoverCurvedRoomPerimeter } from "@/lib/geometry/roomWallLoops";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { getOpeningStyleById } from "@/lib/openings/styles";
import { closedOutlinePoints, closesLoop, plotMeasurementCorners, snapDrawingPoint } from "@/lib/snapping/outlineSnap";
import { createSlabFootprintReader, resolveStairPlacement, stairDragPose, type StairPlacementPreview } from "@/lib/floors/stairPlacement";
import { MAX_PLOT_CORNERS, usesAutomaticFloors, type ProjectFloor } from "@/types/project";
import { createExteriorObject } from "@/lib/geometry/exteriorFactory";
import { createFence } from "@/lib/fences/factory";
import { isGateStyle } from "@/lib/fences/catalog";
import { exteriorBoxPoints, isExteriorTool, terracePlacementElevation } from "@/lib/geometry/exterior";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { applyElectricalCatalogItem, getElectricalCatalogItem } from "@/lib/electrical/catalog";
import { electricalLinks, isWallElectricalTool, isSwitchableLight, snapElectricalPoint } from "@/lib/electrical/planning";
import { toggleLightLink } from "@/lib/electrical/actions";
import { resolveBoardCircuits } from "@/lib/electrical/boardCircuits";
import { createAddObjectsCommand } from "@/lib/commands/historyCommands";
import { createDrawWallsCommand } from "@/lib/commands/wallMergeCommand";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import { CompassOverlay } from "@/components/ui/CompassOverlay";
import { Grid } from "./Grid";
import { ReferenceImageLayer } from "./ReferenceImageLayer";
import { SnapGuides } from "./SnapGuides";
import { getStairOpeningsForPlan } from "@/lib/floors/stairOpenings";
import { StairOpeningsLayer } from "./StairOpeningsLayer";
import { PlanObjectNode } from "./nodes/PlanObjectNode";
import { RoomLabel } from "./nodes/AnnotationAndEnvNode";
import { CanvasScaleBar } from "./CanvasScaleBar";
import { CanvasGuidance } from "./CanvasGuidance";
import { StairPlacementNotice } from "./StairPlacementNotice";
import { SelectionLayer, type MarqueeRect } from "./SelectionLayer";
import { RoomResizeHandles } from "./RoomResizeHandles";
import {
  DrawingPreviewLayer,
  type DrawingDraftState,
} from "./DrawingPreviewLayer";
import {
  AutoLoopsFloorLayer,
  WallLoopsAndDimsLayer,
} from "./WallLoopsAndDimsLayer";

interface FloorLoopFootprint {
  id: string;
  points: Point2D[];
}

function getInheritedSlabFootprints(
  floorId: string,
  floors: ProjectFloor[],
  slabsByFloor: Map<string, Array<{ points: Point2D[]; insetMm: number }>>
): FloorLoopFootprint[] {
  const target = floors.find((floor) => floor.id === floorId);
  const sourceFloorId = target?.slabSourceFloorId;
  if (!sourceFloorId) return [];
  return (slabsByFloor.get(sourceFloorId) ?? []).map((slab, index) => {
    const inset = target.slabInsetMm > 0 ? insetPolygon(slab.points, target.slabInsetMm) : slab.points;
    return {
      id: `${sourceFloorId}:inherited:${index}`,
      points: inset.length >= 3 && inset.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
        ? inset
        : slab.points,
    };
  });
}

export function DrawingCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const objectsLayerRef = useRef<Konva.Layer | null>(null);

  const marqueeStartRef = useRef<Point2D | null>(null);
  const initialFitDoneRef = useRef(false);

  const [objectDragPreview, setObjectDragPreview] = useState<{ id: string; patches: Map<string, Partial<PlanObject>> } | null>(null);
  const [wallMergePreview, setWallMergePreview] = useState<WallObject | null>(null);
  const [draft, setDraft] = useState<DrawingDraftState | null>(null);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [curvePreview, setCurvePreview] = useState<RoomObject | WallObject | null>(null);
  const [cornerPreview, setCornerPreview] = useState<{ wallId: string; patches: Map<string, Partial<PlanObject>> } | null>(null);
  const [stairPreview, setStairPreview] = useState<StairPlacementPreview | null>(null);

  const project = useProjectStore((s) => s.project);
  const hydrated = useProjectStore((s) => s.hydrated);
  const activeTool = useEditorStore((s) => s.activeTool);
  const linkSwitchId = useEditorStore((s) => s.electricalLinkSwitchId);
  const selectedElectricalVariant = useEditorStore((s) => s.selectedElectricalVariant);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const plotPreview = useEditorStore((s) => s.plotResizePreview);
  const selectedRegion = useEditorStore((s) => s.selectedRegion);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const viewportSize = useEditorStore((s) => s.viewportSize);
  const isSpacePressed = useEditorStore((s) => s.isSpacePressed);
  const isCtrlPressed = useEditorStore((s) => s.isCtrlPressed);
  const freePlacement = useEditorStore((s) => s.freePlacement);
  const isAltPressed = useEditorStore((s) => s.isAltPressed);
  const isPanning = useEditorStore((s) => s.isPanning);
  const selectedFurnitureAssetId = useEditorStore((s) => s.selectedFurnitureAssetId);
  const stairPlacementConfig = useEditorStore((s) => s.stairPlacementConfig);

  const effectiveScale = getEffectiveScale(zoom);
  const toolDef = getToolDefinition(activeTool);
  const selectedFurnitureAsset = useMemo(
    () => getFurnitureAssetById(selectedFurnitureAssetId),
    [selectedFurnitureAssetId]
  );
  const electricalPreset = getElectricalCatalogItem(selectedElectricalVariant);
  const wallElectrical = electricalPreset ? electricalPreset.mount === "wall" : isWallElectricalTool(activeTool);
  const lightingAsset = activeTool === "furniture-asset" && selectedFurnitureAsset?.category === "lighting";
  const furniturePreview = useMemo<FurnitureObject | null>(
    () => selectedFurnitureAsset
      ? createFurnitureFromLibrary(selectedFurnitureAsset, 0, 0)
      : null,
    [selectedFurnitureAsset]
  );
  const readSlabFootprints = useMemo(
    () => createSlabFootprintReader(project.objects, project.floors, project.activeFloorId),
    [project.objects, project.floors, project.activeFloorId]
  );

  // A chain is local to one plan, floor and undo position.
  useEffect(() => {
    const unsubscribe = useProjectStore.subscribe((state, previous) => {
      if (state.project.id !== previous.project.id || state.project.activeFloorId !== previous.project.activeFloorId) {
        setDraft(null);
        setStairPreview(null);
      }
    });
    const stopHistory = useHistoryStore.subscribe((state, previous) => {
      if (state.past.length < previous.past.length ||
          (previous.future.length > 0 && state.past.at(-1) === previous.future[0])) {
        setDraft(current => current?.tool === "wall" ? null : current);
      }
    });
    return () => { unsubscribe(); stopHistory(); };
  }, []);

  // Sync Stage instance into store for PNG export
  useEffect(() => {
    useEditorStore.getState().setStageRef(stageRef.current);
    return () => useEditorStore.getState().setStageRef(null);
  }, []);

  // Intercept pan gestures before Konva can start dragging an object or a handle.
  useEffect(() => {
    const container = stageRef.current?.container();
    if (!container) return;
    let cancel: (() => void) | undefined;
    const onDown = (event: MouseEvent) => {
      const editor = useEditorStore.getState();
      if (!cancel && !startsCanvasPan(event, editor)) return;
      event.preventDefault();
      event.stopPropagation();
      if (cancel || marqueeStartRef.current) return;
      editor.setIsPanning(true);
      cancel = trackCanvasPan(event, editor.pan, editor.setPan, (rightClick) => {
        cancel = undefined;
        editor.setIsPanning(false);
        if (rightClick) {
          useEditorStore.setState({ electricalLinkSwitchId: null });
          setDraft(null);
          setStairPreview(null);
          editor.setSnapVisuals([], null, []);
        }
      });
    };
    container.addEventListener("mousedown", onDown, true);
    return () => {
      container.removeEventListener("mousedown", onDown, true);
      cancel?.();
    };
  }, []);

  // Measure container dynamically via ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        useEditorStore.getState().setViewportSize(rect.width, rect.height);
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Center/fit starter project once on initial hydration
  useEffect(() => {
    if (
      hydrated &&
      !initialFitDoneRef.current &&
      viewportSize.width > 100 &&
      viewportSize.height > 100
    ) {
      initialFitDoneRef.current = true;
      useEditorStore.getState().fitToScreen();
    }
  }, [hydrated, viewportSize.width, viewportSize.height]);

  const activeDraft = draft?.tool === activeTool ? draft : null;
  const plotCorners = useMemo(
    () => plotMeasurementCorners(activeTool, project.referenceImage),
    [activeTool, project.referenceImage]
  );
  const commitDrawnSegment = useCallback((object: PlanObject, action: "Draw" | "Add") => {
    const before = useProjectStore.getState().project.objects;
    const label = `${action} ${object.name}`;
    const command = isWallObject(object)
      ? createDrawWallsCommand([object], label)
      : createAddObjectsCommand([object], label);
    if (!command) {
      toast.info("That span is already covered by a wall.");
      return true;
    }
    useHistoryStore.getState().executeCommand(command);
    return useProjectStore.getState().project.objects !== before;
  }, []);

  const autoWallLoopFloors = usesAutomaticFloors(project.floors.find((floor) => floor.id === project.activeFloorId));
  const preciseWallEnds = !project.settings.snapEnabled || !project.settings.snapEndpoint;
  const activeMarquee = activeTool === "select" ? marquee : null;

  const layerMap = useMemo(
    () => new Map(project.layers.map((l) => [l.id, l])),
    [project.layers]
  );

  // Order objects cleanly by layer order, with rooms at bottom and selected items on top within a layer
  const visibleObjects = useMemo(() => {
    return project.objects
      .filter((obj) => {
        if ((obj.floorId ?? project.activeFloorId) !== project.activeFloorId) return false;
        if (!obj.visible) return false;
        const layer = layerMap.get(obj.layerId);
        return layer ? layer.visible : true;
      })
      .sort((a, b) => {
        const orderA = layerMap.get(a.layerId)?.order ?? 0;
        const orderB = layerMap.get(b.layerId)?.order ?? 0;
        if (a.type === "room" && b.type !== "room") return -1;
        if (b.type === "room" && a.type !== "room") return 1;
        if (orderA !== orderB) return orderA - orderB;
        return 0;
      });
  }, [project.objects, project.activeFloorId, layerMap]);

  const selectedObjects = useMemo(() => {
    const sel = new Set(selectedIds);
    return visibleObjects.filter((o) => sel.has(o.id));
  }, [visibleObjects, selectedIds]);
  const selectedPlot = selectedObjects.length === 1 && selectedObjects[0].type === "plot"
    ? selectedObjects[0] : null;

  const visibleWalls = useMemo(() => visibleObjects.filter(isWallObject), [visibleObjects]);
  const visibleRooms = useMemo(() => visibleObjects.filter(isRoomObject), [visibleObjects]);
  const activeCurvePreview = activeTool === "select" && curvePreview &&
    selectedObjects.length === 1 && selectedObjects[0].id === curvePreview.id
    ? curvePreview : null;
  const activeCornerPatches = activeTool === "select" && selectedObjects.length === 1 &&
    selectedObjects[0].id === cornerPreview?.wallId ? cornerPreview?.patches : undefined;
  const movePreviewPatches = activeTool === "select" && objectDragPreview &&
    selectedObjects.some(({ id }) => id === objectDragPreview.id) ? objectDragPreview.patches : undefined;
  const drawnObjectsById = useMemo(() => {
    const map = new Map<string, PlanObject>();
    if (activeCornerPatches || movePreviewPatches) {
      for (const obj of visibleObjects) {
        const patch = activeCornerPatches?.get(obj.id) ?? movePreviewPatches?.get(obj.id);
        if (patch) map.set(obj.id, { ...obj, ...patch } as PlanObject);
      }
    }
    if (activeCurvePreview) map.set(activeCurvePreview.id, activeCurvePreview);
    if (plotPreview?.source === selectedPlot) map.set(selectedPlot.id, plotPreview.next);
    if (map.size) {
      for (const update of findReferencedMeasurementUpdates(map, visibleObjects)) {
        const original = visibleObjects.find(obj => obj.id === update.id);
        if (original) map.set(update.id, { ...original, ...update.after } as PlanObject);
      }
    }
    return map;
  }, [activeCornerPatches, movePreviewPatches, activeCurvePreview, visibleObjects, plotPreview, selectedPlot]);
  // Keep the original arrays during unrelated drags so wall joins, room
  // footprints and dimensions stay cached for the whole gesture.
  const drawnWalls = useMemo(() => {
    if (!visibleWalls.some((wall) => drawnObjectsById.has(wall.id))) return visibleWalls;
    return visibleWalls.map((wall) => (drawnObjectsById.get(wall.id) ?? wall) as WallObject);
  }, [visibleWalls, drawnObjectsById]);
  const drawnRooms = useMemo(() => {
    if (!visibleRooms.some((room) => drawnObjectsById.has(room.id))) return visibleRooms;
    return visibleRooms.map((room) => (drawnObjectsById.get(room.id) ?? room) as RoomObject);
  }, [visibleRooms, drawnObjectsById]);

  const drawnWallsById = useMemo(() => new Map(drawnWalls.map((wall) => [wall.id, wall])), [drawnWalls]);
  const wallTopology = useMemo(() => computeWallTopology(drawnWalls), [drawnWalls]);

  const roomOutlines = useMemo(() => {
    const outlines = new Map<string, Point2D[]>();
    const assignments = assignWallLoopFootprints(drawnRooms, wallTopology.loops);
    const hasArcs = drawnWalls.some((wall) => wall.arcSagittaMm);
    for (const room of drawnRooms) {
      const footprint = assignments.get(room.id)?.points ?? (hasArcs ? recoverCurvedRoomPerimeter(room, drawnWalls) ?? followCurvedFloorEdges(room, drawnWalls) : undefined);
      if (footprint) outlines.set(room.id, footprint.map((point) => worldPointToRoom(room, point)));
    }
    return outlines;
  }, [drawnRooms, drawnWalls, wallTopology.loops]);

  const floorLoops = useMemo(() => wallTopology.loops.map(loop => ({
    id: `${project.activeFloorId}:${loop.id}`,
    points: loop.innerPolygon,
  })), [project.activeFloorId, wallTopology.loops]);

  const finishPolylineDraft = useCallback(
    (points: Point2D[], tool: DrawingDraftState["tool"], closedOnCanvas = false) => {
      const isFloor = tool === "floor-pen" || tool === "floor-box";
      const isOutline = isFloor || isExteriorTool(tool);
      if (isOutline && points.length < 3) {
        toast.error("An outline needs at least three points.");
        setDraft(null);
        useEditorStore.getState().setSnapVisuals([], null, []);
        return;
      }
      if (isOutline && polygonAreaMm2(points) < 40_000) {
        toast.error("The outline is too small. Draw at least 0.04 m².");
        setDraft(null);
        useEditorStore.getState().setSnapVisuals([], null, []);
        return;
      }
      if (isOutline && !isSimplePolygon(points)) {
        toast.error("The outline cannot cross or overlap itself.");
        setDraft(null);
        useEditorStore.getState().setSnapVisuals([], null, []);
        return;
      }
      if (isExteriorTool(tool) && points.length > 128) {
        toast.error("Use up to 128 corners for one outline.");
        return;
      }
      if (tool === "plot" && points.length < 3) {
        toast.error("Add at least three corners to lock the plot.");
        return;
      }
      if (points.length < 2) {
        setDraft(null);
        return;
      }
      let newObj: PlanObject | null = null;
      if (tool === "plot") {
        const layer = layerMap.get(getDefaultLayerIdForType("plot"));
        if (layer?.locked || layer?.visible === false) {
          toast.error("Show and unlock the Dimensions layer before adding a plot.");
          return;
        }
        newObj = createPlot(points, project.activeFloorId);
        if (!newObj) {
          toast.error("The plot needs distinct corners and sides that don’t cross. Undo a corner to adjust it.");
          return;
        }
      } else if (tool === "fence") {
        try {
          newObj = createFence(useEditorStore.getState().selectedFenceStyle, points, project.activeFloorId, closedOnCanvas);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Invalid fence path");
          return;
        }
      } else if (isExteriorTool(tool) && points.length >= 3) {
        newObj = createExteriorObject(tool.startsWith("roof") ? "roof" : "terrace", points, project.activeFloorId);
      } else if (isFloor) {
        const fitted = fitFloorToWalls(points, wallTopology.loops);
        if (!fitted || polygonAreaMm2(fitted) < 40_000) {
          toast.error("Draw at least 0.04 m² of connected floor inside the walls.");
          setDraft(null);
          useEditorStore.getState().setSnapVisuals([], null, []);
          return;
        }
        const floorCount = project.objects.filter((object) => object.type === "room" && object.manualFloor).length + 1;
        const inheritedSlabs = getInheritedSlabFootprints(project.activeFloorId, project.floors, readSlabFootprints());
        const placement = resolveFloorRegionParent(
          fitted, visibleRooms, roomOutlines,
          autoWallLoopFloors ? floorLoops : [], inheritedSlabs
        );
        if (placement.overlapsExistingSurface) {
          toast.error("Floor surfaces cannot overlap. Draw a contained polygon to create a separate finish region.");
          setDraft(null);
          useEditorStore.getState().setSnapVisuals([], null, []);
          return;
        }
        const createdFloor = createFloorSurface(fitted, project.activeFloorId, `Floor ${floorCount}`, placement.parentId);
        if (placement.parentRoom) createdFloor.elevationMm = placement.parentRoom.elevationMm;
        newObj = createdFloor;
      } else if (tool === "area-measurement" && points.length >= 3) {
        newObj = createPolylineMeasurement("area-measurement", points);
      } else if (tool === "perimeter-measurement") {
        newObj = createPolylineMeasurement("perimeter-measurement", points);
      } else if (tool === "path") {
        newObj = createLandscapePath(points);
      }
      if (newObj) {
        useHistoryStore
          .getState()
          .executeCommand(
            createAddObjectsCommand([newObj], `Add ${newObj.name}`)
          );
        useEditorStore.getState().setSelectedIds([newObj.id]);
        useEditorStore.getState().setSnapVisuals([], null, []);
        if (isExteriorTool(tool) || tool === "fence" || tool === "plot") {
          useEditorStore.setState({ ignoreNextSelectionClick: tool !== "plot" || closedOnCanvas });
          useEditorStore.getState().setActiveTool("select");
          useEditorStore.getState().setRightSidebarOpen(true);
          useEditorStore.getState().setRightInspectorTab("properties");
        }
      }
      setDraft(null);
    },
    [project.objects, project.activeFloorId, project.floors, readSlabFootprints, wallTopology.loops, visibleRooms, roomOutlines, floorLoops, autoWallLoopFloors, layerMap, setDraft]
  );

  // Keyboard listener for cancelling active draft or typing exact numeric length while drawing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && useEditorStore.getState().electricalLinkSwitchId) {
        useEditorStore.setState({ electricalLinkSwitchId: null });
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "Escape") {
        if (activeDraft && activeDraft.points.length > 0) {
          e.preventDefault();
          setDraft(null);
          useEditorStore.getState().setSnapVisuals([], null, []);
          return;
        }
      }

      if (!activeDraft || activeDraft.points.length === 0) return;

      if (e.key === "Enter") {
        e.preventDefault();
        if (toolDef.interaction === "polyline") {
          finishPolylineDraft(activeDraft.points, activeDraft.tool);
          return;
        }
        if (
          toolDef.interaction === "two-point" &&
          activeDraft.typedDimension.trim() !== "" &&
          activeDraft.currentPoint
        ) {
          const parsedVal = Number(activeDraft.typedDimension);
          if (!Number.isNaN(parsedVal) && parsedVal > 0) {
            const lengthMm = unitToMm(parsedVal, project.settings.unit);
            const start = activeDraft.points[activeDraft.points.length - 1];
            const minimum = activeDraft.tool === "line" || activeDraft.tool === "beam" ? 50 : 10;
            if (!Number.isFinite(lengthMm) || lengthMm < minimum) {
              toast.error(`Enter a length of at least ${minimum} mm.`);
              return;
            }
            const end = draftEnd(activeDraft.tool, start, activeDraft.currentPoint, lengthMm);

            let created: PlanObject | null = null;
            if (activeDraft.tool === "wall") {
              created = { ...createWallFromEndpoints(start, end, project.settings), preciseWallEnds };
            } else if (activeDraft.tool === "line" || activeDraft.tool === "beam") {
              created = createStructureTwoPoint(
                activeDraft.tool,
                start,
                end,
                project.settings
              );
            } else if (
              activeDraft.tool === "linear-dimension" ||
              activeDraft.tool === "aligned-dimension"
            ) {
              const dim = createMeasurementDimension(activeDraft.tool, start, end);
              created = preciseWallEnds ? dim : attachWallDimension(dim, visibleWalls, start, end);
            }

            if (created) {
              if (!commitDrawnSegment(created, "Draw")) return;
              if (activeDraft.tool === "wall") {
                if (closesLoop(activeDraft.points, end)) {
                  setDraft(null);
                  toast.success(autoWallLoopFloors ? "Wall loop closed · automatic floor enabled" : "Wall loop closed · use Floor Box or Floor Pen to add a floor");
                } else {
                  setDraft({
                    tool: "wall",
                    points: [...activeDraft.points, end],
                    currentPoint: end,
                    typedDimension: "",
                  });
                }
              } else {
                setDraft(null);
              }
            }
          }
        }
        return;
      }

      if (toolDef.interaction === "two-point") {
        if (/^[0-9.]$/.test(e.key)) {
          e.preventDefault();
          setDraft((prev) =>
            prev && prev.tool === activeTool
              ? {
                  ...prev,
                  typedDimension: prev.typedDimension + e.key,
                }
              : prev
          );
        } else if (e.key === "Backspace" && activeDraft.typedDimension.length > 0) {
          e.preventDefault();
          setDraft((prev) =>
            prev && prev.tool === activeTool
              ? {
                  ...prev,
                  typedDimension: prev.typedDimension.slice(0, -1),
                }
              : prev
          );
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeDraft,
    activeTool,
    autoWallLoopFloors,
    commitDrawnSegment,
    finishPolylineDraft,
    preciseWallEnds,
    visibleWalls,
    project.settings,
    setDraft,
    toolDef.interaction,
  ]);

  const stairOpenings = useMemo(() => getStairOpeningsForPlan(
    project.objects,
    project.floors,
    project.activeFloorId
  ).filter((opening) => {
    const stair = project.objects.find((object) => object.id === opening.linkedStaircaseId);
    return layerMap.get(opening.layerId)?.visible !== false &&
      (!stair || layerMap.get(stair.layerId)?.visible !== false);
  }), [project.objects, project.floors, project.activeFloorId, layerMap]);

  // Selection changes drawing order without rebuilding wall topology.
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const linking = activeTool === "select" && !!linkSwitchId && selectedSet.has(linkSwitchId) &&
    visibleObjects.some((object) => object.id === linkSwitchId && object.type === "switch" &&
      !object.locked && !layerMap.get(object.layerId)?.locked);
  const { links, controllerByLight } = useMemo(() => electricalLinks(project.objects, project.activeFloorId),
    [project.objects, project.activeFloorId]);
  const boardLinks = useMemo(() => [...resolveBoardCircuits(project.objects, project.activeFloorId).values()],
    [project.objects, project.activeFloorId]);
  const visibleIds = useMemo(() => new Set(visibleObjects.map(({ id }) => id)), [visibleObjects]);
  const linkCandidates = linking ? visibleObjects.filter((object) =>
    isSwitchableLight(object) && (!controllerByLight.has(object.id) || controllerByLight.get(object.id) === linkSwitchId)
  ) : [];
  const visibleCircuits = useMemo(() => boardLinks.filter(({ board, point }) =>
    selectedSet.has(board.id) && visibleIds.has(board.id) && visibleIds.has(point.id)
  ), [boardLinks, selectedSet, visibleIds]);
  const visibleLinks = useMemo(() => links.filter(({ control, light }) =>
    (selectedSet.has(control.id) || selectedSet.has(light.id)) && visibleIds.has(control.id) && visibleIds.has(light.id)
  ), [links, selectedSet, visibleIds]);
  const hasAnnotations = linking || visibleCircuits.length > 0 || visibleLinks.length > 0 || stairOpenings.length > 0 ||
    project.settings.showWallDimensions || project.settings.showRoomNames || project.settings.showRoomAreas;
  const orderedObjects = useMemo(() => [...visibleObjects].sort((a, b) => {
    if (a.type === "room" || b.type === "room") return 0;
    const order = (layerMap.get(a.layerId)?.order ?? 0) - (layerMap.get(b.layerId)?.order ?? 0);
    return order || Number(selectedSet.has(a.id)) - Number(selectedSet.has(b.id));
  }), [visibleObjects, selectedSet, layerMap]);

  // Show the closest lower floor as a drafting reference while working upstairs.
  const referenceFloor = useMemo(() => {
    const activeFloor = project.floors.find((floor) => floor.id === project.activeFloorId);
    if (!activeFloor) return null;
    return project.floors
      .filter((floor) => floor.elevationMm < activeFloor.elevationMm)
      .sort((a, b) => b.elevationMm - a.elevationMm)[0] ?? null;
  }, [project.floors, project.activeFloorId]);

  const referenceObjects = useMemo(() => {
    if (!referenceFloor) return [];
    return project.objects.filter((obj) => {
      if (!isWallObject(obj) && !isOpeningObject(obj) && obj.type !== "column" && obj.type !== "stairs") return false;
      if ((obj.floorId ?? project.activeFloorId) !== referenceFloor.id || !obj.visible) return false;
      const layer = layerMap.get(obj.layerId);
      return layer ? layer.visible : true;
    });
  }, [project.objects, project.activeFloorId, referenceFloor, layerMap]);

  const referenceWallTopology = useMemo(
    () => computeWallTopology(referenceObjects.filter(isWallObject)),
    [referenceObjects]
  );

  const validateFloorCurve = (before: RoomObject, after: RoomObject): string | null => {
    const floorId = before.floorId ?? project.activeFloorId;
    const surfaces = project.objects.filter((object): object is RoomObject =>
      isRoomObject(object) && object.floorSurfaceEnabled === true &&
      (object.floorId ?? project.activeFloorId) === floorId &&
      Math.abs(object.elevationMm - before.elevationMm) <= 1
    );
    return validateFloorCurveLayout(before, after, surfaces, [
      ...floorLoops,
      ...getInheritedSlabFootprints(floorId, project.floors, readSlabFootprints()),
    ]);
  };

  const singleSelection = selectedObjects.length === 1 ? selectedObjects[0] : null;
  const curveHint = singleSelection && !singleSelection.locked && !layerMap.get(singleSelection.layerId)?.locked
    ? singleSelection.type === "wall"
      ? project.objects.some((object) => isOpeningObject(object) && object.hostWallId === singleSelection.id)
        ? "Walls with doors or windows can’t be curved yet"
        : "Drag the center diamond to curve the wall"
      : singleSelection.type === "room" && singleSelection.manualFloor
        ? "Drag an edge diamond to curve the floor finish"
        : undefined
    : undefined;

  const resolveStairPreview = useCallback((point: Point2D, config: typeof stairPlacementConfig) =>
    resolveStairPlacement(
      point,
      freePlacement ? { ...config, wallAlignmentAuto: false, manualPositionOverride: true } : config,
      project.objects.filter(isWallObject),
      project.objects,
      project.floors,
      project.activeFloorId,
      readSlabFootprints()
    ), [freePlacement, project.objects, project.floors, project.activeFloorId, readSlabFootprints]);

  const getPointerWorld = () => {
    const pointer = stageRef.current?.getPointerPosition();
    return pointer ? screenToWorld(pointer, pan, zoom) : null;
  };

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage || objectDragPreview || isPanning) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    if (e.evt.altKey) return;
    const step = 1.12;
    const factor = e.evt.deltaY < 0 ? step : 1 / step;
    const next = zoomAroundScreenPoint(pan, zoom, zoom * factor, pointer);
    useEditorStore.getState().setZoomAndPan(next.zoom, next.pan);
  };

  const drawingTarget = (rawPoint: Point2D, shiftKey: boolean, openingWidthMm?: number) => {
    const snap = activeTool === "furniture-asset" || (freePlacement && activeTool === "stairs")
      ? null
      : snapDrawingPoint(activeTool, {
          rawPoint,
          objects: visibleObjects,
          settings: project.settings,
          effectiveScale,
          preferWallHosting: openingWidthMm !== undefined,
          openingWidthMm,
          extraPoints: activeDraft?.points ?? [],
          plotCorners,
        });

    const wallPoint = project.settings.snapEnabled && project.settings.snapWall && !freePlacement && wallElectrical
      ? snapElectricalPoint(rawPoint, visibleWalls, effectiveScale)
      : null;
    let targetPt = wallPoint ?? snap?.point ?? rawPoint;
    if (
      shiftKey &&
      !snap?.endpointHighlight &&
      activeDraft &&
      activeDraft.points.length > 0 &&
      toolDef.interaction === "two-point"
    ) {
      targetPt = snapAngle45(activeDraft.points[activeDraft.points.length - 1], targetPt);
    }

    return { targetPt, snap, wallPoint };
  };

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (e.evt.button !== 0) return;
    const rawWorld = getPointerWorld();
    if (!rawWorld) return;
    if (linking) {
      let target: Konva.Node | null = e.target;
      while (target && !target.hasName("plan-object")) target = target.getParent();
      if (target && linkCandidates.some((object) => object.id === target?.id())) {
        toggleLightLink(linkSwitchId, target.id());
      }
      return;
    }
    if ((toolDef.category === "electrical" || lightingAsset) && (layerMap.get("electrical")?.locked || layerMap.get("electrical")?.visible === false)) {
      toast.error("Show and unlock the Electrical layer before placing points.");
      return;
    }

    // Select tool on empty stage starts marquee selection
    if (activeTool === "select") {
      if (e.target === e.target.getStage()) {
        if (!e.evt.shiftKey) {
          useEditorStore.getState().clearSelection();
        }
        marqueeStartRef.current = rawWorld;
        setMarquee({
          x: rawWorld.x,
          y: rawWorld.y,
          width: 0,
          height: 0,
        });
      }
      return;
    }

    // Preview and stamping use the same selected style and true width.
    const { selectedDoorStyleId, selectedWindowStyleId } = useEditorStore.getState();
    const openingStyle = getOpeningStyleById(activeTool === "door" ? selectedDoorStyleId
      : activeTool === "window" ? selectedWindowStyleId : undefined);
    const openingWidthMm = getOpeningStampWidth(activeTool, openingStyle);

    const { targetPt, snap, wallPoint } = drawingTarget(rawWorld, e.evt.shiftKey, openingWidthMm);

    // Stamp placement (single click)
    if (toolDef.interaction === "stamp") {
      let newObj: PlanObject | null = null;
      if (activeTool === "furniture-asset") {
        const selectedAsset = getFurnitureAssetById(
          useEditorStore.getState().selectedFurnitureAssetId
        );
        if (!selectedAsset) {
          toast.error("Choose a furniture model from the library first.");
          return;
        }
        newObj = createFurnitureFromLibrary(selectedAsset, targetPt.x, targetPt.y);
      } else {
        if (snap?.openingTooWide) {
          toast.error("This opening is wider than the wall. Choose a smaller style or a longer wall.");
          return;
        }
        newObj = createStampObject(
          activeTool,
          targetPt,
          project.settings,
          snap?.hostWall
            ? {
                wallId: snap.hostWall.wall.id,
                offsetFromWallCenter: snap.hostWall.offsetFromWallCenter,
                rotation: snap.hostWall.rotation,
                depth: snap.hostWall.depth,
              }
            : undefined,
          openingStyle
        );
      }
      if (newObj) {
        if (isOpeningObject(newObj)) {
          const editor = useEditorStore.getState();
          if (newObj.type === "door") newObj.doorSwing = editor.openingPlacementSwing;
          else if (!newObj.hostWallId) newObj.rotation = editor.openingPlacementRotationOffset;
        }
        if (wallPoint) newObj.rotation = wallPoint.rotation;
        const floor = project.floors.find((entry) => entry.id === project.activeFloorId);
        let ceilingMm = floor?.defaultCeilingHeightMm ?? project.settings.defaultWallHeightMm;
        const ceilingMounted = (isElectricalObject(newObj) && (electricalPreset ?? getElectricalCatalogItem(newObj.variant))?.mount === "ceiling")
          || (lightingAsset && isFurnitureObject(newObj) && newObj.subcategory === "tube-light");
        if (floor && ceilingMounted && project.floors.some((entry) => entry.parentFloorId === floor.id)) {
          const placements = deriveSceneModel({ ...project, visibleFloorIds: [floor.id] });
          const overhead = placements.ceilingSurfaces.filter((surface) => {
            const inset = surface.insetMm ? insetPolygon(surface.footprint, surface.insetMm) : surface.footprint;
            return pointInPolygon(targetPt, inset.length >= 3 ? inset : surface.footprint)
              && !surface.holes.some((hole) => pointInPolygon(targetPt, hole));
          });
          if (overhead.length) ceilingMm = Math.min(...overhead.map((entry) => entry.undersideMm)) - floor.elevationMm;
        }
        if (isElectricalObject(newObj)) {
          newObj = applyElectricalCatalogItem(newObj, selectedElectricalVariant, ceilingMm);
        }
        if (isFurnitureObject(newObj) && lightingAsset && newObj.subcategory === "tube-light") {
          newObj.elevationMm = Math.max(0, ceilingMm - newObj.height);
        }
        if (!freePlacement && !lightingAsset && (isFurnitureObject(newObj) || isLandscapeObject(newObj))) {
          const surface = terracePlacementElevation(targetPt, visibleObjects);
          if (surface !== undefined) newObj.elevationMm += surface;
        }
        useHistoryStore
          .getState()
          .executeCommand(
            createAddObjectsCommand([newObj], `Add ${newObj.name}`)
          );
        useEditorStore.getState().setSelectedIds([newObj.id]);
      }
      return;
    }

    // Two-point tools (Wall, Line, Beam, Linear/Aligned Dimensions)
    if (toolDef.interaction === "two-point") {
      if (!activeDraft || activeDraft.points.length === 0) {
        setDraft({
          tool: activeTool,
          points: [targetPt],
          currentPoint: targetPt,
          typedDimension: "",
        });
      } else {
        const start = activeDraft.points[activeDraft.points.length - 1];
        if (Math.hypot(targetPt.x - start.x, targetPt.y - start.y) < 15) {
          return;
        }
        if ((activeTool === "line" || activeTool === "beam") && distanceBetween(start, targetPt) < 50) {
          toast.error("Lines and beams must be at least 50 mm long.");
          return;
        }
        let created: PlanObject | null = null;
        if (activeTool === "wall") {
          created = { ...createWallFromEndpoints(start, targetPt, project.settings), preciseWallEnds };
        } else if (activeTool === "line" || activeTool === "beam") {
          created = createStructureTwoPoint(
            activeTool,
            start,
            targetPt,
            project.settings
          );
        } else if (
          activeTool === "linear-dimension" ||
          activeTool === "aligned-dimension"
        ) {
          const dim = createMeasurementDimension(activeTool, start, targetPt);
          created = preciseWallEnds ? dim : attachWallDimension(dim, visibleWalls, start, targetPt);
        }

        if (created) {
          if (!commitDrawnSegment(created, "Add")) return;
          if (activeTool === "wall") {
            if (closesLoop(activeDraft.points, targetPt)) {
              setDraft(null);
              toast.success(autoWallLoopFloors ? "Wall loop closed · automatic floor enabled" : "Wall loop closed · use Floor Box or Floor Pen to add a floor");
            } else {
              // Continue chaining walls smoothly from previous endpoint
              setDraft({
                tool: "wall",
                points: [...activeDraft.points, targetPt],
                currentPoint: targetPt,
                typedDimension: "",
              });
            }
          } else {
            useEditorStore.getState().setSelectedIds([created.id]);
            setDraft(null);
          }
        }
      }
      return;
    }

    // Configured stairs use their exact footprint and place with one click.
    if (activeTool === "stairs" && stairPlacementConfig.configuredPlacement) {
      const placement = resolveStairPreview(targetPt, stairPlacementConfig);
      if (!placement.valid && !freePlacement) {
        toast.error(placement.warnings[0] ?? "Move the stair inside the connected floor slab.");
        setStairPreview(placement);
        return;
      }
      if (!placement.valid || placement.warnings.length) {
        toast.warning(placement.warnings[0] ?? "Stair placed without a matching slab.");
      }
      const halfWidth = stairPlacementConfig.widthMm / 2;
      const halfDepth = stairPlacementConfig.depthMm / 2;
      const corners = [
        { x: placement.x - halfWidth, y: placement.y - halfDepth },
        { x: placement.x + halfWidth, y: placement.y + halfDepth },
      ] as const;
      const sourceFloor = project.floors.find((floor) => floor.id === stairPlacementConfig.fromFloorId) ??
        project.floors.find((floor) => floor.id === project.activeFloorId) ?? project.floors[0];
      const targetFloor = project.floors.find((floor) => floor.id === stairPlacementConfig.toFloorId);
      const riseMm = targetFloor && sourceFloor
        ? Math.abs(targetFloor.elevationMm - sourceFloor.elevationMm)
        : sourceFloor?.floorToFloorHeightMm ?? 2700;
      const created = createStructureBox("stairs", corners[0], corners[1], stairPlacementConfig);
      created.x = placement.x;
      created.y = placement.y;
      created.rotation = placement.rotation;
      created.wallAlignmentWallId = placement.wallSnap?.wallId;
      created.wallAlignmentWallName = placement.wallSnap?.wallName;
      created.wallAlignmentSide = placement.wallSnap?.side;
      if (sourceFloor) {
        created.floorId = targetFloor && targetFloor.elevationMm < sourceFloor.elevationMm
          ? targetFloor.id
          : sourceFloor.id;
        created.elevationMm = 0;
        created.height = Math.max(1, riseMm);
        created.stairDirection = targetFloor && targetFloor.elevationMm < sourceFloor.elevationMm ? "down" : "up";
      }
      useHistoryStore.getState().executeCommand(createAddObjectsCommand([created], `Add ${created.name}`));
      useEditorStore.getState().setSelectedIds([created.id]);
      setStairPreview(null);
      return;
    }

    // Box tools (Room, Floor, Rectangle, Stairs)
    if (toolDef.interaction === "box") {
      if (!activeDraft || activeDraft.points.length === 0) {
        setDraft({
          tool: activeTool,
          points: [targetPt],
          currentPoint: targetPt,
          typedDimension: "",
        });
      } else {
        const start = activeDraft.points[0];
        const minBoxSpanMm = activeTool === "floor-box" || activeTool === "stairs" || isExteriorTool(activeTool) ? 200 : activeTool === "room" ? 300 : 60;
        if (
          Math.abs(targetPt.x - start.x) < minBoxSpanMm ||
          Math.abs(targetPt.y - start.y) < minBoxSpanMm
        ) {
          return;
        }
        if (isExteriorTool(activeTool)) {
          const created = createExteriorObject(activeTool.startsWith("roof") ? "roof" : "terrace", exteriorBoxPoints(start, targetPt), project.activeFloorId);
          useHistoryStore.getState().executeCommand(createAddObjectsCommand([created], `Draw ${created.name}`));
          const editor = useEditorStore.getState();
          editor.setActiveTool("select");
          useEditorStore.setState({ ignoreNextSelectionClick: true });
          editor.setSelectedIds([created.id]);
          editor.setRightSidebarOpen(true);
          editor.setRightInspectorTab("properties");
        } else if (activeTool === "floor-box") {
          finishPolylineDraft(floorBoxPoints(start, targetPt), activeTool);
          return;
        } else if (activeTool === "room") {
          const roomCount =
            project.objects.filter((o) => o.type === "room").length + 1;
          const created = createRoomWithWalls(
            start,
            targetPt,
            project.settings,
            `Room ${roomCount}`
          );
          const command = createDrawWallsCommand(created, `Create Room ${roomCount}`);
          if (!command) return;
          useHistoryStore.getState().executeCommand(command);
          if (!useProjectStore.getState().project.objects.some(({ id }) => id === created[0].id)) return;
          useEditorStore.getState().setSelectedIds([created[0].id]);
        } else if (activeTool === "rectangle" || activeTool === "stairs") {
          const activeFloor = project.floors.find((floor) => floor.id === project.activeFloorId) ?? project.floors[0];
          const configuredFromMatchesActive = stairPlacementConfig.fromFloorId === project.activeFloorId;
          const nextFloor = project.floors.filter((floor) => floor.elevationMm > (activeFloor?.elevationMm ?? 0))
            .sort((a, b) => a.elevationMm - b.elevationMm)[0];
          const stairConfig = activeTool === "stairs"
            ? {
                ...stairPlacementConfig,
                fromFloorId: activeFloor?.id ?? project.activeFloorId,
                toFloorId: configuredFromMatchesActive && stairPlacementConfig.toFloorId
                  ? stairPlacementConfig.toFloorId
                  : nextFloor?.id ?? "",
              }
            : undefined;
          const created = createStructureBox(
            activeTool,
            start,
            targetPt,
            stairConfig
          );
          if (activeTool === "stairs") {
            const sourceFloor = activeFloor;
            const targetFloor = project.floors.find((floor) => floor.id === stairConfig?.toFloorId);
            const resolvedConfig = {
              ...stairConfig!,
              ...stairDragPose(start, targetPt),
            };
            created.width = resolvedConfig.widthMm;
            created.depth = resolvedConfig.depthMm;
            const placement = resolveStairPreview({ x: created.x, y: created.y }, resolvedConfig);
            if (!placement.valid && !freePlacement) {
              toast.error(placement.warnings[0] ?? "Move the stair inside the connected floor slab.");
              setStairPreview(placement);
              return;
            }
            if (!placement.valid || placement.warnings.length) {
              toast.warning(placement.warnings[0] ?? "Stair placed without a matching slab.");
            }
            created.x = placement.x;
            created.y = placement.y;
            created.rotation = placement.rotation;
            created.wallAlignmentWallId = placement.wallSnap?.wallId;
            created.wallAlignmentWallName = placement.wallSnap?.wallName;
            created.wallAlignmentSide = placement.wallSnap?.side;
            const riseMm = targetFloor && sourceFloor
              ? Math.abs(targetFloor.elevationMm - sourceFloor.elevationMm)
              : sourceFloor?.floorToFloorHeightMm ?? created.height;
            created.floorId = targetFloor && sourceFloor && targetFloor.elevationMm < sourceFloor.elevationMm
              ? targetFloor.id
              : sourceFloor?.id;
            created.height = Math.max(1, riseMm);
            created.stairDirection = targetFloor && sourceFloor && targetFloor.elevationMm < sourceFloor.elevationMm ? "down" : "up";
          }
          useHistoryStore
            .getState()
            .executeCommand(
              createAddObjectsCommand([created], `Add ${created.name}`)
            );
          useEditorStore.getState().setSelectedIds([created.id]);
        }
        setDraft(null);
      }
      return;
    }

    // Polyline tools (Area, Perimeter, Path)
    if (toolDef.interaction === "polyline") {
      if (activeTool === "fence" && activeDraft) {
        const style = useEditorStore.getState().selectedFenceStyle;
        if (isGateStyle(style) && activeDraft.points.length === 1) {
          finishPolylineDraft([...activeDraft.points, targetPt], activeTool);
          return;
        }
      }
      if (activeDraft && closesLoop(activeDraft.points, targetPt)) {
        finishPolylineDraft(closedOutlinePoints(activeTool, activeDraft.points), activeTool, true);
        return;
      }
      if (activeTool === "plot" && activeDraft && activeDraft.points.length >= MAX_PLOT_CORNERS) {
        toast.error(`A plot can have up to ${MAX_PLOT_CORNERS} corners. Close the outline or undo a corner.`);
        return;
      }
      setDraft((prev) => {
        const pts =
          prev && prev.tool === activeTool
            ? [...prev.points, targetPt]
            : [targetPt];
        return {
          tool: activeTool,
          points: pts,
          currentPoint: targetPt,
          typedDimension: "",
        };
      });
    }
  };

  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const rawWorld = getPointerWorld();
    if (!rawWorld) return;
    useEditorStore.getState().setCursorWorldMm(rawWorld);

    // Handle marquee selection box
    if (marqueeStartRef.current) {
      const s = marqueeStartRef.current;
      const cur = rawWorld;
      setMarquee({
        x: Math.min(s.x, cur.x),
        y: Math.min(s.y, cur.y),
        width: Math.abs(cur.x - s.x),
        height: Math.abs(cur.y - s.y),
      });
      return;
    }

    // Update drawing tool hover/preview
    if (activeTool !== "select" && activeTool !== "pan") {
      const { selectedDoorStyleId, selectedWindowStyleId } = useEditorStore.getState();
      const openingStyle = getOpeningStyleById(activeTool === "door" ? selectedDoorStyleId
        : activeTool === "window" ? selectedWindowStyleId : undefined);
      const openingWidthMm = getOpeningStampWidth(activeTool, openingStyle);

      const { targetPt, snap } = drawingTarget(rawWorld, e.evt.shiftKey, openingWidthMm);

      useEditorStore
        .getState()
        .setSnapVisuals(snap?.guides ?? [], snap?.endpointHighlight ?? null, snap?.kinds ?? []);

      if (activeTool === "stairs") {
        let previewConfig: typeof stairPlacementConfig | null = null;
        let previewPoint = targetPt;
        if (stairPlacementConfig.configuredPlacement) {
          previewConfig = stairPlacementConfig;
        } else if (activeDraft?.points.length) {
          const start = activeDraft.points[0];
          const widthMm = Math.abs(targetPt.x - start.x);
          const depthMm = Math.abs(targetPt.y - start.y);
          if (widthMm >= 200 && depthMm >= 200) {
            const sourceFloor = project.floors.find((floor) => floor.id === project.activeFloorId) ?? project.floors[0];
            const nextFloor = project.floors.filter((floor) => floor.elevationMm > (sourceFloor?.elevationMm ?? 0))
              .sort((a, b) => a.elevationMm - b.elevationMm)[0];
            previewConfig = {
              ...stairPlacementConfig,
              ...stairDragPose(start, targetPt),
              fromFloorId: sourceFloor?.id ?? project.activeFloorId,
              toFloorId: stairPlacementConfig.fromFloorId === project.activeFloorId && stairPlacementConfig.toFloorId
                ? stairPlacementConfig.toFloorId
                : nextFloor?.id ?? "",
            };
            previewPoint = { x: (start.x + targetPt.x) / 2, y: (start.y + targetPt.y) / 2 };
          }
        }
        setStairPreview(previewConfig ? resolveStairPreview(previewPoint, previewConfig) : null);
      } else {
        setStairPreview(null);
      }

      setDraft((prev) => ({
        tool: activeTool,
        points: prev?.tool === activeTool ? prev.points : [],
        currentPoint: targetPt,
        openingWidthMm,
        hostPreview: snap?.hostWall
          ? {
              x: snap.point.x,
              y: snap.point.y,
              rotation: snap.hostWall.rotation,
              depth: snap.hostWall.depth,
            }
          : null,
        typedDimension: prev?.tool === activeTool ? prev.typedDimension : "",
      }));
    }
  };

  const handleMouseUp = (event: Konva.KonvaEventObject<MouseEvent>) => {
    if (event.evt.button !== 0) return;
    if (marqueeStartRef.current && marquee) {
      const start = marqueeStartRef.current;
      marqueeStartRef.current = null;
      if (Math.max(marquee.width, marquee.height) * effectiveScale > 3) {
        const mMinX = marquee.x;
        const mMaxX = marquee.x + marquee.width;
        const mMinY = marquee.y;
        const mMaxY = marquee.y + marquee.height;
        const hits = visibleObjects
          .filter((obj) => {
            if (obj.locked || layerMap.get(obj.layerId)?.locked) return false;
            const box = getObjectBoundingBox(obj);
            return (
              box.maxX >= mMinX &&
              box.minX <= mMaxX &&
              box.maxY >= mMinY &&
              box.minY <= mMaxY
            );
          })
          .map((o) => o.id);
        useEditorStore.getState().setSelectedIds(hits);
      } else if (!event.evt.shiftKey) {
        const loop = wallTopology.loops.filter(l => pointInPolygon(start, l.innerPolygon))
          .sort((a, b) => a.areaMm2 - b.areaMm2)[0];
        if (loop) useEditorStore.getState().selectRegion({ kind: "enclosure", loopId: loop.id });
      }
      setMarquee(null);
    }
  };

  const handleDoubleClick = () => {
    if (!activeDraft) return;
    if (toolDef.interaction === "polyline") {
      const lastPoint = activeDraft.points[activeDraft.points.length - 1];
      const previousPoint = activeDraft.points[activeDraft.points.length - 2];
      const repeatedLastClick = Boolean(lastPoint && previousPoint && distanceBetween(lastPoint, previousPoint) <= 6 / effectiveScale);
      // Konva emits dblclick for fast clicks on the same stage, even at distant corners.
      if (!repeatedLastClick) return;
      const deduped = repeatedLastClick
        ? activeDraft.points.slice(0, -1)
        : activeDraft.points;
      finishPolylineDraft(deduped, activeDraft.tool);
    } else if (activeDraft.tool === "wall") {
      setDraft(null);
    }
  };

  const tempPanActive = isSpacePressed || isCtrlPressed;
  const canSelectAndDrag = activeTool === "select" && !linking && !tempPanActive;
  const roomTarget = singleSelection?.type === "room" && !singleSelection.manualFloor &&
    !singleSelection.locked && !layerMap.get(singleSelection.layerId)?.locked
    ? { roomId: singleSelection.id }
    : selectedRegion?.kind === "enclosure" ? { loopId: selectedRegion.loopId } : null;
  const objectsLayer = useMemo(() => {
    const scale = getEffectiveScale(zoom);
    return <Layer ref={objectsLayerRef}>
      {orderedObjects.map((obj) => {
        const drawn = drawnObjectsById.get(obj.id) ?? obj;
        return <PlanObjectNode
          key={obj.id}
          obj={drawn}
          openingHostWall={isOpeningObject(drawn) && drawn.hostWallId ? drawnWallsById.get(drawn.hostWallId) : undefined}
          roomOutline={roomOutlines.get(obj.id)}
          onObjectDragPreview={setObjectDragPreview}
          onWallMergePreview={setWallMergePreview}
          scale={scale}
          settings={project.settings}
          isSelected={selectedSet.has(obj.id)}
          isLayerLocked={Boolean(layerMap.get(obj.layerId)?.locked)}
          canSelectAndDrag={canSelectAndDrag}
          wallRenderGeometry={
            isWallObject(obj)
              ? wallTopology.renderByWallId.get(obj.id)
              : undefined
          }
        />
      })}
    </Layer>;
  }, [orderedObjects, drawnObjectsById, drawnWallsById, roomOutlines, zoom,
    project.settings, selectedSet, layerMap, canSelectAndDrag, wallTopology.renderByWallId]);

  const mergePreviewEnds = isAltPressed && wallMergePreview ? getWallEndpoints(wallMergePreview) : null;
  const cursorClass = isPanning
    ? "cursor-grabbing"
    : tempPanActive || activeTool === "pan"
    ? "cursor-grab"
    : activeTool === "select"
    ? "cursor-default"
    : "cursor-crosshair";

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden select-none ${cursorClass}`}
      style={{ backgroundColor: project.settings.canvasBackground }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Stage
        ref={stageRef}
        width={viewportSize.width}
        height={viewportSize.height}
        x={pan.x}
        y={pan.y}
        scaleX={effectiveScale}
        scaleY={effectiveScale}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDblClick={handleDoubleClick}
        onClick={() => { if (useEditorStore.getState().ignoreNextSelectionClick) useEditorStore.setState({ ignoreNextSelectionClick: false }); }}
        onMouseLeave={() => {
          useEditorStore.getState().setCursorWorldMm(null);
          useEditorStore.getState().setSnapVisuals([], null, []);
          setStairPreview(null);
        }}
      >
        {/* Share canvases across related overlays, keeping pointer updates off the object layer. */}
        <Layer>
          <Grid
            visible={project.settings.showGrid}
            gridSizeMm={project.settings.gridSizeMm}
            zoom={zoom}
            pan={pan}
            viewportWidth={viewportSize.width}
            viewportHeight={viewportSize.height}
          />

          <ReferenceImageLayer image={project.referenceImage} canMove={canSelectAndDrag && !isPanning} />
          <Group listening={false}>
            <AutoLoopsFloorLayer
              loops={autoWallLoopFloors ? wallTopology.loops : []}
              rooms={visibleRooms}
              roomsLayerVisible={layerMap.get("room-labels")?.visible ?? true}
            />

            {referenceFloor && referenceObjects.length > 0 && (
                <Group opacity={0.16}>
                  {referenceObjects.map((obj) => (
                    <PlanObjectNode
                      key={`reference-${obj.id}`}
                      obj={obj}
                      scale={effectiveScale}
                      settings={project.settings}
                      isSelected={false}
                      isLayerLocked
                      canSelectAndDrag={false}
                      wallRenderGeometry={
                        isWallObject(obj)
                          ? referenceWallTopology.renderByWallId.get(obj.id)
                          : undefined
                      }
                    />
                  ))}
                </Group>
            )}
          </Group>
        </Layer>

        {objectsLayer}

        {hasAnnotations && (
          <Layer listening={false}>
            {visibleCircuits.map(({ board, point }) => {
              const start = drawnObjectsById.get(board.id) ?? board;
              const end = drawnObjectsById.get(point.id) ?? point;
              return <Line key={`circuit-${point.id}`} points={[start.x, start.y, end.x, end.y]}
                stroke="#7c3aed" lineCap="round" strokeWidth={2 / effectiveScale}
                dash={[1 / effectiveScale, 5 / effectiveScale]} />;
            })}
            {visibleLinks.map(({ control, light }) => (
              <Line key={light.id} points={[control.x, control.y, light.x, light.y]}
                stroke={selectedSet.has(control.id) ? "#2563eb" : "#6366a8"}
                opacity={selectedSet.has(control.id) ? 0.9 : 0.55}
                strokeWidth={1.5 / effectiveScale} dash={[6 / effectiveScale, 4 / effectiveScale]} />
            ))}
            {linking && linkCandidates.map((light) => (
              <Circle key={light.id} x={light.x} y={light.y} radius={13 / effectiveScale}
                stroke="#2563eb" strokeWidth={1.5 / effectiveScale} />
            ))}
            <WallLoopsAndDimsLayer
              walls={drawnWalls}
              rooms={drawnRooms}
              wallRenderMap={wallTopology.renderByWallId}
              loops={wallTopology.loops}
              selectedIds={selectedIds}
              settings={project.settings}
              scale={effectiveScale}
              roomsLayerVisible={layerMap.get("room-labels")?.visible ?? true}
              dimensionsLayerVisible={layerMap.get("dimensions")?.visible ?? true}
            />

            {(project.settings.showRoomNames || project.settings.showRoomAreas) && (
              drawnRooms.map((room) => (
                  <RoomLabel unit={project.settings.unit} key={room.id} obj={roomOutlines.has(room.id) ? { ...room, polygonPoints: roomOutlines.get(room.id) } : room} scale={effectiveScale} isSelected={selectedSet.has(room.id)}
                    showName={project.settings.showRoomNames === true} showAreaLabel={project.settings.showRoomAreas === true} />
              ))
            )}

            <StairOpeningsLayer openings={stairOpenings} scale={effectiveScale} />
          </Layer>
        )}

        <Layer>
          <Group listening={false}>
            <SnapGuides plotCorners={plotCorners} />

            {mergePreviewEnds && wallMergePreview && (
              <>
                <Line points={[mergePreviewEnds.start.x, mergePreviewEnds.start.y, mergePreviewEnds.end.x, mergePreviewEnds.end.y]}
                  stroke="#10B981" opacity={0.55} strokeWidth={wallMergePreview.depth} />
                <Line points={[mergePreviewEnds.start.x, mergePreviewEnds.start.y, mergePreviewEnds.end.x, mergePreviewEnds.end.y]}
                  stroke="#047857" strokeWidth={2 / effectiveScale} dash={[6 / effectiveScale, 4 / effectiveScale]} />
              </>
            )}
            <DrawingPreviewLayer
              floorBoundaries={wallTopology.loops}
              draft={activeDraft}
              zoom={zoom}
              settings={project.settings}
              furniturePreview={furniturePreview}
              stairPreview={stairPreview}
            />
          </Group>
          <SelectionLayer
            objectsLayerRef={objectsLayerRef}
            selectedObjects={selectedObjects}
            allObjects={visibleObjects}
            settings={project.settings}
            zoom={zoom}
            isSelectTool={
              activeTool === "select" && !tempPanActive && !movePreviewPatches
            }
            marquee={activeMarquee}
            previewCurve={setCurvePreview}
            previewWallCorner={setCornerPreview}
            displayedWall={drawnWalls.find((wall) => wall.id === singleSelection?.id)}
            validateFloorCurve={validateFloorCurve}
          />
          {canSelectAndDrag && roomTarget && !movePreviewPatches && (
            <RoomResizeHandles target={roomTarget} scale={effectiveScale} />
          )}
        </Layer>
      </Stage>
      {(activeTool === "wall" || (activeTool === "select" && !linking &&
        (selectedObjects.some(isWallObject) || (project.settings.showWallDimensions && !selectedRegion)))) &&
        <LiveLengths project={project} preview={drawnObjectsById} selected={selectedSet} draft={activeDraft} />}

      {linking && <div role="status" className="absolute left-1/2 top-3 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-3 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-blue-950 shadow-sm">
        <span>Click a highlighted light to link or unlink it.</span>
        <button type="button" className="font-semibold underline" onClick={() => useEditorStore.setState({ electricalLinkSwitchId: null })}>Done</button>
      </div>}
      {selectedRegion?.kind === "reference" && project.referenceImage?.visible && (
        <button type="button" className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-700 shadow-sm hover:bg-red-50"
          onClick={actionDeleteReferenceImage} title="Delete or Backspace">
          <Trash2 size={14} /> Delete reference image
        </button>
      )}
      {project.settings.showRulers && !activeDraft && activeTool === "select" && !selectedIds.length && !selectedRegion && <CanvasScaleBar zoom={zoom} unit={project.settings.unit} />}
      <CanvasGuidance key={`${project.id}:${project.activeFloorId}`}
        empty={hydrated && visibleObjects.length === 0 && !project.referenceImage?.visible}
        drawing={Boolean(activeDraft) || activeTool === "plot"}
        selectionHint={roomTarget ? "Drag a handle to resize or enter an area in Properties"
          : selectedPlot && !selectedPlot.locked && !layerMap.get(selectedPlot.layerId)?.locked
            ? "Drag a square to scale the plot or edit any side in Properties" : curveHint} />

      {activeDraft?.tool === "stairs" && stairPreview && !tempPanActive && (
        <StairPlacementNotice preview={stairPreview} />
      )}

      {activeTool !== "plot" && !selectedPlot && <CompassOverlay className="absolute right-3 top-3 z-20" />}

      {((isAltPressed && activeTool === "select") || isCtrlPressed) && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-blue-200 bg-blue-50/95 px-3 py-1 text-[11px] font-medium text-blue-700 shadow-xs">
          {isAltPressed
            ? wallMergePreview ? "Release to merge walls" : "Alt · Drag a wall to merge"
            : "Quick Hand Pan · Drag canvas to pan"}
        </div>
      )}

      {activeTool === "plot" && (
        <div className="@container absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 border-t border-slate-200 bg-white px-2 py-1 text-2xs font-medium text-slate-700">
          {!activeDraft?.points.length ? <>
            <span>{plotCorners.length >= 3 ? "Trace corners" : "Click plot corners in order"}</span>
            {plotCorners.length >= 3 && <button type="button" className="rounded-md bg-blue-600 px-2 py-1.5 text-white hover:bg-blue-700"
              onClick={() => finishPolylineDraft(plotCorners, "plot")}>Use reference outline</button>}
          </> : <>
            <span className="hidden @[32rem]:inline">{activeDraft.points.length < 3 ? "Add at least three corners" : "Click the first corner or press Enter"}</span>
            <button type="button" className="flex items-center gap-1 rounded-md border px-2 py-1.5 hover:bg-slate-50"
              onClick={() => {
                setDraft({ ...activeDraft, points: activeDraft.points.slice(0, -1), currentPoint: activeDraft.points.at(-2) ?? null });
                useEditorStore.getState().setSnapVisuals([], null, []);
              }}><Undo2 size={13} /> Undo corner</button>
            <button type="button" className="flex items-center gap-1 rounded-md bg-blue-600 px-2 py-1.5 text-white hover:bg-blue-700 disabled:opacity-50"
              disabled={activeDraft.points.length < 3} onClick={() => finishPolylineDraft(activeDraft.points, "plot")}>
              <LockKeyhole size={13} /> Lock plot
            </button>
          </>}
          <button type="button" className="px-1 text-slate-500 hover:text-slate-900"
            onClick={() => { setDraft(null); useEditorStore.getState().setActiveTool("select"); }}>Cancel</button>
        </div>
      )}
      {activeTool !== "plot" && activeDraft && activeDraft.points.length > 0 && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 mx-auto w-fit max-w-[calc(100%_-_1.5rem)] rounded-xl border border-slate-200 bg-white/95 px-3 py-1 text-center text-xs font-medium text-slate-700 shadow-sm">
          {toolDef.interaction === "two-point" && (
            <span>
              Click end point or type length in {project.settings.unit} + Enter ·
              Shift: 45° lock · Esc: finish
            </span>
          )}
          {toolDef.interaction === "box" && (
            <span>Click opposite corner to place {toolDef.name} · Esc: cancel</span>
          )}
          {toolDef.interaction === "polyline" && (
            <span>
              {activeDraft.points.length >= 3 ? "Click the green start point to close" : "Click to add corners"} · Enter to finish · Esc to cancel
            </span>
          )}
        </div>
      )}
    </div>
  );
}
