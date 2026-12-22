"use client";

import { mmRound } from "@/lib/geometry/precision";

import { useEffect, useMemo, useRef } from "react";
import type Konva from "konva";
import { Circle, Rect, Transformer } from "react-konva";
import { toast } from "sonner";
import {
  isExteriorObject,
  isSlabObject,
  isOpeningObject,
  isRoomObject,
  isWallObject,
  type PlanObject,
  type Point2D,
  type RoomObject,
  type WallObject,
} from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import { distanceBetween, normalizeAngleDeg, rotatePoint } from "@/lib/geometry/math";
import { getEffectiveScale } from "@/lib/geometry/viewport";
import {
  buildHostedOpeningUpdates,
  getWallEndpoints,
  wallGeometryFromEndpoints,
} from "@/lib/geometry/wall";
import { getWallArcMidpoint, getWallArcSagitta } from "@/lib/geometry/wallArc";
import { floorEdgeSagitta, getFloorCurve, getFloorEdgeHandles, reshapeFloorEdge } from "@/lib/geometry/floorCurve";
import { exteriorWorldOutline, exteriorOutlineFrame, roofLocalCutout } from "@/lib/geometry/exterior";
import { fenceWorldPath, fencePathFrame, validFencePath } from "@/lib/fences/geometry";
import { isPolygonContained, isSimplePolygon } from "@/lib/geometry/floorOpening";
import { polygonAreaMm2 } from "@/lib/geometry/math";
import { ENDPOINT_MERGE_TOLERANCE_MM, EXACT_WALL_ENDPOINT_TOLERANCE_MM } from "@/lib/geometry/wallJoins";
import { computeSnap, DRAG_SNAP_GRID_MM } from "@/lib/snapping/snapEngine";
import { resolveExistingStairPlacement } from "@/lib/floors/stairPlacement";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import { PlotResizeHandles } from "./PlotResizeHandles";
import {
  createUpdateObjectsCommand,
  type ObjectUpdateEntry,
} from "@/lib/commands/historyCommands";

export interface MarqueeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SelectionLayerProps {
  objectsLayerRef: React.RefObject<Konva.Layer | null>;
  selectedObjects: PlanObject[];
  allObjects: PlanObject[];
  settings: ProjectSettings;
  zoom: number;
  isSelectTool: boolean;
  marquee: MarqueeRect | null;
  previewCurve: (object: WallObject | RoomObject | null) => void;
  previewWallCorner: (preview: { wallId: string; patches: Map<string, Partial<PlanObject>> } | null) => void;
  displayedWall?: WallObject;
  validateFloorCurve: (before: RoomObject, after: RoomObject) => string | null;
}

interface ConnectedWallEntry {
  wallId: string;
  draggedEnd: "start" | "end";
  fixedAnchor: Point2D;
  before: { x: number; y: number; width: number; rotation: number };
}

