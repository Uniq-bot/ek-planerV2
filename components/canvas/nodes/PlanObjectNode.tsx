"use client";

import { memo, useEffect, useRef } from "react";
import type Konva from "konva";
import { Group } from "react-konva";
import { toast } from "sonner";
import {
  isExteriorObject,
  isElectricalObject,
  isFurnitureObject,
  isLandscapeObject,
  isMeasurementObject,
  isOpeningObject,
  isRoomObject,
  isStructureObject,
  isWallObject,
  type OpeningObject,
  type PlanObject,
  type Point2D,
  type WallObject,
} from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import type { WallRenderGeometry } from "@/lib/geometry/wallJoins";
import { buildHostedOpeningUpdates } from "@/lib/geometry/wall";
import { computeSnap, DRAG_SNAP_GRID_MM, type SnapGuide } from "@/lib/snapping/snapEngine";
import { constrainDragPoint, constrainDragSnap, getDragAxis, planWallMerge, snapWallTranslation, type DragAxis } from "@/lib/geometry/precisionDrag";
import { dragWorldPoint, edgeDragPanDelta } from "@/lib/geometry/edgeDragPan";
import { getEffectiveScale } from "@/lib/geometry/viewport";
import { resolveExistingStairPlacement } from "@/lib/floors/stairPlacement";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import {
  createUpdateObjectsCommand,
  type ObjectUpdateEntry,
} from "@/lib/commands/historyCommands";
import { createWallMergeCommand } from "@/lib/commands/wallMergeCommand";
import { WallNode } from "./WallNode";
import { OpeningNode } from "./OpeningNode";
import { FurnitureNode } from "./FurnitureNode";
import { ExteriorNode } from "./ExteriorNode";
import { FenceNode } from "./FenceNode";
import { PlotNode } from "./PlotNode";
import { StructureNode } from "./StructureNode";
import {
  ElectricalNode,
  LandscapeNode,
  MeasurementNode,
  RoomNode,
  TextNode,
} from "./AnnotationAndEnvNode";

interface PlanObjectNodeProps {
  obj: PlanObject;
  scale: number;
  settings: ProjectSettings;
  isSelected: boolean;
  isLayerLocked: boolean;
  canSelectAndDrag: boolean;
  wallRenderGeometry?: WallRenderGeometry;
  roomOutline?: Point2D[];
  openingHostWall?: WallObject;
  onObjectDragPreview?: (preview: { id: string; patches: Map<string, Partial<PlanObject>> } | null) => void;
  onWallMergePreview?: (wall: WallObject | null) => void;
}

