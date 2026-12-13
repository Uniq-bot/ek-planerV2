"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import { Circle, Group, Layer, Line, Stage } from "react-konva";
import { toast } from "sonner";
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
import {
  computeWallTopology,
  EXACT_WALL_ENDPOINT_TOLERANCE_MM,
} from "@/lib/geometry/wallJoins";
import {
  getEffectiveScale,
  screenToWorld,
  zoomAroundScreenPoint,
} from "@/lib/geometry/viewport";
import {
  createLandscapePath,
  createMeasurementDimension,
  createPolylineMeasurement,
  createFloorSurface,
  createRoomWithWalls,
  createStampObject,
  getOpeningStampWidth,
  createStructureBox,
  createStructureTwoPoint,
  createWallFromEndpoints,
} from "@/lib/geometry/objectFactory";
import { getWallEndpoints } from "@/lib/geometry/wall";
import { trimDrawnWallOverlaps } from "@/lib/geometry/wallOverlap";
import { unitToMm } from "@/lib/measurements/units";
import { isPolygonContained, isSimplePolygon, pointInPolygon, polygonsOverlap, roomFootprint } from "@/lib/geometry/floorOpening";
import { insetPolygon } from "@/lib/geometry/insetPolygon";
import { validateFloorCurveLayout, worldPointToRoom } from "@/lib/geometry/floorCurve";
import { assignWallLoopFootprints, followCurvedFloorEdges, recoverCurvedRoomPerimeter } from "@/lib/geometry/roomWallLoops";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { getOpeningStyleById } from "@/lib/openings/styles";
import { computeSnap } from "@/lib/snapping/snapEngine";
import { getFloorSlabFootprints, resolveStairPlacement, type StairPlacementPreview } from "@/lib/floors/stairPlacement";
import type { Layer as ProjectLayer, ProjectFloor } from "@/types/project";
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
import { withWallJunctionSplits } from "@/lib/commands/wallJunctionCommand";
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
  const sourceFloorId = floors.find((floor) => floor.id === floorId)?.slabSourceFloorId;
  if (!sourceFloorId) return [];
  return (slabsByFloor.get(sourceFloorId) ?? []).map((slab, index) => {
    const inset = slab.insetMm > 0 ? insetPolygon(slab.points, slab.insetMm) : slab.points;
    return {
      id: `${sourceFloorId}:inherited:${index}`,
      points: inset.length >= 3 && inset.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
        ? inset
        : slab.points,
    };
  });
}

function getFloorLoopFootprints(objects: PlanObject[], floorId: string, layers: ProjectLayer[], floors: ProjectFloor[]): FloorLoopFootprint[] {
  if (floors.find((floor) => floor.id === floorId)?.autoWallLoopFloors === false) return [];
  const layerVisibility = new Map(layers.map((layer) => [layer.id, layer.visible]));
  const walls = objects.filter((object): object is WallObject =>
    isWallObject(object) &&
    (object.floorId ?? floorId) === floorId &&
    object.visible &&
    layerVisibility.get(object.layerId) !== false
  );
  return computeWallTopology(walls).loops.map((loop) => ({
    id: `${floorId}:${loop.id}`,
    points: loop.innerPolygon,
  }));
}

