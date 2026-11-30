"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import { Layer, Stage } from "react-konva";
import { toast } from "sonner";
import {
  isRoomObject,
  isWallObject,
  type PlanObject,
  type Point2D,
} from "@/types/objects";
import { getToolDefinition } from "@/types/tools";
import {
  distanceBetween,
  getObjectBoundingBox,
  snapAngle45,
} from "@/lib/geometry/math";
import {
  computeWallTopology,
  ENDPOINT_MERGE_TOLERANCE_MM,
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
  createRoomWithWalls,
  createStampObject,
  createStructureBox,
  createStructureTwoPoint,
  createWallFromEndpoints,
} from "@/lib/geometry/objectFactory";
import { unitToMm } from "@/lib/measurements/units";
import { computeSnap } from "@/lib/snapping/snapEngine";
import { createAddObjectsCommand } from "@/lib/commands/historyCommands";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import { Grid } from "./Grid";
import { SnapGuides } from "./SnapGuides";
import { PlanObjectNode } from "./nodes/PlanObjectNode";
import { SelectionLayer, type MarqueeRect } from "./SelectionLayer";
import {
  DrawingPreviewLayer,
  type DrawingDraftState,
} from "./DrawingPreviewLayer";
import {
  AutoLoopsFloorLayer,
  WallLoopsAndDimsLayer,
} from "./WallLoopsAndDimsLayer";

