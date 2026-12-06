"use client";

import { memo, useRef } from "react";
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
} from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import type { WallRenderGeometry } from "@/lib/geometry/wallJoins";
import { findNearestHostWall, buildHostedOpeningUpdates } from "@/lib/geometry/wall";
import { computeSnap, DRAG_SNAP_GRID_MM } from "@/lib/snapping/snapEngine";
import { resolveExistingStairPlacement } from "@/lib/floors/stairPlacement";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import {
  createUpdateObjectsCommand,
  type ObjectUpdateEntry,
} from "@/lib/commands/historyCommands";
import { WallNode } from "./WallNode";
import { OpeningNode } from "./OpeningNode";
import { FurnitureNode } from "./FurnitureNode";
import { ExteriorNode } from "./ExteriorNode";
import { FenceNode } from "./FenceNode";
import { StructureNode } from "./StructureNode";
import {
  ElectricalNode,
  LandscapeNode,
  MeasurementNode,
  RoomNode,
} from "./AnnotationAndEnvNode";

interface PlanObjectNodeProps {
  obj: PlanObject;
  scale: number;
  settings: ProjectSettings;
  isSelected: boolean;
  isLayerLocked: boolean;
  canSelectAndDrag: boolean;
  wallRenderGeometry?: WallRenderGeometry;
}

export const PlanObjectNode = memo(function PlanObjectNode({
  obj,
  scale,
  settings,
  isSelected,
  isLayerLocked,
  canSelectAndDrag,
  wallRenderGeometry,
}: PlanObjectNodeProps) {
  const dragStartRef = useRef<{
    id: string;
    x: number;
    y: number;
    rotation: number;
    hostWallId?: string | null;
    offsetFromWallCenter?: number;
    depth?: number;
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
    }
  };

  const handleDragStart = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    const editor = useEditorStore.getState();
    let activeSelection = editor.selectedIds;
    if (!activeSelection.includes(obj.id)) {
      activeSelection = [obj.id];
      editor.setSelectedIds(activeSelection);
    }

    const allObjects = useProjectStore.getState().project.objects;
    const selectedStartPositions = new Map<string, Point2D>();
    const selectedStartHostWallIds = new Map<string, string | null>();
    for (const id of activeSelection) {
      const target = allObjects.find((o) => o.id === id);
      if (target && !target.locked) {
        selectedStartPositions.set(id, { x: target.x, y: target.y });
        if (isOpeningObject(target)) selectedStartHostWallIds.set(id, target.hostWallId);
      }
    }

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
      selectedStartPositions,
      selectedStartHostWallIds,
    };
  };

  const handleDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    const startInfo = dragStartRef.current;
    if (!startInfo) return;

    const node = e.target;
    const rawPos = { x: node.x(), y: node.y() };
    const projectStore = useProjectStore.getState();
    const editorStore = useEditorStore.getState();
    const allObjects = projectStore.project.objects;
    const objectFloorId = obj.floorId ?? projectStore.project.activeFloorId;
    const floorObjects = allObjects.filter(
      (candidate) => (candidate.floorId ?? projectStore.project.activeFloorId) === objectFloorId
    );
    const excludeIds = new Set(startInfo.selectedStartPositions.keys());

    // Snap dragged node
    const preferHost = isOpeningObject(obj);
    const snapResult = computeSnap({
      rawPoint: rawPos,
      objects: floorObjects,
      settings,
      effectiveScale: scale,
      gridSizeMm: DRAG_SNAP_GRID_MM,
      excludeIds,
      preferWallHosting: preferHost,
    });

    node.x(snapResult.point.x);
    node.y(snapResult.point.y);
    editorStore.setSnapVisuals(
      snapResult.guides,
      snapResult.endpointHighlight ?? null,
      snapResult.kinds
    );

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
      patches.push({
        id: obj.id,
        patch: {
          x: snapResult.point.x,
          y: snapResult.point.y,
          hostWallId: null,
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

    projectStore.patchObjects(patches, false);
  };

  const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    const startInfo = dragStartRef.current;
    dragStartRef.current = null;
    useEditorStore.getState().setSnapVisuals([], null, []);
    if (!startInfo) return;

    const node = e.target;
    const precise = (value: number) => Math.round(value * 10000) / 10000;
    const endX = precise(node.x());
    const endY = precise(node.y());
    const dx = endX - startInfo.x;
    const dy = endY - startInfo.y;

    const allObjects = useProjectStore.getState().project.objects;
    const projectState = useProjectStore.getState().project;
    const objectFloorId = obj.floorId ?? projectState.activeFloorId;
    const floorObjects = allObjects.filter(
      (candidate) => (candidate.floorId ?? projectState.activeFloorId) === objectFloorId
    );

    if (isOpeningObject(obj) && startInfo.selectedStartPositions.size === 1) {
      const hostMatch = settings.snapWall
        ? findNearestHostWall({ x: endX, y: endY }, floorObjects, 260)
        : null;
      const updates: ObjectUpdateEntry[] = [
        {
          id: obj.id,
          before: {
            x: startInfo.x,
            y: startInfo.y,
            rotation: startInfo.rotation,
            hostWallId: startInfo.hostWallId ?? null,
            offsetFromWallCenter: startInfo.offsetFromWallCenter ?? 0,
            depth: startInfo.depth ?? obj.depth,
          },
          after: hostMatch
            ? {
                x: hostMatch.projected.x,
                y: hostMatch.projected.y,
                rotation: hostMatch.wall.rotation,
                hostWallId: hostMatch.wall.id,
                offsetFromWallCenter: hostMatch.offsetFromWallCenter,
                depth: hostMatch.wall.depth,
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
      const after: Partial<PlanObject> = {
        x: precise(initPt.x + dx),
        y: precise(initPt.y + dy),
      };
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
      useProjectStore.getState().patchObjects(
        updates.map((update) => ({ id: update.id, patch: update.before })),
        false
      );
      node.x(startInfo.x);
      node.y(startInfo.y);
      node.getLayer()?.batchDraw();
      toast.error(invalidStair.message);
      return;
    }

    // Restore original positions temporarily so executeCommand cleanly runs forward/backward
    useProjectStore.getState().patchObjects(
      updates.map((u) => ({ id: u.id, patch: u.before })),
      false
    );
    useHistoryStore
      .getState()
      .executeCommand(createUpdateObjectsCommand(updates, `Move ${obj.name}`));
  };


  return (
    <Group
      id={obj.id}
      name="plan-object"
      x={obj.x}
      y={obj.y}
      rotation={obj.rotation}
      draggable={draggable}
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
      {isRoomObject(obj) && (
        <RoomNode obj={obj} scale={scale} isSelected={isSelected} />
      )}
      {isStructureObject(obj) && (
        <StructureNode obj={obj} scale={scale} isSelected={isSelected} />
      )}
      {isOpeningObject(obj) && (
        <OpeningNode
          obj={obj}
          scale={scale}
          canvasBackground={settings.canvasBackground}
          isSelected={isSelected}
        />
      )}
      {isFurnitureObject(obj) && (
        <FurnitureNode obj={obj} scale={scale} isSelected={isSelected} />
      )}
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
