"use client";

import { useEffect, useMemo, useRef } from "react";
import type Konva from "konva";
import { Circle, Layer, Rect, Transformer } from "react-konva";
import {
  isWallObject,
  type PlanObject,
  type Point2D,
  type WallObject,
} from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import { distanceBetween } from "@/lib/geometry/math";
import { getEffectiveScale } from "@/lib/geometry/viewport";
import {
  buildHostedOpeningUpdates,
  getWallEndpoints,
  wallGeometryFromEndpoints,
} from "@/lib/geometry/wall";
import { ENDPOINT_MERGE_TOLERANCE_MM } from "@/lib/geometry/wallJoins";
import { computeSnap } from "@/lib/snapping/snapEngine";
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

  const transformerTargets = useMemo(
    () =>
      isSelectTool && !singleWall
        ? unlockedSelected.filter((o) => !("points" in o && o.points?.length))
        : [],
    [isSelectTool, singleWall, unlockedSelected]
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
        x: Math.round(nextGeom.x),
        y: Math.round(nextGeom.y),
        width: Math.max(80, Math.round(nextGeom.width)),
        rotation: Number(nextGeom.rotation.toFixed(2)),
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
      />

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