export function DrawingCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const objectsLayerRef = useRef<Konva.Layer | null>(null);

  const panDragRef = useRef<{
    startScreen: Point2D;
    startPan: Point2D;
  } | null>(null);
  const altZoomDragRef = useRef<{
    anchorScreen: Point2D;
    startScreenY: number;
    startZoom: number;
    startPan: Point2D;
  } | null>(null);
  const marqueeStartRef = useRef<Point2D | null>(null);
  const initialFitDoneRef = useRef(false);

  const [draft, setDraft] = useState<DrawingDraftState | null>(null);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);

  const project = useProjectStore((s) => s.project);
  const hydrated = useProjectStore((s) => s.hydrated);
  const activeTool = useEditorStore((s) => s.activeTool);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const viewportSize = useEditorStore((s) => s.viewportSize);
  const isSpacePressed = useEditorStore((s) => s.isSpacePressed);
  const isCtrlPressed = useEditorStore((s) => s.isCtrlPressed);
  const isAltPressed = useEditorStore((s) => s.isAltPressed);
  const isPanning = useEditorStore((s) => s.isPanning);
  const isAltZooming = useEditorStore((s) => s.isAltZooming);

  const effectiveScale = getEffectiveScale(zoom);
  const toolDef = getToolDefinition(activeTool);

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
  const activeMarquee = activeTool === "select" ? marquee : null;

  const finishPolylineDraft = useCallback(
    (points: Point2D[], tool: DrawingDraftState["tool"]) => {
      if (points.length < 2) {
        setDraft(null);
        return;
      }
      let newObj: PlanObject | null = null;
      if (tool === "area-measurement" && points.length >= 3) {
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
      }
      setDraft(null);
    },
    []
  );

  // Keyboard listener for cancelling active draft or typing exact numeric length while drawing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
              created = createWallFromEndpoints(start, end, project.settings);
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
              useHistoryStore
                .getState()
                .executeCommand(
                  createAddObjectsCommand([created], `Draw ${created.name}`)
                );
              if (activeDraft.tool === "wall") {
                const isClosing =
                  activeDraft.points.length >= 3 &&
                  distanceBetween(end, activeDraft.points[0]) <=
                    ENDPOINT_MERGE_TOLERANCE_MM;
                if (isClosing) {
                  setDraft(null);
                  toast.success("Wall loop closed — room area detected");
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
    finishPolylineDraft,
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
    const sel = new Set(selectedIds);
    return [...project.objects]
      .filter((obj) => {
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
        return Number(sel.has(a.id)) - Number(sel.has(b.id));
      });
  }, [project.objects, layerMap, selectedIds]);

  const selectedObjects = useMemo(() => {
    const sel = new Set(selectedIds);
    return visibleObjects.filter((o) => sel.has(o.id));
  }, [visibleObjects, selectedIds]);

  const visibleWalls = useMemo(
    () => visibleObjects.filter(isWallObject),
    [visibleObjects]
  );

  const visibleRooms = useMemo(
    () => visibleObjects.filter(isRoomObject),
    [visibleObjects]
  );

  const wallTopology = useMemo(
    () => computeWallTopology(visibleWalls),
    [visibleWalls]
  );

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
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const step = e.evt.altKey ? 1.16 : 1.12;
    const factor = e.evt.deltaY < 0 ? step : 1 / step;
    const next = zoomAroundScreenPoint(pan, zoom, zoom * factor, pointer);
    useEditorStore.getState().setZoomAndPan(next.zoom, next.pan);
  };

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const coords = getPointerScreenAndWorld();
    if (!coords) return;

    // Alt hold + drag: interactive zoom in/out around initial pointer
    const altHeld = isAltPressed || (e.evt.altKey && !e.evt.shiftKey && !e.evt.ctrlKey);
    if (altHeld && e.evt.button === 0) {
      e.evt.preventDefault();
      altZoomDragRef.current = {
        anchorScreen: coords.screen,
        startScreenY: coords.screen.y,
        startZoom: zoom,
        startPan: { ...pan },
      };
      useEditorStore.getState().setIsAltZooming(true);
      return;
    }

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
      setDraft(null);
      useEditorStore.getState().setSnapVisuals([], null, []);
      return;
    }

    if (e.evt.button !== 0) return;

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

    // Snap pointer for drawing tools
    const isOpeningTool =
      activeTool === "door" ||
      activeTool === "window" ||
      activeTool === "sliding-door" ||
      activeTool === "opening";

    const snap = computeSnap({
      rawPoint: coords.rawWorld,
      objects: project.objects,
      settings: project.settings,
      effectiveScale,
      preferWallHosting: isOpeningTool,
      extraPoints: activeDraft?.points ?? [],
    });

    let targetPt = snap.point;
    if (
      e.evt.shiftKey &&
      activeDraft &&
      activeDraft.points.length > 0 &&
      toolDef.interaction === "two-point"
    ) {
      targetPt = snapAngle45(activeDraft.points[activeDraft.points.length - 1], targetPt);
    }

    // Stamp placement (single click)
    if (toolDef.interaction === "stamp") {
      const newObj = createStampObject(
        activeTool,
        targetPt,
        project.settings,
        snap.hostWall
          ? {
              wallId: snap.hostWall.wall.id,
              offsetFromWallCenter: snap.hostWall.offsetFromWallCenter,
              rotation: snap.hostWall.rotation,
              depth: snap.hostWall.depth,
            }
          : undefined
      );
      if (newObj) {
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
          created = createWallFromEndpoints(start, targetPt, project.settings);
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
          useHistoryStore
            .getState()
            .executeCommand(
              createAddObjectsCommand([created], `Add ${created.name}`)
            );
          if (activeTool === "wall") {
            const isClosingChain =
              activeDraft.points.length >= 3 &&
              distanceBetween(targetPt, activeDraft.points[0]) <=
                ENDPOINT_MERGE_TOLERANCE_MM;
            if (isClosingChain) {
              setDraft(null);
              toast.success("Wall loop closed — room area detected");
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

    // Box tools (Room, Rectangle, Stairs)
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
        if (
          Math.abs(targetPt.x - start.x) < 60 ||
          Math.abs(targetPt.y - start.y) < 60
        ) {
          return;
        }
        if (activeTool === "room") {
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
              createAddObjectsCommand(created, `Create Room ${roomCount}`)
            );
          useEditorStore.getState().setSelectedIds([created[0].id]);
        } else if (activeTool === "rectangle" || activeTool === "stairs") {
          const created = createStructureBox(activeTool, start, targetPt);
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

    // Handle Alt + drag zoom
    if (altZoomDragRef.current) {
      const dy = altZoomDragRef.current.startScreenY - coords.screen.y;
      const factor = Math.exp(dy * 0.008);
      const next = zoomAroundScreenPoint(
        altZoomDragRef.current.startPan,
        altZoomDragRef.current.startZoom,
        altZoomDragRef.current.startZoom * factor,
        altZoomDragRef.current.anchorScreen
      );
      useEditorStore.getState().setZoomAndPan(next.zoom, next.pan);
      return;
    }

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
      const isOpeningTool =
        activeTool === "door" ||
        activeTool === "window" ||
        activeTool === "sliding-door" ||
        activeTool === "opening";

      const snap = computeSnap({
        rawPoint: coords.rawWorld,
        objects: project.objects,
        settings: project.settings,
        effectiveScale,
        preferWallHosting: isOpeningTool,
        extraPoints: activeDraft?.points ?? [],
      });

      let targetPt = snap.point;
      if (
        e.evt.shiftKey &&
        activeDraft &&
        activeDraft.points.length > 0 &&
        toolDef.interaction === "two-point"
      ) {
        targetPt = snapAngle45(activeDraft.points[activeDraft.points.length - 1], targetPt);
      }

      useEditorStore
        .getState()
        .setSnapVisuals(snap.guides, snap.endpointHighlight ?? null, snap.kinds);

      setDraft((prev) => ({
        tool: activeTool,
        points: prev?.tool === activeTool ? prev.points : [],
        currentPoint: targetPt,
        hostPreview: snap.hostWall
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
    if (altZoomDragRef.current) {
      altZoomDragRef.current = null;
      useEditorStore.getState().setIsAltZooming(false);
    }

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
      // Remove duplicate final point added by second click
      const deduped =
        activeDraft.points.length > 2
          ? activeDraft.points.slice(0, -1)
          : activeDraft.points;
      finishPolylineDraft(deduped, activeDraft.tool);
    } else if (activeDraft.tool === "wall") {
      setDraft(null);
    }
  };

  const tempPanActive = isSpacePressed || isCtrlPressed;
  const tempZoomActive = isAltPressed;

  const cursorClass = isAltZooming
    ? "cursor-ns-resize"
    : tempZoomActive
    ? "cursor-zoom-in"
    : isPanning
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
        onMouseLeave={() => {
          useEditorStore.getState().setCursorWorldMm(null);
          useEditorStore.getState().setSnapVisuals([], null, []);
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

        <AutoLoopsFloorLayer
          loops={wallTopology.loops}
          rooms={visibleRooms}
          roomsLayerVisible={layerMap.get("room-labels")?.visible ?? true}
        />

        <Layer ref={objectsLayerRef}>
          {visibleObjects.map((obj) => (
            <PlanObjectNode
              key={obj.id}
              obj={obj}
              scale={effectiveScale}
              settings={project.settings}
              isSelected={selectedIds.includes(obj.id)}
              isLayerLocked={Boolean(layerMap.get(obj.layerId)?.locked)}
              canSelectAndDrag={
                activeTool === "select" && !tempPanActive && !tempZoomActive
              }
              wallRenderGeometry={
                isWallObject(obj)
                  ? wallTopology.renderByWallId.get(obj.id)
                  : undefined
              }
            />
          ))}
        </Layer>

        <WallLoopsAndDimsLayer
          walls={visibleWalls}
          rooms={visibleRooms}
          wallRenderMap={wallTopology.renderByWallId}
          loops={wallTopology.loops}
          selectedIds={selectedIds}
          settings={project.settings}
          scale={effectiveScale}
          roomsLayerVisible={layerMap.get("room-labels")?.visible ?? true}
          dimensionsLayerVisible={layerMap.get("dimensions")?.visible ?? true}
        />

        <SnapGuides />

        <DrawingPreviewLayer
          draft={activeDraft}
          zoom={zoom}
          settings={project.settings}
        />

        <SelectionLayer
          objectsLayerRef={objectsLayerRef}
          selectedObjects={selectedObjects}
          allObjects={visibleObjects}
          settings={project.settings}
          zoom={zoom}
          isSelectTool={
            activeTool === "select" && !tempPanActive && !tempZoomActive
          }
          marquee={activeMarquee}
        />
      </Stage>

      {(isAltPressed || isCtrlPressed) && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-blue-200 bg-blue-50/95 px-3 py-1 text-[11px] font-medium text-blue-700 shadow-xs">
          {isAltPressed
            ? "Zoom Mode · Scroll, drag up/down, or press ↑/↓"
            : "Quick Hand Pan · Drag canvas to pan"}
        </div>
      )}

      {activeDraft && activeDraft.points.length > 0 && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-[11px] font-medium text-slate-700 shadow-sm">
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