export const PlanObjectNode = memo(function PlanObjectNode({
  obj,
  scale,
  settings,
  isSelected,
  isLayerLocked,
  canSelectAndDrag,
  wallRenderGeometry,
  roomOutline,
  openingHostWall,
  onObjectDragPreview,
  onWallMergePreview,
}: PlanObjectNodeProps) {
  const groupRef = useRef<Konva.Group>(null);
  const autoPanFrame = useRef<number | null>(null);
  const grabPointer = useRef<Point2D | null>(null);
  useEffect(() => () => {
    if (autoPanFrame.current !== null) cancelAnimationFrame(autoPanFrame.current);
  }, []);
  const dragStartRef = useRef<{
    id: string;
    x: number;
    y: number;
    rotation: number;
    hostWallId?: string | null;
    offsetFromWallCenter?: number;
    depth: number;
    rawPosition: Point2D;
    axis: DragAxis | null;
    grab: Point2D;
    pointer: Point2D | null;
    shift: boolean;
    alt: boolean;
    selectedStartPositions: Map<string, Point2D>;
    selectedStartHostWallIds: Map<string, string | null>;
  } | null>(null);

  const isLocked = obj.locked || isLayerLocked;
  const draggable = canSelectAndDrag && !isLocked;

  const handleClick = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!canSelectAndDrag) return;
    if (useEditorStore.getState().ignoreNextSelectionClick) {
      useEditorStore.setState({ ignoreNextSelectionClick: false });
      e.cancelBubble = true;
      return;
    }
    e.cancelBubble = true;
    const isShift = "shiftKey" in e.evt && e.evt.shiftKey;
    const editor = useEditorStore.getState();
    if (isShift) {
      editor.toggleSelectionId(obj.id);
    } else {
      editor.setSelectedIds([obj.id]);
      if (obj.type === "plot" || (obj.type === "room" && !obj.manualFloor)) editor.setRightInspectorTab("properties");
    }
  };

  const handleDragStart = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    const editor = useEditorStore.getState();
    const startEvent = e.evt as MouseEvent | TouchEvent | undefined;
    if (!canSelectAndDrag || ("button" in (startEvent ?? {}) && (startEvent as MouseEvent).button !== 0) ||
        editor.isCtrlPressed || editor.isSpacePressed) {
      e.target.stopDrag();
      return;
    }
    // Transform handles are for resize/rotate. Konva would otherwise proxy the
    // same drag into every attached node, competing with this group preview.
    e.target.getStage()?.findOne<Konva.Transformer>(".planner-selection-transformer")?.nodes([]);
    let activeSelection = editor.selectedIds;
    if (!activeSelection.includes(obj.id)) {
      activeSelection = [obj.id];
      editor.setSelectedIds(activeSelection);
    }

    const { objects: allObjects, layers } = useProjectStore.getState().project;
    const selectedStartPositions = new Map<string, Point2D>();
    const selectedStartHostWallIds = new Map<string, string | null>();
    for (const id of activeSelection) {
      const target = allObjects.find((o) => o.id === id);
      if (target && !target.locked && !layers.some((layer) => layer.id === target.layerId && layer.locked)) {
        selectedStartPositions.set(id, { x: target.x, y: target.y });
        if (isOpeningObject(target)) selectedStartHostWallIds.set(id, target.hostWallId);
      }
    }

    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition() ?? null;
    const initialPointer = grabPointer.current ?? pointer;
    const cursor = initialPointer ? dragWorldPoint(initialPointer, editor.pan, getEffectiveScale(editor.zoom), { x: 0, y: 0 }) : obj;
    dragStartRef.current = {
      id: obj.id,
      x: obj.x,
      y: obj.y,
      rotation: obj.rotation,
      hostWallId: isOpeningObject(obj) ? obj.hostWallId : undefined,
      offsetFromWallCenter: isOpeningObject(obj)
        ? obj.offsetFromWallCenter
        : undefined,
      depth: obj.depth,
      rawPosition: { x: obj.x, y: obj.y },
      axis: null,
      grab: { x: obj.x - cursor.x, y: obj.y - cursor.y },
      pointer,
      shift: editor.isShiftPressed,
      alt: editor.isAltPressed,
      selectedStartPositions,
      selectedStartHostWallIds,
    };
  };

  const resolveDragSnap = (
    start: NonNullable<typeof dragStartRef.current>,
    shiftPressed: boolean,
    altPressed: boolean,
    floorObjects: PlanObject[],
  ) => {
    start.axis = shiftPressed ? start.axis ?? getDragAxis(start, start.rawPosition) : null;
    const rawPoint = constrainDragPoint(start, start.rawPosition, start.axis);
    const options = {
      rawPoint,
      objects: floorObjects,
      settings,
      effectiveScale: scale,
      gridSizeMm: DRAG_SNAP_GRID_MM,
      excludeIds: new Set(start.selectedStartPositions.keys()),
      preferWallHosting: isOpeningObject(obj),
      openingWidthMm: isOpeningObject(obj) ? obj.width : undefined,
    };
    if (isWallObject(obj) && !altPressed) {
      const { layers } = useProjectStore.getState().project;
      const walls = floorObjects.filter((candidate) =>
        isWallObject(candidate) && !layers.some((layer) => layer.id === candidate.layerId && !layer.visible));
      const join = snapWallTranslation(obj, { ...options, objects: walls }, start.axis);
      if (join) return join;
    }
    return constrainDragSnap(start, rawPoint, computeSnap(options), start.axis);
  };

  const renderDragPreview = (node: Konva.Node, shift: boolean, alt: boolean) => {
    const startInfo = dragStartRef.current;
    if (!startInfo) return;

    const projectStore = useProjectStore.getState();
    const editorStore = useEditorStore.getState();
    const allObjects = projectStore.project.objects;
    const objectFloorId = obj.floorId ?? projectStore.project.activeFloorId;
    const floorObjects = allObjects.filter(
      (candidate) => (candidate.floorId ?? projectStore.project.activeFloorId) === objectFloorId
    );
    const excludeIds = new Set(startInfo.selectedStartPositions.keys());
    const snapResult = resolveDragSnap(startInfo, shift, alt, floorObjects);

    node.position(snapResult.point);
    const axis = startInfo.axis;
    const guideExtension = 20 / Math.max(scale, 0.001);
    const axisGuide: SnapGuide | null = axis ? {
      orientation: axis === "x" ? "horizontal" : "vertical",
      positionMm: startInfo[axis === "x" ? "y" : "x"],
      startMm: Math.min(startInfo[axis], snapResult.point[axis]) - guideExtension,
      endMm: Math.max(startInfo[axis], snapResult.point[axis]) + guideExtension,
    } : null;
    editorStore.setSnapVisuals(
      axisGuide ? [...snapResult.guides, axisGuide] : snapResult.guides,
      snapResult.endpointHighlight ?? null,
      axis ? [`${axis.toUpperCase()} only`, ...snapResult.kinds] : snapResult.kinds,
      snapResult.kinds[0] ?? (axis ? "alignment" : null),
    );

    if (isWallObject(obj) && startInfo.selectedStartPositions.size === 1) {
      const live = floorObjects.find((candidate): candidate is WallObject => candidate.id === obj.id && isWallObject(candidate));
      const merge = live && alt
        ? planWallMerge(live, snapResult.point, allObjects, projectStore.project.activeFloorId, projectStore.project.layers, startInfo.axis)
        : null;
      const target = merge?.kind === "merge" ? merge.objects.find(
        (candidate): candidate is WallObject => candidate.id === merge.wallId && isWallObject(candidate)
      ) : undefined;
      onWallMergePreview?.(target ?? null);
    }

    const dx = snapResult.point.x - startInfo.x;
    const dy = snapResult.point.y - startInfo.y;

    const patches: Array<{ id: string; patch: Partial<PlanObject> }> = [];
    if (isOpeningObject(obj) && startInfo.selectedStartPositions.size === 1 && snapResult.hostWall) {
      node.rotation(snapResult.hostWall.rotation);
      patches.push({
        id: obj.id,
        patch: {
          x: snapResult.point.x,
          y: snapResult.point.y,
          rotation: snapResult.hostWall.rotation,
          depth: snapResult.hostWall.depth,
          hostWallId: snapResult.hostWall.wall.id,
          offsetFromWallCenter: snapResult.hostWall.offsetFromWallCenter,
        },
      });
    } else if (isOpeningObject(obj) && startInfo.selectedStartPositions.size === 1) {
      node.rotation(startInfo.rotation);
      patches.push({
        id: obj.id,
        patch: {
          x: snapResult.point.x,
          y: snapResult.point.y,
          hostWallId: null,
          rotation: startInfo.rotation,
          depth: startInfo.depth,
          offsetFromWallCenter: startInfo.offsetFromWallCenter,
        },
      });
    } else {
      for (const [id, initPt] of startInfo.selectedStartPositions.entries()) {
        const nextPt = { x: initPt.x + dx, y: initPt.y + dy };
        patches.push({ id, patch: nextPt });

        const target = allObjects.find((o) => o.id === id);
        if (target && isWallObject(target)) {
          const hosted = buildHostedOpeningUpdates(
            { ...target, ...nextPt },
            allObjects
          );
          for (const hp of hosted) {
            if (!excludeIds.has(hp.id)) {
              patches.push({ id: hp.id, patch: hp.after });
            }
          }
        }
      }
    }

    onObjectDragPreview?.({ id: obj.id, patches: new Map(patches.map(({ id, patch }) => [id, patch])) });
  };

  const handleDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    const start = dragStartRef.current;
    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (!start || !stage || !pointer) return;
    e.cancelBubble = true;
    const editor = useEditorStore.getState();
    start.pointer = pointer;
    start.shift = e.evt.shiftKey ?? editor.isShiftPressed;
    start.alt = e.evt.altKey ?? editor.isAltPressed;
    start.rawPosition = dragWorldPoint(pointer, editor.pan, getEffectiveScale(editor.zoom), start.grab);
    renderDragPreview(e.target, start.shift, start.alt);

    if (autoPanFrame.current !== null) return;
    const node = e.target;
    let lastFrame = performance.now();
    const panIfNearEdge = (now: number) => {
      autoPanFrame.current = null;
      const active = dragStartRef.current;
      if (!active?.pointer || !node.isDragging()) return;
      const editor = useEditorStore.getState();
      const delta = edgeDragPanDelta(active.pointer, { width: stage.width(), height: stage.height() }, now - lastFrame);
      lastFrame = now;
      if (delta.x || delta.y) {
        const pan = { x: editor.pan.x + delta.x, y: editor.pan.y + delta.y };
        editor.setPan(pan);
        active.rawPosition = dragWorldPoint(active.pointer, pan, getEffectiveScale(editor.zoom), active.grab);
        renderDragPreview(node, editor.isShiftPressed, editor.isAltPressed);
      }
      autoPanFrame.current = requestAnimationFrame(panIfNearEdge);
    };
    autoPanFrame.current = requestAnimationFrame(panIfNearEdge);
  };

  const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    const startInfo = dragStartRef.current;
    grabPointer.current = null;
    if (!startInfo) return;
    dragStartRef.current = null;
    if (autoPanFrame.current !== null) cancelAnimationFrame(autoPanFrame.current);
    autoPanFrame.current = null;
    onObjectDragPreview?.(null);
    if (isWallObject(obj)) onWallMergePreview?.(null);
    const editor = useEditorStore.getState();
    editor.setSnapVisuals([], null, []);

    const projectState = useProjectStore.getState().project;
    const allObjects = projectState.objects;
    const objectFloorId = obj.floorId ?? projectState.activeFloorId;
    const floorObjects = allObjects.filter(
      (candidate) => (candidate.floorId ?? projectState.activeFloorId) === objectFloorId
    );
    const alt = e.evt?.altKey ?? editor.isAltPressed;
    const snap = resolveDragSnap(startInfo, e.evt?.shiftKey ?? editor.isShiftPressed, alt, floorObjects);
    const precise = (value: number) => Math.round(value * 10000) / 10000;
    const { x: endX, y: endY } = constrainDragPoint(
      startInfo,
      { x: precise(snap.point.x), y: precise(snap.point.y) },
      startInfo.axis,
    );
    const dx = endX - startInfo.x;
    const dy = endY - startInfo.y;
    try {
      const source = isWallObject(obj) ? allObjects.find((object) => object.id === obj.id) : null;
      if (source?.type === "wall" && startInfo.selectedStartPositions.size === 1 && alt) {
        const merge = planWallMerge(
          source, { x: endX, y: endY }, allObjects, projectState.activeFloorId,
          projectState.layers, startInfo.axis,
        );
        if (merge.kind === "blocked") {
          toast.error(merge.reason);
          return;
        }
        if (merge.kind === "merge") {
          useHistoryStore.getState().executeCommand(createWallMergeCommand(projectState, source, merge));
          return;
        }
      }

      if (isOpeningObject(obj) && startInfo.selectedStartPositions.size === 1) {
        if (snap.openingTooWide) {
          toast.error("This opening is wider than the wall.");
          return;
        }
        const hostMatch = snap.hostWall;
        const updates: ObjectUpdateEntry[] = [
          {
            id: obj.id,
            before: {
              x: startInfo.x,
              y: startInfo.y,
              rotation: startInfo.rotation,
              hostWallId: startInfo.hostWallId ?? null,
              offsetFromWallCenter: startInfo.offsetFromWallCenter ?? 0,
              depth: startInfo.depth,
            },
            after: hostMatch
              ? {
                  x: endX,
                  y: endY,
                  rotation: hostMatch.rotation,
                  hostWallId: hostMatch.wall.id,
                  offsetFromWallCenter: hostMatch.offsetFromWallCenter,
                  depth: hostMatch.depth,
                }
              : {
                  x: endX,
                  y: endY,
                  hostWallId: null,
                },
          },
        ];
        useHistoryStore
          .getState()
          .executeCommand(createUpdateObjectsCommand(updates, `Move ${obj.name}`));
        return;
      }

      if (Math.abs(dx) < 0.00005 && Math.abs(dy) < 0.00005) return;

      const updates: ObjectUpdateEntry[] = [];
      for (const [id, initPt] of startInfo.selectedStartPositions.entries()) {
        const selectedObject = allObjects.find((candidate) => candidate.id === id);
        const originalHostWallId = startInfo.selectedStartHostWallIds.get(id);
        const hostMovesWithSelection = Boolean(
          originalHostWallId && startInfo.selectedStartPositions.has(originalHostWallId)
        );
        const before: Partial<PlanObject> = { x: initPt.x, y: initPt.y };
        const after: Partial<PlanObject> = constrainDragPoint(initPt, {
          x: precise(initPt.x + dx),
          y: precise(initPt.y + dy),
        }, startInfo.axis);
        if (selectedObject && isOpeningObject(selectedObject)) {
          (before as Partial<OpeningObject>).hostWallId = originalHostWallId ?? null;
          if (originalHostWallId && !hostMovesWithSelection) {
            (after as Partial<OpeningObject>).hostWallId = null;
          }
        }
        updates.push({
          id,
          before,
          after,
        });
      }

      const invalidStair = updates.flatMap((update) => {
        const original = allObjects.find((candidate) => candidate.id === update.id);
        if (original?.type !== "stairs") return [];
        const stair = { ...original, ...update.after } as typeof original;
        if (stair.openingAuto === false) return [];
        const placement = resolveExistingStairPlacement(
          stair,
          allObjects,
          projectState.floors,
          projectState.activeFloorId,
          projectState.layers
        );
        return placement.openingWithinSlab ? [] : [{
          message: placement.warnings.find((warning) => warning.includes("Opening extends beyond")) ??
            "Keep the stair opening inside the connected floor slab.",
        }];
      })[0];
      if (invalidStair) {
        toast.error(invalidStair.message);
        return;
      }

      const command = createUpdateObjectsCommand(updates, `Move ${obj.name}`);
      useHistoryStore.getState().executeCommand(isWallObject(obj) ? { ...command, coalesceKey: undefined } : command);
    } finally {
      // React Konva may see identical virtual props when the final position
      // equals the preview. Keep the native node in sync after undo/validation.
      const live = useProjectStore.getState().project.objects.find((object) => object.id === obj.id);
      if (live) {
        e.target.position({ x: live.x, y: live.y });
        e.target.rotation(live.rotation);
        e.target.getLayer()?.batchDraw();
      }
    }
  };


  return (
    <Group
      ref={groupRef}
      id={obj.id}
      name="plan-object"
      x={obj.x}
      y={obj.y}
      rotation={obj.rotation}
      draggable={draggable}
      onMouseDown={(e) => { grabPointer.current = e.target.getStage()?.getPointerPosition() ?? null; }}
      onTouchStart={(e) => { grabPointer.current = e.target.getStage()?.getPointerPosition() ?? null; }}
      onClick={handleClick}
      onTap={handleClick}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
    >
      {isWallObject(obj) && (
        <WallNode
          obj={obj}
          scale={scale}
          unit={settings.unit}
          isSelected={isSelected}
          renderGeometry={wallRenderGeometry}
          showWallDimensions={settings.showWallDimensions}
        />
      )}
      {isExteriorObject(obj) && <ExteriorNode obj={obj} scale={scale} isSelected={isSelected} />}
      {obj.type === "fence" && <FenceNode object={obj} scale={scale} selected={isSelected} />}
      {obj.type === "plot" && <PlotNode plot={obj} scale={scale} unit={settings.unit} selected={isSelected} />}
      {isRoomObject(obj) && (
        <RoomNode obj={obj} scale={scale} isSelected={isSelected} outline={roomOutline}
          showTexture={settings.showFloorTextures === true || isSelected} />
      )}
      {isStructureObject(obj) && (
        <StructureNode obj={obj} scale={scale} isSelected={isSelected} />
      )}
      {isOpeningObject(obj) && (
        <OpeningNode
          obj={obj}
          hostWall={openingHostWall}
          scale={scale}
          canvasBackground={settings.canvasBackground}
          isSelected={isSelected}
        />
      )}
      {isFurnitureObject(obj) && (
        <FurnitureNode obj={obj} scale={scale} isSelected={isSelected} />
      )}
      {obj.type === "text" && <TextNode obj={obj} scale={scale} isSelected={isSelected} />}
      {isMeasurementObject(obj) && (
        <MeasurementNode
          obj={obj}
          scale={scale}
          unit={settings.unit}
          isSelected={isSelected}
        />
      )}
      {isLandscapeObject(obj) && (
        <LandscapeNode obj={obj} scale={scale} isSelected={isSelected} />
      )}
      {isElectricalObject(obj) && (
        <ElectricalNode obj={obj} scale={scale} isSelected={isSelected} />
      )}
    </Group>
  );
});