function resolveFloorRegionParent(
  points: Point2D[],
  floorId: string,
  objects: PlanObject[],
  loops: FloorLoopFootprint[],
  inheritedSlabs: FloorLoopFootprint[] = []
): { parentId?: string; parentRoom?: RoomObject; overlapsExistingSurface: boolean } {
  const surfaces = objects.filter((object): object is RoomObject =>
    isRoomObject(object) && object.floorSurfaceEnabled === true && (object.floorId ?? floorId) === floorId
  );
  const roomParents = surfaces
    .filter((room) => isPolygonContained(points, roomFootprint(room)))
    .sort((a, b) => polygonAreaMm2(roomFootprint(a)) - polygonAreaMm2(roomFootprint(b)));
  const parentRoom = roomParents[0];
  const loopParents = loops
    .filter((loop) => isPolygonContained(points, loop.points))
    .sort((a, b) => polygonAreaMm2(a.points) - polygonAreaMm2(b.points));
  const parentLoop = loopParents[0];

  const allowedRoomIds = new Set<string>();
  const allowedLoopIds = new Set<string>();
  let currentParent = parentRoom;
  while (currentParent && !allowedRoomIds.has(currentParent.id)) {
    allowedRoomIds.add(currentParent.id);
    if (!currentParent.floorRegionParentId) break;
    const ancestor = surfaces.find((room) => room.id === currentParent?.floorRegionParentId);
    if (ancestor) currentParent = ancestor;
    else {
      allowedLoopIds.add(currentParent.floorRegionParentId);
      break;
    }
  }
  if (parentLoop) allowedLoopIds.add(parentLoop.id);

  const overlapsRoom = surfaces.some((room) =>
    !allowedRoomIds.has(room.id) && polygonsOverlap(points, roomFootprint(room))
  );
  const overlapsLoop = loops.some((loop) => {
    if (allowedLoopIds.has(loop.id) || !polygonsOverlap(points, loop.points)) return false;
    // A manual slab may cover the whole automatic wall-loop slab. The 3D
    // scene suppresses that loop surface when another surface covers it, so
    // only a partial crossing would leave ambiguous overlapping geometry.
    return !isPolygonContained(points, loop.points) && !isPolygonContained(loop.points, points);
  });
  const overlapsInheritedSlab = inheritedSlabs.some((slab) =>
    polygonsOverlap(points, slab.points) &&
    !isPolygonContained(points, slab.points) &&
    !isPolygonContained(slab.points, points)
  );

  return {
    parentId: parentRoom?.id ?? parentLoop?.id,
    parentRoom,
    overlapsExistingSurface: overlapsRoom || overlapsLoop || overlapsInheritedSlab,
  };
}

