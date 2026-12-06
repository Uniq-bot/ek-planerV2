"use client";

import { mmRound } from "@/lib/geometry/precision";

import { useEffect, useMemo, useRef } from "react";
import type Konva from "konva";
import { Circle, Layer, Rect, Transformer } from "react-konva";
import { toast } from "sonner";
import {
  isExteriorObject,
  isWallObject,
  type PlanObject,
  type Point2D,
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
import { exteriorWorldOutline, exteriorOutlineFrame, roofLocalCutout } from "@/lib/geometry/exterior";
import { fenceWorldPath, fencePathFrame, validFencePath } from "@/lib/fences/geometry";
import { isPolygonContained, isSimplePolygon } from "@/lib/geometry/floorOpening";
import { polygonAreaMm2 } from "@/lib/geometry/math";
import { ENDPOINT_MERGE_TOLERANCE_MM } from "@/lib/geometry/wallJoins";
import { computeSnap, DRAG_SNAP_GRID_MM } from "@/lib/snapping/snapEngine";
import { resolveExistingStairPlacement } from "@/lib/floors/stairPlacement";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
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
}: SelectionLayerProps) {
  const trRef = useRef<Konva.Transformer | null>(null);
  const wallDragStartRef = useRef<{
    primaryWallId: string;
    connected: ConnectedWallEntry[];
    excludeIds: Set<string>;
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

  const singleExterior = isSelectTool && unlockedSelected.length === 1 && isExteriorObject(unlockedSelected[0]) ? unlockedSelected[0] : null;
  const singleFence = isSelectTool && unlockedSelected.length === 1 && unlockedSelected[0].type === "fence" ? unlockedSelected[0] : null;
  const transformerTargets = useMemo(
    () =>
      isSelectTool && !singleWall && !singleExterior && !singleFence
        ? unlockedSelected.filter((o) => !("points" in o && o.points?.length))
        : [],
    [isSelectTool, singleWall, singleExterior, singleFence, unlockedSelected]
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
      if (
        candidate.id === wall.id
          ? draggingEnd === "start"
          : distanceBetween(ep.start, draggedPt) <= ENDPOINT_MERGE_TOLERANCE_MM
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
          : distanceBetween(ep.end, draggedPt) <= ENDPOINT_MERGE_TOLERANCE_MM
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
    const snap = computeSnap({
      rawPoint: rawPt,
      objects: allObjects,
      settings,
      effectiveScale: scale,
      gridSizeMm: DRAG_SNAP_GRID_MM,
      excludeIds: info.excludeIds,
      extraPoints: info.connected.map((c) => c.fixedAnchor),
    });

    e.target.x(snap.point.x);
    e.target.y(snap.point.y);
    useEditorStore
      .getState()
      .setSnapVisuals(snap.guides, snap.endpointHighlight ?? null, snap.kinds);

    const { wallPatches, openingPatches } = buildCornerPatches(
      info.connected,
      snap.point
    );

    useProjectStore
      .getState()
      .patchObjects([...wallPatches, ...openingPatches], false);
  };

  const handleWallEndpointEnd = (
    e: Konva.KonvaEventObject<DragEvent>,
    wall: WallObject
  ) => {
    const info = wallDragStartRef.current;
    wallDragStartRef.current = null;
    useEditorStore.getState().setSnapVisuals([], null, []);
    if (!info || info.primaryWallId !== wall.id) return;

    const movedPt = { x: e.target.x(), y: e.target.y() };
    const { wallPatches } = buildCornerPatches(info.connected, movedPt);

    // Restore original wall poses briefly so executeCommand captures exact before/after
    useProjectStore.getState().patchObjects(
      info.connected.map((c) => ({ id: c.wallId, patch: c.before })),
      false
    );

    const updates: ObjectUpdateEntry[] = info.connected.map((entry) => {
      const target = wallPatches.find((p) => p.id === entry.wallId)!;
      return {
        id: entry.wallId,
        before: entry.before,
        after: target.patch,
      };
    });

    useHistoryStore
      .getState()
      .executeCommand(
        createUpdateObjectsCommand(
          updates,
          info.connected.length > 1 ? "Bend wall corner" : `Resize ${wall.name}`
        )
      );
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
          width: Math.max(40, precise(obj.width * scaleX)),
          depth: Math.max(20, precise(obj.depth * scaleY)),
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

  const wallEndpoints = singleWall ? getWallEndpoints(singleWall) : null;
  const handleRadius = 5.5 / scale;
  const diamondSize = 8 / scale;

  return (
    <Layer>
      <Transformer
        ref={trRef}
        rotateEnabled={true}
        keepRatio={false}
        anchorSize={7}
        borderStroke="#2563EB"
        borderStrokeWidth={1.25}
        anchorStroke="#2563EB"
        anchorFill="#FFFFFF"
        rotationSnaps={[0, 45, 90, 135, 180, -45, -90, -135]}
        rotationSnapTolerance={5}
        onTransformEnd={handleSelectionTransformEnd}
      />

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
          {/* Center diamond indicator matching architectural editor */}
          <Rect
            x={singleWall.x}
            y={singleWall.y}
            width={diamondSize}
            height={diamondSize}
            offsetX={diamondSize / 2}
            offsetY={diamondSize / 2}
            rotation={45}
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth={1.6 / scale}
            listening={false}
          />
          <Circle
            x={wallEndpoints.start.x}
            y={wallEndpoints.start.y}
            radius={handleRadius}
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth={1.75 / scale}
            draggable
            onDragStart={() => handleWallEndpointStart(singleWall, "start")}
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
            onDragStart={() => handleWallEndpointStart(singleWall, "end")}
            onDragMove={(e) => handleWallEndpointMove(e, singleWall)}
            onDragEnd={(e) => handleWallEndpointEnd(e, singleWall)}
          />
        </>
      )}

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
    </Layer>
  );
}
