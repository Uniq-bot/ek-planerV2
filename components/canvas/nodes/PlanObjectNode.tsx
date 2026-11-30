"use client";

import { useRef } from "react";
import type Konva from "konva";
import { Group } from "react-konva";
import {
  isElectricalObject,
  isFurnitureObject,
  isLandscapeObject,
  isMeasurementObject,
  isOpeningObject,
  isRoomObject,
  isStructureObject,
  isWallObject,
  type PlanObject,
  type Point2D,
} from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import type { WallRenderGeometry } from "@/lib/geometry/wallJoins";
import { normalizeAngleDeg } from "@/lib/geometry/math";
import { findNearestHostWall, buildHostedOpeningUpdates } from "@/lib/geometry/wall";
import { computeSnap } from "@/lib/snapping/snapEngine";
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

export function PlanObjectNode({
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
  } | null>(null);

  const isLocked = obj.locked || isLayerLocked;
  const draggable = canSelectAndDrag && !isLocked;

  const handleClick = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!canSelectAndDrag) return;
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
    for (const id of activeSelection) {
      const target = allObjects.find((o) => o.id === id);
      if (target && !target.locked) {
        selectedStartPositions.set(id, { x: target.x, y: target.y });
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
    const excludeIds = new Set(startInfo.selectedStartPositions.keys());

    // Snap dragged node
    const preferHost = isOpeningObject(obj);
    const snapResult = computeSnap({
      rawPoint: rawPos,
      objects: allObjects,
      settings,
      effectiveScale: scale,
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
    if (isOpeningObject(obj) && snapResult.hostWall) {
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
    } else if (isOpeningObject(obj)) {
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
    const endX = Math.round(node.x());
    const endY = Math.round(node.y());
    const dx = endX - startInfo.x;
    const dy = endY - startInfo.y;

    const allObjects = useProjectStore.getState().project.objects;

    if (isOpeningObject(obj)) {
      const hostMatch = settings.snapWall
        ? findNearestHostWall({ x: endX, y: endY }, allObjects, 260)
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

    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;

    const updates: ObjectUpdateEntry[] = [];
    for (const [id, initPt] of startInfo.selectedStartPositions.entries()) {
      updates.push({
        id,
        before: { x: initPt.x, y: initPt.y },
        after: { x: Math.round(initPt.x + dx), y: Math.round(initPt.y + dy) },
      });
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

  const handleTransformEnd = (e: Konva.KonvaEventObject<Event>) => {
    const node = e.target;
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    const nextX = Math.round(node.x());
    const nextY = Math.round(node.y());
    const nextRotation = Number(normalizeAngleDeg(node.rotation()).toFixed(2));

    const nextWidth = Math.max(40, Math.round(obj.width * scaleX));
    const nextDepth = Math.max(20, Math.round(obj.depth * scaleY));

    node.scaleX(1);
    node.scaleY(1);

    const updates: ObjectUpdateEntry[] = [
      {
        id: obj.id,
        before: {
          x: obj.x,
          y: obj.y,
          width: obj.width,
          depth: obj.depth,
          rotation: obj.rotation,
        },
        after: {
          x: nextX,
          y: nextY,
          width: nextWidth,
          depth: nextDepth,
          rotation: nextRotation,
        },
      },
    ];

    useHistoryStore
      .getState()
      .executeCommand(
        createUpdateObjectsCommand(updates, `Transform ${obj.name}`)
      );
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
      onTransformEnd={handleTransformEnd}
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
}