export function SelectionLayer({
  objectsLayerRef,
  selectedObjects,
  allObjects,
  settings,
  zoom,
  isSelectTool,
  marquee,
  previewCurve,
  previewWallCorner,
  displayedWall,
  validateFloorCurve,
}: SelectionLayerProps) {
  const trRef = useRef<Konva.Transformer | null>(null);
  const curvePointerRef = useRef<Point2D | null>(null);
  const wallDragStartRef = useRef<{
    primaryWallId: string;
    connected: ConnectedWallEntry[];
    excludeIds: Set<string>;
    appliedPoint: Point2D;
  } | null>(null);

  const scale = getEffectiveScale(zoom);
  const layers = useProjectStore((s) => s.project.layers);
  const layerMap = useMemo(
    () => new Map(layers.map((l) => [l.id, l])),
    [layers]
  );

  const unlockedSelected = useMemo(
    () =>
      selectedObjects.filter(
        (obj) => !obj.locked && !layerMap.get(obj.layerId)?.locked
      ),
    [selectedObjects, layerMap]
  );

  const singleWall: WallObject | null =
    isSelectTool &&
    unlockedSelected.length === 1 &&
    isWallObject(unlockedSelected[0])
      ? unlockedSelected[0]
      : null;

  const singleFloor = isSelectTool && unlockedSelected.length === 1 &&
    isRoomObject(unlockedSelected[0]) && unlockedSelected[0].manualFloor
    ? unlockedSelected[0] : null;
  const resizingRoom = selectedObjects.length === 1 && isRoomObject(selectedObjects[0]) && !selectedObjects[0].manualFloor;
  // Slabs resize and rotate as one object; only roofs and terraces use vertex handles.
  const singleExterior = isSelectTool && unlockedSelected.length === 1 && isExteriorObject(unlockedSelected[0]) && !isSlabObject(unlockedSelected[0]) ? unlockedSelected[0] : null;
  const singleFence = isSelectTool && unlockedSelected.length === 1 && unlockedSelected[0].type === "fence" ? unlockedSelected[0] : null;
  const singlePlot = isSelectTool && selectedObjects.length === 1 && unlockedSelected[0]?.type === "plot"
    ? unlockedSelected[0] : null;
  const transformerTargets = useMemo(
    () =>
      isSelectTool && !singleWall && !singleExterior && !singleFence && !resizingRoom
        ? unlockedSelected.filter((o) => o.type !== "plot" && !("points" in o && o.points?.length))
        : [],
    [isSelectTool, singleWall, singleExterior, singleFence, resizingRoom, unlockedSelected]
  );

  useEffect(() => {
    const tr = trRef.current;
    const objLayer = objectsLayerRef.current;
    if (!tr || !objLayer) return;

    if (transformerTargets.length === 0) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }

    const nodes: Konva.Node[] = [];
    for (const obj of transformerTargets) {
      const node = objLayer.findOne(`#${obj.id}`);
      if (node) nodes.push(node);
    }
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  }, [objectsLayerRef, transformerTargets]);

  const handleWallEndpointStart = (
    wall: WallObject,
    draggingEnd: "start" | "end"
  ) => {
    const endpoints = getWallEndpoints(wall);
    const draggedPt = draggingEnd === "start" ? endpoints.start : endpoints.end;

    // Collect this wall plus any other unlocked walls connected at the same corner node
    const connected: ConnectedWallEntry[] = [];
    const excludeIds = new Set<string>();

    for (const candidate of allObjects) {
      if (!isWallObject(candidate)) continue;
      if (candidate.locked || layerMap.get(candidate.layerId)?.locked) continue;
      const ep = getWallEndpoints(candidate);
      const tolerance = wall.preciseWallEnds || candidate.preciseWallEnds
        ? EXACT_WALL_ENDPOINT_TOLERANCE_MM : ENDPOINT_MERGE_TOLERANCE_MM;
      if (
        candidate.id === wall.id
          ? draggingEnd === "start"
          : distanceBetween(ep.start, draggedPt) <= tolerance
      ) {
        connected.push({
          wallId: candidate.id,
          draggedEnd: "start",
          fixedAnchor: ep.end,
          before: {
            x: candidate.x,
            y: candidate.y,
            width: candidate.width,
            rotation: candidate.rotation,
          },
        });
        excludeIds.add(candidate.id);
      } else if (
        candidate.id === wall.id
          ? draggingEnd === "end"
          : distanceBetween(ep.end, draggedPt) <= tolerance
      ) {
        connected.push({
          wallId: candidate.id,
          draggedEnd: "end",
          fixedAnchor: ep.start,
          before: {
            x: candidate.x,
            y: candidate.y,
            width: candidate.width,
            rotation: candidate.rotation,
          },
        });
        excludeIds.add(candidate.id);
      }
    }

    wallDragStartRef.current = {
      primaryWallId: wall.id,
      connected,
      excludeIds,
      appliedPoint: draggedPt,
    };
  };

  const buildCornerPatches = (
    connected: ConnectedWallEntry[],
    movedPt: Point2D
  ): {
    wallPatches: Array<{ id: string; patch: Partial<WallObject> }>;
    openingPatches: Array<{ id: string; patch: Partial<PlanObject> }>;
  } => {
    const wallPatches: Array<{ id: string; patch: Partial<WallObject> }> = [];
    const openingPatches: Array<{ id: string; patch: Partial<PlanObject> }> = [];

    for (const entry of connected) {
      const startPt = entry.draggedEnd === "start" ? movedPt : entry.fixedAnchor;
      const endPt = entry.draggedEnd === "end" ? movedPt : entry.fixedAnchor;
      const nextGeom = wallGeometryFromEndpoints(startPt, endPt);
      const patch = {
        x: mmRound(nextGeom.x),
        y: mmRound(nextGeom.y),
        width: Math.max(80, mmRound(nextGeom.width)),
        rotation: nextGeom.rotation,
      };
      wallPatches.push({ id: entry.wallId, patch });

      const existing = allObjects.find((o) => o.id === entry.wallId);
      if (existing && isWallObject(existing)) {
        const hosted = buildHostedOpeningUpdates(
          { ...existing, ...patch },
          allObjects
        );
        for (const hp of hosted) {
          openingPatches.push({ id: hp.id, patch: hp.after });
        }
      }
    }

    return { wallPatches, openingPatches };
  };

  const handleWallEndpointMove = (
    e: Konva.KonvaEventObject<DragEvent>,
    wall: WallObject
  ) => {
    const info = wallDragStartRef.current;
    if (!info || info.primaryWallId !== wall.id) return;

    const rawPt = { x: e.target.x(), y: e.target.y() };
    const acceptsWallTarget = (point: Point2D) =>
      info.connected.every(({ fixedAnchor }) => distanceBetween(fixedAnchor, point) >= 80);
    const snap = computeSnap({
      rawPoint: rawPt,
      objects: allObjects,
      settings,
      effectiveScale: scale,
      gridSizeMm: DRAG_SNAP_GRID_MM,
      excludeIds: info.excludeIds,
      wallEndpointCapture: true,
      acceptsWallTarget,
    });

    if (!acceptsWallTarget(snap.point)) {
      e.target.position(info.appliedPoint);
      useEditorStore.getState().setSnapVisuals([], null, []);
      return;
    }
    info.appliedPoint = snap.point;
    e.target.position(info.appliedPoint);
    useEditorStore
      .getState()
      .setSnapVisuals(snap.guides, snap.endpointHighlight ?? null, snap.kinds);

    const { wallPatches, openingPatches } = buildCornerPatches(
      info.connected,
      snap.point
    );

    // The sprite, joins, floor outline and other handles use this one render
    // snapshot. Do not persist geometry during an in-progress drag.
    previewWallCorner({
      wallId: info.primaryWallId,
      patches: new Map([...wallPatches, ...openingPatches].map(({ id, patch }) => [id, patch])),
    });
  };

  const handleWallEndpointEnd = (
    e: Konva.KonvaEventObject<DragEvent>,
    wall: WallObject
  ) => {
    const info = wallDragStartRef.current;
    wallDragStartRef.current = null;
    previewWallCorner(null);
    useEditorStore.getState().setSnapVisuals([], null, []);
    if (!info || info.primaryWallId !== wall.id) return;

    const { wallPatches } = buildCornerPatches(info.connected, info.appliedPoint);

    const updates: ObjectUpdateEntry[] = info.connected.map((entry) => {
      const target = wallPatches.find((p) => p.id === entry.wallId)!;
      return {
        id: entry.wallId,
        before: entry.before,
        after: target.patch,
      };
    });

    const cmd = createUpdateObjectsCommand(updates,
      info.connected.length > 1 ? "Move wall corner" : `Resize ${wall.name}`);
    useHistoryStore.getState().executeCommand({ ...cmd, coalesceKey: undefined });
    const saved = useProjectStore.getState().project.objects.find((object) => object.id === wall.id);
    const primary = info.connected.find(({ wallId }) => wallId === wall.id);
    if (saved && isWallObject(saved) && primary) {
      e.target.position(getWallEndpoints(saved)[primary.draggedEnd]);
      e.target.getLayer()?.batchDraw();
    }
  };

  const handleSelectionTransformEnd = () => {
    const nodes = trRef.current?.nodes() ?? [];
    const currentObjects = useProjectStore.getState().project.objects;
    const updates: ObjectUpdateEntry[] = [];
    const precise = (value: number) => mmRound(value);
    for (const node of nodes) {
      const obj = currentObjects.find((candidate) => candidate.id === node.id());
      if (!obj) continue;
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scaleX(1);
      node.scaleY(1);
      updates.push({
        id: obj.id,
        before: {
          x: obj.x,
          y: obj.y,
          width: obj.width,
          depth: obj.depth,
          rotation: obj.rotation,
          ...(obj.type === "stairs" && obj.stairShape === "spiral"
            ? { spiralOuterRadiusMm: obj.spiralOuterRadiusMm ?? Math.min(obj.width, obj.depth) / 2 }
            : {}),
        },
        after: {
          x: precise(node.x()),
          y: precise(node.y()),
          width: Math.max(isSlabObject(obj) ? 200 : 40, precise(obj.width * scaleX)),
          depth: Math.max(isSlabObject(obj) ? 200 : 20, precise(obj.depth * scaleY)),
          rotation: precise(normalizeAngleDeg(node.rotation())),
          ...(obj.type === "stairs" && obj.stairShape === "spiral"
            ? {
                spiralOuterRadiusMm: precise((obj.spiralOuterRadiusMm ?? Math.min(obj.width, obj.depth) / 2) * Math.min(Math.abs(scaleX), Math.abs(scaleY))),
                spiralInnerRadiusMm: precise((obj.spiralInnerRadiusMm ?? 115) * Math.min(Math.abs(scaleX), Math.abs(scaleY))),
                centralPoleRadiusMm: precise((obj.centralPoleRadiusMm ?? 80) * Math.min(Math.abs(scaleX), Math.abs(scaleY))),
              }
            : {}),
        },
      });
    }
    if (updates.length > 0) {
      const project = useProjectStore.getState().project;
      const invalidStair = updates.flatMap((update) => {
        const original = currentObjects.find((candidate) => candidate.id === update.id);
        if (original?.type !== "stairs") return [];
        const stair = { ...original, ...update.after } as typeof original;
        if (stair.openingAuto === false) return [];
        const placement = resolveExistingStairPlacement(
          stair,
          currentObjects,
          project.floors,
          project.activeFloorId,
          project.layers
        );
        return placement.openingWithinSlab ? [] : [{
          id: stair.id,
          message: placement.warnings.find((warning) => warning.includes("Opening extends beyond")) ??
            "Keep the stair opening inside the connected floor slab.",
        }];
      })[0];

      if (invalidStair) {
        for (const node of nodes) {
          const original = currentObjects.find((candidate) => candidate.id === node.id());
          if (original) {
            node.x(original.x);
            node.y(original.y);
            node.rotation(original.rotation);
          }
          node.scaleX(1);
          node.scaleY(1);
        }
        trRef.current?.getLayer()?.batchDraw();
        toast.error(invalidStair.message);
        return;
      }

      useHistoryStore.getState().executeCommand(
        createUpdateObjectsCommand(updates, updates.length > 1 ? "Transform selection" : "Transform object")
      );
    }
  };

  const drawnWall = displayedWall?.id === singleWall?.id ? displayedWall : singleWall;
  const wallEndpoints = drawnWall ? getWallEndpoints(drawnWall) : null;
  const handleRadius = 5.5 / scale;
  const diamondSize = 9 / scale;
  const straightenToleranceMm = Math.min(40, 2.5 / scale);
  const wallCanCurve = !!singleWall && !useProjectStore.getState().project.objects.some(
    (object) => isOpeningObject(object) && object.hostWallId === singleWall.id
  );

  const renderCurveHandle = (
    key: string,
    point: Point2D,
    move: ((point: Point2D) => Point2D) | null,
    commit?: (point: Point2D) => Point2D,
  ) => <Rect
    key={key}
    name="curve-handle"
    x={point.x}
    y={point.y}
    width={diamondSize}
    height={diamondSize}
    offsetX={diamondSize / 2}
    offsetY={diamondSize / 2}
    rotation={45}
    fill="#FFFFFF"
    stroke={move ? "#2563EB" : "#94A3B8"}
    strokeWidth={1.6 / scale}
    hitStrokeWidth={7 / scale}
    draggable={Boolean(move)}
    listening={Boolean(move)}
    onMouseDown={(e) => {
      if (e.evt.button === 0 && !e.evt.altKey && !e.evt.ctrlKey &&
        !useEditorStore.getState().isSpacePressed) e.cancelBubble = true;
    }}
    onDragStart={(e) => {
      const event = e.evt as MouseEvent | TouchEvent;
      if ("buttons" in event && (!(event.buttons & 1) || event.altKey || event.ctrlKey ||
        useEditorStore.getState().isSpacePressed)) e.target.stopDrag();
      e.cancelBubble = true;
    }}
    onMouseEnter={(e) => {
      const stage = e.target.getStage();
      if (stage) stage.container().style.cursor = "grab";
    }}
    onMouseLeave={(e) => {
      const stage = e.target.getStage();
      if (stage) stage.container().style.cursor = "";
    }}
    onDragMove={(e) => {
      if (!move) return;
      e.cancelBubble = true;
      curvePointerRef.current = e.target.position();
      e.target.position(move(curvePointerRef.current));
    }}
    onDragEnd={(e) => {
      e.cancelBubble = true;
      const stage = e.target.getStage();
      if (stage) stage.container().style.cursor = "";
      previewCurve(null);
      const position = curvePointerRef.current;
      curvePointerRef.current = null;
      e.target.position(position && commit ? commit(position) : point);
      e.target.getLayer()?.batchDraw();
    }}
  />;

  const applyWallCurve = (wall: WallObject, point: Point2D, commit = false): Point2D => {
    const raw = getWallArcSagitta(wall, point);
    const arcSagittaMm = Math.abs(raw) <= straightenToleranceMm ? 0 : raw;
    const updated = { ...wall, arcSagittaMm };
    if (!commit) {
      previewCurve(updated);
    } else if (arcSagittaMm !== (wall.arcSagittaMm ?? 0)) {
      const hosted = useProjectStore.getState().project.objects.some(
        (object) => isOpeningObject(object) && object.hostWallId === wall.id
      );
      if (hosted) return getWallArcMidpoint(wall);
      const cmd = createUpdateObjectsCommand([{
        id: wall.id, before: { arcSagittaMm: wall.arcSagittaMm }, after: { arcSagittaMm },
      }], "Curve wall");
      // Each completed drag should have its own Undo step.
      useHistoryStore.getState().executeCommand({ ...cmd, coalesceKey: undefined });
      const saved = useProjectStore.getState().project.objects.find((object) => object.id === wall.id);
      return getWallArcMidpoint(saved && isWallObject(saved) ? saved : wall);
    }
    return getWallArcMidpoint(updated);
  };

  const applyFloorCurve = (room: RoomObject, index: number, point: Point2D, commit = false): Point2D => {
    const arc = floorEdgeSagitta(room, index, point, straightenToleranceMm);
    const oldArc = getFloorCurve(room).edgeSagittasMm[index] ?? 0;
    const originalHandle = getFloorEdgeHandles(room)[index];
    if (arc === oldArc) {
      if (!commit) previewCurve(null);
      return originalHandle;
    }
    const after = reshapeFloorEdge(room, index, arc);
    if (!after) {
      if (!commit) previewCurve(null);
      else toast.error("Keep the curved floor edge from crossing its outline.");
      return originalHandle;
    }
    const updated = { ...room, ...after };
    if (!commit) {
      previewCurve(updated);
    } else {
      const error = validateFloorCurve(room, updated);
      if (error) {
        toast.error(error);
        return originalHandle;
      }
      const cmd = createUpdateObjectsCommand([{
        id: room.id,
        before: {
          x: room.x, y: room.y, width: room.width, depth: room.depth,
          polygonPoints: room.polygonPoints, floorCurve: room.floorCurve,
        },
        after,
      }], "Curve floor edge");
      useHistoryStore.getState().executeCommand({ ...cmd, coalesceKey: undefined });
    }
    return getFloorEdgeHandles(updated)[index];
  };

  return (
    <>
      <Transformer
        name="planner-selection-transformer"
        ref={trRef}
        rotateEnabled={true}
        resizeEnabled={!transformerTargets.some((object) => object.type === "room" && object.floorCurve)}
        keepRatio={false}
        flipEnabled={!transformerTargets.some(isSlabObject)}
        anchorSize={7}
        borderStroke="#2563EB"
        borderStrokeWidth={1.25}
        anchorStroke="#2563EB"
        anchorFill="#FFFFFF"
        rotationSnaps={[0, 45, 90, 135, 180, -45, -90, -135]}
        rotationSnapTolerance={5}
        onTransformEnd={handleSelectionTransformEnd}
      />

      {singlePlot && <PlotResizeHandles plot={singlePlot} scale={scale} />}

      {singleFence && fenceWorldPath(singleFence).map((point, index) => <Circle
        key={`${singleFence.id}:${index}`} x={point.x} y={point.y} radius={5.5 / scale}
        fill="#ffffff" stroke="#2563eb" strokeWidth={1.5 / scale} draggable
        onMouseDown={(e) => { e.cancelBubble = true; }}
        onDragEnd={(e) => {
          const snap = computeSnap({ rawPoint: { x: e.target.x(), y: e.target.y() }, objects: allObjects, settings, effectiveScale: scale, excludeIds: new Set([singleFence.id]) });
          const points = fenceWorldPath(singleFence).map((p, i) => i === index ? snap.point : p);
          if (!validFencePath(points, singleFence.closed)) { e.target.position(point); toast.error("Fence segments must be between 0.1 and 200 m."); return; }
          const before = { x: singleFence.x, y: singleFence.y, width: singleFence.width, depth: singleFence.depth, rotation: singleFence.rotation, path: singleFence.path, flippedX: singleFence.flippedX, flippedY: singleFence.flippedY };
          useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{ id: singleFence.id, before, after: fencePathFrame(points) }], "Reshape fence"));
        }}
      />)}

      {singleExterior && exteriorWorldOutline(singleExterior).map((point, index) => <Circle
        key={`${singleExterior.id}:${index}`} x={point.x} y={point.y} radius={5.5 / scale}
        fill="#ffffff" stroke="#2563eb" strokeWidth={1.5 / scale} draggable
        onMouseDown={(e) => { e.cancelBubble = true; }}
        onDragEnd={(e) => {
          const snap = computeSnap({ rawPoint: { x: e.target.x(), y: e.target.y() }, objects: allObjects, settings, effectiveScale: scale, excludeIds: new Set([singleExterior.id]) });
          const points = exteriorWorldOutline(singleExterior).map((p, i) => i === index ? snap.point : p);
          if (!isSimplePolygon(points) || polygonAreaMm2(points) < 40000) {
            e.target.position(point); toast.error("Keep the outline simple and at least 0.04 m²."); return;
          }
          const frame = exteriorOutlineFrame(points);
          const before = { x: singleExterior.x, y: singleExterior.y, width: singleExterior.width, depth: singleExterior.depth, rotation: singleExterior.rotation, outline: singleExterior.outline, flippedX: singleExterior.flippedX, flippedY: singleExterior.flippedY };
          const oldCutout = singleExterior.type === "roof" ? singleExterior.cutout : undefined;
          if (singleExterior.type === "roof" && oldCutout) {
            const worldCutout = roofLocalCutout(singleExterior).map(p => rotatePoint(
              { x: p.x + singleExterior.x, y: p.y + singleExterior.y }, singleExterior.rotation, singleExterior,
            ));
            if (!isPolygonContained(worldCutout, points)) {
              e.target.position(point); toast.error("Keep the roof outline outside its dormer opening."); return;
            }
            const cutout = worldCutout.map(p=>({ x:(p.x-frame.x)/frame.width, y:(p.y-frame.y)/frame.depth }));
            useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{
              id: singleExterior.id, before: { ...before, cutout: oldCutout }, after: { ...frame, cutout },
            }], `Reshape ${singleExterior.name}`));
            return;
          }
          useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{ id: singleExterior.id, before, after: frame }], `Reshape ${singleExterior.name}`));
        }}
      />)}

      {singleWall && wallEndpoints && (
        <>
          {renderCurveHandle(
            `wall-curve:${singleWall.id}`,
            getWallArcMidpoint(drawnWall ?? singleWall),
            wallCanCurve ? (point) => applyWallCurve(singleWall, point) : null,
            (point) => applyWallCurve(singleWall, point, true),
          )}
          <Circle
            x={wallEndpoints.start.x}
            y={wallEndpoints.start.y}
            radius={handleRadius}
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth={1.75 / scale}
            draggable
            onMouseDown={(e) => {
              if (e.evt.button === 0 && !e.evt.altKey && !e.evt.ctrlKey &&
                !useEditorStore.getState().isSpacePressed) e.cancelBubble = true;
            }}
            onDragStart={(e) => {
              e.cancelBubble = true;
              const event = e.evt as MouseEvent | TouchEvent;
              if ("buttons" in event && (!(event.buttons & 1) || event.altKey || event.ctrlKey ||
                useEditorStore.getState().isSpacePressed)) {
                e.target.stopDrag();
                return;
              }
              handleWallEndpointStart(singleWall, "start");
            }}
            onDragMove={(e) => handleWallEndpointMove(e, singleWall)}
            onDragEnd={(e) => handleWallEndpointEnd(e, singleWall)}
          />
          <Circle
            x={wallEndpoints.end.x}
            y={wallEndpoints.end.y}
            radius={handleRadius}
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth={1.75 / scale}
            draggable
            onMouseDown={(e) => {
              if (e.evt.button === 0 && !e.evt.altKey && !e.evt.ctrlKey &&
                !useEditorStore.getState().isSpacePressed) e.cancelBubble = true;
            }}
            onDragStart={(e) => {
              e.cancelBubble = true;
              const event = e.evt as MouseEvent | TouchEvent;
              if ("buttons" in event && (!(event.buttons & 1) || event.altKey || event.ctrlKey ||
                useEditorStore.getState().isSpacePressed)) {
                e.target.stopDrag();
                return;
              }
              handleWallEndpointStart(singleWall, "end");
            }}
            onDragMove={(e) => handleWallEndpointMove(e, singleWall)}
            onDragEnd={(e) => handleWallEndpointEnd(e, singleWall)}
          />
        </>
      )}

      {singleFloor && getFloorEdgeHandles(singleFloor).map((point, index) => {
        const { vertices } = getFloorCurve(singleFloor);
        const length = distanceBetween(vertices[index], vertices[(index + 1) % vertices.length]);
        if (length * scale < 18) return null;
        return renderCurveHandle(
          `floor-curve:${singleFloor.id}:${index}`, point,
          (pointer) => applyFloorCurve(singleFloor, index, pointer),
          (pointer) => applyFloorCurve(singleFloor, index, pointer, true),
        );
      })}

      {marquee && (
        <Rect
          x={marquee.x}
          y={marquee.y}
          width={marquee.width}
          height={marquee.height}
          fill="#3B82F6"
          opacity={0.12}
          stroke="#2563EB"
          strokeWidth={1 / scale}
          dash={[4 / scale, 3 / scale]}
          listening={false}
        />
      )}
    </>
  );
}