export function DrawingCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const objectsLayerRef = useRef<Konva.Layer | null>(null);

  const panDragRef = useRef<{
    startScreen: Point2D;
    startPan: Point2D;
  } | null>(null);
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
  const stairSlabFootprints = useMemo(
    () => getFloorSlabFootprints(project.objects, project.floors, project.activeFloorId),
    [project.objects, project.floors, project.activeFloorId]
  );

  // Sync Stage instance into store for PNG export
  useEffect(() => {
    useEditorStore.getState().setStageRef(stageRef.current);
    return () => useEditorStore.getState().setStageRef(null);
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
  const commitDrawnSegment = useCallback((object: PlanObject, action: "Draw" | "Add") => {
    const current = useProjectStore.getState().project;
    const objects = isWallObject(object)
      ? trimDrawnWallOverlaps(object, current.objects, current.activeFloorId)
      : [object];
    if (!objects.length) {
      toast.info("That span is already covered by a wall.");
      return true;
    }
    const command = createAddObjectsCommand(objects, `${action} ${object.name}`);
    useHistoryStore.getState().executeCommand(isWallObject(object)
      ? withWallJunctionSplits(command, objects.map(({ id }) => id))
      : command);
    return useProjectStore.getState().project.objects.some((candidate) => candidate.id === objects[0].id);
  }, []);

  const autoWallLoopFloors = project.floors.find((floor) => floor.id === project.activeFloorId)?.autoWallLoopFloors !== false;
  const preciseWallEnds = !project.settings.snapEnabled || !project.settings.snapEndpoint;
  const activeMarquee = activeTool === "select" ? marquee : null;

  const finishPolylineDraft = useCallback(
    (points: Point2D[], tool: DrawingDraftState["tool"], closedFence = false) => {
      const isOutline = tool === "floor-pen" || isExteriorTool(tool);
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
      if (points.length < 2) {
        setDraft(null);
        return;
      }
      let newObj: PlanObject | null = null;
      if (tool === "fence") {
        try {
          newObj = createFence(useEditorStore.getState().selectedFenceStyle, points, project.activeFloorId, closedFence);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Invalid fence path");
          return;
        }
      } else if (isExteriorTool(tool) && points.length >= 3) {
        newObj = createExteriorObject(tool.startsWith("roof") ? "roof" : "terrace", points, project.activeFloorId);
      } else if (tool === "floor-pen" && points.length >= 3) {
        const floorCount = project.objects.filter((object) => object.type === "room" && object.manualFloor).length + 1;
        const floorLoops = getFloorLoopFootprints(project.objects, project.activeFloorId, project.layers, project.floors);
        const inheritedSlabs = getInheritedSlabFootprints(project.activeFloorId, project.floors, stairSlabFootprints);
        const placement = resolveFloorRegionParent(points, project.activeFloorId, project.objects, floorLoops, inheritedSlabs);
        if (placement.overlapsExistingSurface) {
          toast.error("Floor surfaces cannot overlap. Draw a contained polygon to create a separate finish region.");
          setDraft(null);
          useEditorStore.getState().setSnapVisuals([], null, []);
          return;
        }
        const createdFloor = createFloorSurface(points, project.activeFloorId, `Floor ${floorCount}`, placement.parentId);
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
        if (isExteriorTool(tool) || tool === "fence") {
          useEditorStore.setState({ ignoreNextSelectionClick: true });
          useEditorStore.getState().setActiveTool("select");
          useEditorStore.getState().setRightSidebarOpen(true);
          useEditorStore.getState().setRightInspectorTab("properties");
        }
      }
      setDraft(null);
    },
    [project.objects, project.activeFloorId, project.layers, project.floors, stairSlabFootprints]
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
            const dx = activeDraft.currentPoint.x - start.x;
            const dy = activeDraft.currentPoint.y - start.y;
            const angle = Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : 0;
            const end = {
              x: start.x + Math.cos(angle) * lengthMm,
              y: start.y + Math.sin(angle) * lengthMm,
            };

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
              created = createMeasurementDimension(activeDraft.tool, start, end);
            }

            if (created) {
              if (!commitDrawnSegment(created, "Draw")) return;
              if (activeDraft.tool === "wall") {
                const isClosing =
                  activeDraft.points.length >= 3 &&
                  distanceBetween(end, activeDraft.points[0]) <=
                    EXACT_WALL_ENDPOINT_TOLERANCE_MM;
                if (isClosing) {
                  setDraft(null);
                  toast.success(autoWallLoopFloors ? "Wall loop closed" : "Wall loop closed · no automatic floor");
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
    project.settings,
    setDraft,
    toolDef.interaction,
  ]);

  const layerMap = useMemo(
    () => new Map(project.layers.map((l) => [l.id, l])),
    [project.layers]
  );

  // Order objects cleanly by layer order, with rooms at bottom and selected items on top within a layer
  const visibleObjects = useMemo(() => {
    return [...project.objects]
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
      if ((obj.floorId ?? project.activeFloorId) !== referenceFloor.id || !obj.visible) return false;
      const layer = layerMap.get(obj.layerId);
      return layer ? layer.visible : true;
    });
  }, [project.objects, project.activeFloorId, referenceFloor, layerMap]);

  const referenceWallTopology = useMemo(
    () => computeWallTopology(referenceObjects.filter(isWallObject)),
    [referenceObjects]
  );

  const selectedObjects = useMemo(() => {
    const sel = new Set(selectedIds);
    return visibleObjects.filter((o) => sel.has(o.id));
  }, [visibleObjects, selectedIds]);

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
    return map;
  }, [activeCornerPatches, movePreviewPatches, activeCurvePreview, visibleObjects]);
  const drawnWalls = useMemo(
    () => visibleWalls.map((wall) => (drawnObjectsById.get(wall.id) ?? wall) as WallObject),
    [visibleWalls, drawnObjectsById],
  );
  const drawnRooms = useMemo(() =>
    visibleRooms.map((room) => (drawnObjectsById.get(room.id) ?? room) as RoomObject),
    [visibleRooms, drawnObjectsById]);

  const drawnWallsById = useMemo(() => new Map(drawnWalls.map((wall) => [wall.id, wall])), [drawnWalls]);
  const wallTopology = useMemo(() => computeWallTopology(drawnWalls), [drawnWalls]);
  const curvedRoomOutlines = useMemo(() => {
    const outlines = new Map<string, Point2D[]>();
    if (!drawnWalls.some((wall) => wall.arcSagittaMm)) return outlines;
    const assignments = assignWallLoopFootprints(drawnRooms, wallTopology.loops.filter((loop) => loop.chordPolygon));
    for (const room of drawnRooms) {
      const footprint = assignments.get(room.id)?.points ?? recoverCurvedRoomPerimeter(room, drawnWalls) ?? followCurvedFloorEdges(room, drawnWalls);
      if (footprint) outlines.set(room.id, footprint.map((point) => worldPointToRoom(room, point)));
    }
    return outlines;
  }, [drawnRooms, drawnWalls, wallTopology.loops]);

  const validateFloorCurve = (before: RoomObject, after: RoomObject): string | null => {
    const floorId = before.floorId ?? project.activeFloorId;
    const surfaces = project.objects.filter((object): object is RoomObject =>
      isRoomObject(object) && object.floorSurfaceEnabled === true &&
      (object.floorId ?? project.activeFloorId) === floorId &&
      Math.abs(object.elevationMm - before.elevationMm) <= 1
    );
    return validateFloorCurveLayout(before, after, surfaces, [
      ...getFloorLoopFootprints(project.objects, floorId, project.layers, project.floors),
      ...getInheritedSlabFootprints(floorId, project.floors, stairSlabFootprints),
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
      stairSlabFootprints
    ), [freePlacement, project.objects, project.floors, project.activeFloorId, stairSlabFootprints]);

  const getPointerScreenAndWorld = (): {
    screen: Point2D;
    rawWorld: Point2D;
  } | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    return {
      screen: pointer,
      rawWorld: screenToWorld(pointer, pan, zoom),
    };
  };

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage || objectDragPreview) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    if (e.evt.altKey) return;
    const step = 1.12;
    const factor = e.evt.deltaY < 0 ? step : 1 / step;
    const next = zoomAroundScreenPoint(pan, zoom, zoom * factor, pointer);
    useEditorStore.getState().setZoomAndPan(next.zoom, next.pan);
  };

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const coords = getPointerScreenAndWorld();
    if (!coords) return;

    // Middle mouse, Ctrl hold, Space hold, or Pan tool initiates canvas panning
    const isMiddleClick = e.evt.button === 1;
    const ctrlPanHeld = isCtrlPressed || (e.evt.ctrlKey && !e.evt.altKey);
    if (
      isMiddleClick ||
      ctrlPanHeld ||
      isSpacePressed ||
      activeTool === "pan"
    ) {
      e.evt.preventDefault();
      panDragRef.current = {
        startScreen: coords.screen,
        startPan: { ...pan },
      };
      useEditorStore.getState().setIsPanning(true);
      return;
    }

    // Right click cancels active drawing chain
    if (e.evt.button === 2) {
      if (linking) useEditorStore.setState({ electricalLinkSwitchId: null });
      setDraft(null);
      useEditorStore.getState().setSnapVisuals([], null, []);
      return;
    }

    if (e.evt.button !== 0) return;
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
        marqueeStartRef.current = coords.rawWorld;
        setMarquee({
          x: coords.rawWorld.x,
          y: coords.rawWorld.y,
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

    const snap = activeTool === "furniture-asset" || (freePlacement && activeTool === "stairs")
      ? null
      : computeSnap({
          rawPoint: coords.rawWorld,
          objects: visibleObjects,
          settings: project.settings,
          effectiveScale,
          preferWallHosting: openingWidthMm !== undefined,
          openingWidthMm,
          wallEndpointCapture: activeTool === "wall",
          extraPoints: activeDraft?.points ?? [],
        });

    const wallPoint = project.settings.snapEnabled && project.settings.snapWall && !freePlacement && wallElectrical
      ? snapElectricalPoint(coords.rawWorld, visibleWalls, effectiveScale)
      : null;
    let targetPt = wallPoint ?? snap?.point ?? coords.rawWorld;
    if (
      e.evt.shiftKey &&
      !snap?.endpointHighlight &&
      activeDraft &&
      activeDraft.points.length > 0 &&
      toolDef.interaction === "two-point"
    ) {
      targetPt = snapAngle45(activeDraft.points[activeDraft.points.length - 1], targetPt);
    }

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
          created = createMeasurementDimension(activeTool, start, targetPt);
        }

        if (created) {
          if (!commitDrawnSegment(created, "Add")) return;
          if (activeTool === "wall") {
            const isClosingChain =
              activeDraft.points.length >= 3 &&
              distanceBetween(targetPt, activeDraft.points[0]) <=
                EXACT_WALL_ENDPOINT_TOLERANCE_MM;
            if (isClosingChain) {
              setDraft(null);
              toast.success(autoWallLoopFloors ? "Wall loop closed" : "Wall loop closed · no automatic floor");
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
        const minBoxSpanMm = activeTool === "floor-box" || isExteriorTool(activeTool) ? 200 : 60;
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
          const floorCount = project.objects.filter((object) => object.type === "room" && object.manualFloor).length + 1;
          const minX = Math.min(start.x, targetPt.x);
          const maxX = Math.max(start.x, targetPt.x);
          const minY = Math.min(start.y, targetPt.y);
          const maxY = Math.max(start.y, targetPt.y);
          const points = [
            { x: minX, y: minY },
            { x: maxX, y: minY },
            { x: maxX, y: maxY },
            { x: minX, y: maxY },
          ];
          const floorLoops = getFloorLoopFootprints(project.objects, project.activeFloorId, project.layers, project.floors);
          const inheritedSlabs = getInheritedSlabFootprints(project.activeFloorId, project.floors, stairSlabFootprints);
          const placement = resolveFloorRegionParent(points, project.activeFloorId, project.objects, floorLoops, inheritedSlabs);
          if (placement.overlapsExistingSurface) {
            toast.error("Floor surfaces cannot overlap. Draw a contained polygon to create a separate finish region.");
            setDraft(null);
            useEditorStore.getState().setSnapVisuals([], null, []);
            return;
          }
          const created = createFloorSurface(points, project.activeFloorId, `Floor ${floorCount}`, placement.parentId);
          if (placement.parentRoom) created.elevationMm = placement.parentRoom.elevationMm;
          useHistoryStore.getState().executeCommand(createAddObjectsCommand([created], `Draw ${created.name}`));
          useEditorStore.getState().setSelectedIds([created.id]);
        } else if (activeTool === "room") {
          const roomCount =
            project.objects.filter((o) => o.type === "room").length + 1;
          const created = createRoomWithWalls(
            start,
            targetPt,
            project.settings,
            `Room ${roomCount}`
          );
          useHistoryStore
            .getState()
            .executeCommand(
              withWallJunctionSplits(createAddObjectsCommand(created, `Create Room ${roomCount}`),
                created.filter(isWallObject).map(({ id }) => id))
            );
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
              widthMm: created.width,
              depthMm: created.depth,
              rotationDeg: created.rotation,
            };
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
        if (activeDraft.points.length >= 3 && distanceBetween(targetPt, activeDraft.points[0]) <= 8 / effectiveScale) {
          finishPolylineDraft(activeDraft.points, activeTool, true);
          return;
        }
      }
      if ((activeTool === "floor-pen" || isExteriorTool(activeTool)) && activeDraft && activeDraft.points.length >= 3 &&
        distanceBetween(targetPt, activeDraft.points[0]) <= Math.max(100, project.settings.gridSizeMm * 0.35)) {
        if (isExteriorTool(activeTool)) useEditorStore.setState({ ignoreNextSelectionClick: true });
        finishPolylineDraft(activeDraft.points, activeTool);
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
    const coords = getPointerScreenAndWorld();
    if (!coords) return;

    useEditorStore.getState().setCursorWorldMm(coords.rawWorld);

    // Handle active panning
    if (panDragRef.current) {
      const dx = coords.screen.x - panDragRef.current.startScreen.x;
      const dy = coords.screen.y - panDragRef.current.startScreen.y;
      useEditorStore.getState().setPan({
        x: panDragRef.current.startPan.x + dx,
        y: panDragRef.current.startPan.y + dy,
      });
      return;
    }

    // Handle marquee selection box
    if (marqueeStartRef.current) {
      const s = marqueeStartRef.current;
      const cur = coords.rawWorld;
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

      const snap = activeTool === "furniture-asset" || (freePlacement && activeTool === "stairs")
        ? null
        : computeSnap({
            rawPoint: coords.rawWorld,
            objects: visibleObjects,
            settings: project.settings,
            effectiveScale,
            preferWallHosting: openingWidthMm !== undefined,
            openingWidthMm,
            wallEndpointCapture: activeTool === "wall",
            extraPoints: activeDraft?.points ?? [],
          });

      const wallPoint = project.settings.snapEnabled && project.settings.snapWall && !freePlacement && wallElectrical
        ? snapElectricalPoint(coords.rawWorld, visibleWalls, effectiveScale)
        : null;
      let targetPt = wallPoint ?? snap?.point ?? coords.rawWorld;
      if (
        e.evt.shiftKey &&
        !snap?.endpointHighlight &&
        activeDraft &&
        activeDraft.points.length > 0 &&
        toolDef.interaction === "two-point"
      ) {
        targetPt = snapAngle45(activeDraft.points[activeDraft.points.length - 1], targetPt);
      }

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
              widthMm,
              depthMm,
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

  const handleMouseUp = () => {
    if (panDragRef.current) {
      panDragRef.current = null;
      useEditorStore.getState().setIsPanning(false);
    }

    if (marqueeStartRef.current && marquee) {
      marqueeStartRef.current = null;
      if (marquee.width > 20 || marquee.height > 20) {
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

  const mergePreviewEnds = isAltPressed && wallMergePreview ? getWallEndpoints(wallMergePreview) : null;
  const drawStart = activeDraft?.points.at(-1);
  const drawEnd = activeDraft?.currentPoint;
  const wallDraftFragments = activeDraft?.tool === "wall" && !activeDraft.typedDimension &&
    drawStart && drawEnd && distanceBetween(drawStart, drawEnd) >= 15
    ? trimDrawnWallOverlaps(
        { ...createWallFromEndpoints(drawStart, drawEnd, project.settings), preciseWallEnds },
        project.objects, project.activeFloorId,
      )
    : undefined;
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
        <Grid
          visible={project.settings.showGrid}
          gridSizeMm={project.settings.gridSizeMm}
          zoom={zoom}
          pan={pan}
          viewportWidth={viewportSize.width}
          viewportHeight={viewportSize.height}
        />

        <ReferenceImageLayer image={project.referenceImage} />

        <AutoLoopsFloorLayer
          loops={autoWallLoopFloors ? wallTopology.loops : []}
          rooms={visibleRooms}
          roomsLayerVisible={layerMap.get("room-labels")?.visible ?? true}
        />

        {referenceFloor && referenceObjects.length > 0 && (
          <Layer listening={false}>
            <Group opacity={0.24} listening={false}>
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
          </Layer>
        )}

        <Layer listening={false}>
          {boardLinks.filter(({ board, point }) => selectedSet.has(board.id) &&
            visibleIds.has(board.id) && visibleIds.has(point.id)).map(({ board, point }) => {
            const start = drawnObjectsById.get(board.id) ?? board;
            const end = drawnObjectsById.get(point.id) ?? point;
            return <Line key={`circuit-${point.id}`} points={[start.x, start.y, end.x, end.y]}
              stroke="#7c3aed" lineCap="round" strokeWidth={2 / effectiveScale}
              dash={[1 / effectiveScale, 5 / effectiveScale]} />;
          })}
          {links.filter(({ control, light }) => visibleIds.has(control.id) && visibleIds.has(light.id)).map(({ control, light }) => (
            <Line key={light.id} points={[control.x, control.y, light.x, light.y]}
              stroke={selectedSet.has(control.id) ? "#2563eb" : "#6366a8"}
              opacity={selectedSet.has(control.id) ? 0.9 : 0.55}
              strokeWidth={1.5 / effectiveScale} dash={[6 / effectiveScale, 4 / effectiveScale]} />
          ))}
        </Layer>

        <Layer ref={objectsLayerRef}>
          {orderedObjects.map((obj) => {
            const drawn = drawnObjectsById.get(obj.id) ?? obj;
            return <PlanObjectNode
              key={obj.id}
              obj={drawn}
              openingHostWall={isOpeningObject(drawn) && drawn.hostWallId ? drawnWallsById.get(drawn.hostWallId) : undefined}
              roomOutline={curvedRoomOutlines.get(obj.id)}
              onObjectDragPreview={setObjectDragPreview}
              onWallMergePreview={setWallMergePreview}
              scale={effectiveScale}
              settings={project.settings}
              isSelected={selectedSet.has(obj.id)}
              isLayerLocked={Boolean(layerMap.get(obj.layerId)?.locked)}
              canSelectAndDrag={
                activeTool === "select" && !linking && !tempPanActive
              }
              wallRenderGeometry={
                isWallObject(obj)
                  ? wallTopology.renderByWallId.get(obj.id)
                  : undefined
              }
            />
          })}
        </Layer>

        {linking && <Layer listening={false}>
          {linkCandidates.map((light) => <Circle key={light.id} x={light.x} y={light.y} radius={13 / effectiveScale}
            stroke="#2563eb" strokeWidth={1.5 / effectiveScale} />)}
        </Layer>}

        <WallLoopsAndDimsLayer
          walls={drawnWalls}
          rooms={drawnRooms}
          wallRenderMap={wallTopology.renderByWallId}
          loops={autoWallLoopFloors ? wallTopology.loops : []}
          selectedIds={selectedIds}
          settings={project.settings}
          scale={effectiveScale}
          roomsLayerVisible={layerMap.get("room-labels")?.visible ?? true}
          dimensionsLayerVisible={layerMap.get("dimensions")?.visible ?? true}
        />

        {(project.settings.showRoomNames || project.settings.showRoomAreas) && (
          <Layer listening={false}>
            {drawnRooms.map((room) => (
              <RoomLabel key={room.id} obj={curvedRoomOutlines.has(room.id) ? { ...room, polygonPoints: curvedRoomOutlines.get(room.id) } : room} scale={effectiveScale} isSelected={selectedSet.has(room.id)}
                showName={project.settings.showRoomNames === true} showAreaLabel={project.settings.showRoomAreas === true} />
            ))}
          </Layer>
        )}

        <StairOpeningsLayer openings={stairOpenings} scale={effectiveScale} />

        <SnapGuides />

        {mergePreviewEnds && wallMergePreview && (
          <Layer listening={false}>
            <Line points={[mergePreviewEnds.start.x, mergePreviewEnds.start.y, mergePreviewEnds.end.x, mergePreviewEnds.end.y]}
              stroke="#10B981" opacity={0.55} strokeWidth={wallMergePreview.depth} />
            <Line points={[mergePreviewEnds.start.x, mergePreviewEnds.start.y, mergePreviewEnds.end.x, mergePreviewEnds.end.y]}
              stroke="#047857" strokeWidth={2 / effectiveScale} dash={[6 / effectiveScale, 4 / effectiveScale]} />
          </Layer>
        )}
        <DrawingPreviewLayer
          wallDraftFragments={wallDraftFragments}
          draft={activeDraft}
          zoom={zoom}
          settings={project.settings}
          furniturePreview={furniturePreview}
          stairPreview={stairPreview}
        />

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
      </Stage>

      {linking && <div role="status" className="absolute left-1/2 top-3 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-3 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-blue-950 shadow-sm">
        <span>Click a highlighted light to link or unlink it.</span>
        <button type="button" className="font-semibold underline" onClick={() => useEditorStore.setState({ electricalLinkSwitchId: null })}>Done</button>
      </div>}
      {project.settings.showRulers && !activeDraft && <CanvasScaleBar zoom={zoom} unit={project.settings.unit} />}
      <CanvasGuidance empty={visibleObjects.length === 0} drawing={Boolean(activeDraft)} selectionHint={curveHint} />

      {activeDraft?.tool === "stairs" && stairPreview && !tempPanActive && (
        <StairPlacementNotice preview={stairPreview} />
      )}

      <CompassOverlay className="absolute right-3 top-3 z-20" />

      {((isAltPressed && activeTool === "select") || isCtrlPressed) && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-blue-200 bg-blue-50/95 px-3 py-1 text-[11px] font-medium text-blue-700 shadow-xs">
          {isAltPressed
            ? wallMergePreview ? "Release to merge walls" : "Alt · Drag a wall to merge"
            : "Quick Hand Pan · Drag canvas to pan"}
        </div>
      )}

      {activeDraft && activeDraft.points.length > 0 && (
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
              Click vertices · Double-click or press Enter to complete · Esc: cancel
            </span>
          )}
        </div>
      )}
    </div>
  );
}
