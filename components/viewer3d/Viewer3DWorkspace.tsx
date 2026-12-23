"use client";

import { openShortcutGuide } from "@/lib/keyboard/guides";
import { WindowFrameColor } from "@/components/panels/WindowFrameColor";

import { mmRound } from "@/lib/geometry/precision";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "@/components/auth/AccountProvider";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { ComponentRef, RefObject } from "react";
import { Camera as CameraIcon, Check, ChevronDown, DoorOpen, Layers, Lightbulb, MoreHorizontal, PanelsTopLeft, Settings2, Moon, Save, Sofa, Sparkles, Sun, Sunrise, Tags, Trash2 } from "lucide-react";
import { PerspectiveCamera, Vector2, Vector3 } from "three";
import { toast } from "sonner";
import { getPlanPowerPreview, getPowerTopology, MAIN_SUPPLY_KEY } from "@/lib/electrical/powerPreview";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { FenceProperties } from "@/components/panels/FenceProperties";
import { PlanObjectSchema } from "@/lib/validation/projectSchema";
import { ExteriorProperties } from "@/components/panels/ExteriorProperties";
import { exteriorBaseElevation } from "@/lib/geometry/exterior";
import { useHistoryStore } from "@/store/historyStore";
import { CompassOverlay } from "@/components/ui/CompassOverlay";
import { modelToWorldBounds, modelToWorldVector, planYToWorldZ } from "@/lib/3d/planOrientation";
import { getCompassRotation, SCENE_NORTH } from "@/lib/3d/compass";
import { ViewerLoading } from "@/components/ui/ViewerLoading";
import { wallsOverlapAlongLane } from "@/lib/geometry/wallOverlap";
import { createAddObjectsCommand, createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { actionDeleteObjects, actionRedo, actionUndo } from "@/lib/interactions/editorActions";
import {
  isExteriorObject,
  isFurnitureObject,
  isLandscapeObject,
  isOpeningObject,
  isRoomObject,
  isStructureObject,
  isWallObject,
  type PlanObject,
  type Point2D,
} from "@/types/objects";
import { isPolygonContained, polygonsOverlap, rectanglePolygon } from "@/lib/geometry/floorOpening";
import { insetPolygon } from "@/lib/geometry/insetPolygon";
import { createSlabFootprintReader, type getFloorSlabFootprints, resolveExistingStairPlacement, resolveStairPlacement } from "@/lib/floors/stairPlacement";
import { syncStaircaseOpenings } from "@/lib/floors/stairOpenings";
import { computeOpeningWorldPose, syncWallGeometryFields } from "@/lib/geometry/wall";
import { getWallArcLength, wallArcLengthFromOffset } from "@/lib/geometry/wallArc";
import {
  deriveSceneModel,
  type SceneBounds,
  type SceneDiagnostic,
  type SceneModel,
} from "@/lib/3d/sceneModel";
import { FOCUS_CAMERA_DIRECTION, fitFocusDistance, focusCenter, getRoomFocusTargets, type RoomFocusTarget } from "@/lib/3d/viewerFocus";
import { defaultSunStudy, getStudySun } from "@/lib/3d/sunStudy";
import { createNeighborBuilding } from "@/lib/3d/siteContext";
import { SunStudyPanel } from "./SunStudyPanel";
import { SceneRoot } from "./SceneRoot";
import { WalkthroughCamera, WalkthroughHud } from "./Walkthrough";
import { createWalkInput } from "@/lib/3d/walkInput";
import { buildWalkWorld, spawnInWalkWorld } from "@/lib/3d/walkthrough";
import type { CameraPreset, LightingPreset, WallViewMode } from "./viewerTypes";
import { CameraDock } from "./CameraDock";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

interface CameraCommand {
  preset: CameraPreset;
  revision: number;
  roomId?: string;
  floorId?: string;
}

interface CameraTransition {
  fromPosition: Vector3;
  toPosition: Vector3;
  fromTarget: Vector3;
  toTarget: Vector3;
  fromUp: Vector3;
  toUp: Vector3;
  elapsed: number;
  duration: number;
}

type Vec3Tuple = [number, number, number];
type TransformMode = "translate" | "rotate" | "scale";

function SceneLoadingSignal({ onReady }: { onReady: (ready: boolean) => void }) {
  useEffect(() => { onReady(false); }, [onReady]);
  return null;
}

function SceneReadySignal({ onReady }: { onReady: (ready: boolean) => void }) {
  const invalidate = useThree((state) => state.invalidate);
  const frames = useRef(0);
  useLayoutEffect(() => { frames.current = 0; });
  useFrame(() => {
    // Wait until the committed scene has had a frame to render before revealing it.
    if (frames.current < 2) {
      if (++frames.current === 2) onReady(true);
      else invalidate();
    }
  });
  return null;
}

function CompassRotationTracker({ roseRef }: { roseRef: RefObject<HTMLDivElement | null> }) {
  const camera = useThree((state) => state.camera);
  const lastAngleRef = useRef<number | null>(null);

  useFrame(() => {
    const angle = getCompassRotation(camera);
    const previous = lastAngleRef.current;
    const difference = previous === null ? 0 : (angle - previous) * Math.PI / 180;
    const delta = Math.atan2(Math.sin(difference), Math.cos(difference)) * 180 / Math.PI;
    if (previous !== null && Math.abs(delta) < 0.25) return;
    // Keep the CSS angle continuous when crossing the north/south seam.
    const continuousAngle = previous === null ? angle : previous + delta;
    lastAngleRef.current = continuousAngle;
    if (roseRef.current) roseRef.current.style.transform = `rotate(${continuousAngle}deg)`;
  });

  return null;
}

type TransformField = "x" | "y" | "z" | "width" | "height" | "depth" | "rotation";

interface TransformDraft {
  x: string;
  y: string;
  z: string;
  width: string;
  height: string;
  depth: string;
  rotation: string;
}

interface ObjectTransform {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

function isEditable3DObject(object: PlanObject | undefined): object is PlanObject {
  return Boolean(object && !object.locked && (
    object.type === "fence" ||
    isExteriorObject(object) ||
    isOpeningObject(object) ||
    isWallObject(object) ||
    isFurnitureObject(object) ||
    isLandscapeObject(object) ||
    (isStructureObject(object) && object.type !== "line")
  ));
}

function createTransformDraft(
  object: PlanObject,
  floorElevationMm: number,
  floorSlabEmbedMm: number
): TransformDraft {
  if (isOpeningObject(object)) {
    return {
      x: (object.offsetFromWallCenter / 1000).toFixed(7),
      y: (object.sillHeight / 1000).toFixed(7),
      z: "0",
      width: (object.width / 1000).toFixed(7),
      height: (object.height / 1000).toFixed(7),
      depth: "0",
      rotation: "0",
    };
  }
  return {
    x: (object.x / 1000).toFixed(7),
    y: ((floorElevationMm + object.elevationMm - floorSlabEmbedMm) / 1000).toFixed(7),
    z: planYToWorldZ(object.y).toFixed(7),
    width: (object.width / 1000).toFixed(7),
    height: (object.height / 1000).toFixed(7),
    depth: (object.depth / 1000).toFixed(7),
    rotation: object.rotation.toFixed(1),
  };
}

function floorIdOfObject(object: PlanObject, activeFloorId: string) {
  return object.floorId ?? activeFloorId;
}

function transformedPlanObject(
  object: PlanObject,
  transform: ObjectTransform,
  floors: ReturnType<typeof useProjectStore.getState>["project"]["floors"],
  activeFloorId: string,
  sceneWalls: SceneModel["walls"],
  includeScaleDimensions = true
): PlanObject {
  if (isOpeningObject(object)) {
    const host = findSceneWallById(object.hostWallId, sceneWalls);
    const wallElevationMm = host?.elevationMm ?? 0;
    return {
      ...object,
      offsetFromWallCenter: mmRound(transform.x * 1000),
      sillHeight: Math.max(0, mmRound(transform.y * 1000 + wallElevationMm - (host?.floorSlabEmbedMm ?? 0))),
      width: Math.max(1, mmRound(object.width * (includeScaleDimensions ? transform.scaleX : 1))),
      height: Math.max(1, mmRound(object.height * (includeScaleDimensions ? transform.scaleY : 1))),
    };
  }

  const floor = floors.find((candidate) => candidate.id === floorIdOfObject(object, activeFloorId));
  const wallSlabEmbedMm = isWallObject(object)
    ? sceneWalls.find((wall) => wall.id === object.id)?.floorSlabEmbedMm ?? 0
    : 0;
  let candidate: PlanObject = {
    ...object,
    x: mmRound(transform.x * 1000),
    y: -mmRound(transform.z * 1000),
    width: Math.max(1, mmRound(object.width * (includeScaleDimensions ? transform.scaleX : 1))),
    height: Math.max(1, mmRound(object.height * (includeScaleDimensions ? transform.scaleY : 1))),
    depth: Math.max(1, mmRound(object.depth * (includeScaleDimensions ? transform.scaleZ : 1))),
    elevationMm: mmRound(transform.y * 1000 - (floor?.elevationMm ?? 0) + wallSlabEmbedMm),
    rotation: transform.rotationY * 180 / Math.PI,
  } as PlanObject;
  if (candidate.type === "roof" && object.type === "roof" && object.autoElevation && Math.abs(transform.y*1000-exteriorBaseElevation(object, useProjectStore.getState().project.objects, floors, activeFloorId)) > 0.01) candidate.autoElevation = false;
  if (includeScaleDimensions && isLandscapeObject(candidate) && candidate.type === "path" && candidate.points) {
    candidate = {
      ...candidate,
      points: candidate.points.map((point) => ({
        ...point,
        x: mmRound(point.x * transform.scaleX),
        y: mmRound(point.y * transform.scaleZ),
      })),
    };
  }
  return isWallObject(candidate) ? syncWallGeometryFields(candidate) : candidate;
}

function findSceneWallById(id: string | null, sceneWalls: SceneModel["walls"]) {
  return id ? sceneWalls.find((wall) => wall.id === id) : undefined;
}

function transformIsPlaceable(
  object: PlanObject,
  transform: ObjectTransform,
  objects: PlanObject[],
  floors: ReturnType<typeof useProjectStore.getState>["project"]["floors"],
  activeFloorId: string,
  sceneWalls: SceneModel["walls"],
  slabFootprints: ReturnType<typeof getFloorSlabFootprints>
): boolean {
  if (object.type === "fence") return PlanObjectSchema.safeParse(transformedPlanObject(object, transform, floors, activeFloorId, sceneWalls)).success;
  if (isExteriorObject(object)) return [transform.x, transform.y, transform.z, transform.rotationY, transform.scaleX, transform.scaleZ].every(Number.isFinite) && transform.scaleX > 0 && transform.scaleZ > 0;
  if (isOpeningObject(object)) {
    const host = objects.find((candidate) => isWallObject(candidate) && candidate.id === object.hostWallId);
    const renderedHost = sceneWalls.find((wall) => wall.id === object.hostWallId);
    if (!host || !isWallObject(host)) return false;
    const width = object.width * transform.scaleX;
    const height = object.height * transform.scaleY;
    const offset = transform.x * 1000;
    const sillHeight = transform.y * 1000 + host.elevationMm - (renderedHost?.floorSlabEmbedMm ?? 0);
    const sillFromWallBase = Math.max(0, sillHeight - host.elevationMm);
    const wallLength = getWallArcLength(host);
    const curved = wallLength > host.width + 1e-6;
    const along = curved ? wallArcLengthFromOffset(host, offset) : offset;
    if (
      width <= 0 || height <= 0 || Math.abs(offset) > host.width / 2 + 0.001 ||
      along - width / 2 < -wallLength / 2 - 0.001 || along + width / 2 > wallLength / 2 + 0.001 ||
      sillFromWallBase + height > host.height
    ) return false;

    const nextStart = along - width / 2;
    const nextEnd = along + width / 2;
    return !objects.some((candidate) => {
      if (!isOpeningObject(candidate) || candidate.id === object.id || candidate.hostWallId !== object.hostWallId) return false;
      const otherAlong = curved ? wallArcLengthFromOffset(host, candidate.offsetFromWallCenter) : candidate.offsetFromWallCenter;
      const overlapsWidth = nextStart < otherAlong + candidate.width / 2 &&
        nextEnd > otherAlong - candidate.width / 2;
      const candidateBottom = Math.max(0, candidate.sillHeight - host.elevationMm);
      const overlapsHeight = sillFromWallBase < candidateBottom + candidate.height &&
        sillFromWallBase + height > candidateBottom;
      return overlapsWidth && overlapsHeight;
    });
  }

  const floor = floors.find((candidate) => candidate.id === floorIdOfObject(object, activeFloorId)) ??
    floors.find((candidate) => candidate.id === activeFloorId);
  const floorElevationMm = floor?.elevationMm ?? 0;
  const candidate = {
    ...object,
    x: mmRound(transform.x * 1000),
    y: -mmRound(transform.z * 1000),
    width: Math.max(1, mmRound(object.width * transform.scaleX)),
    height: Math.max(1, mmRound(object.height * transform.scaleY)),
    depth: Math.max(1, mmRound(object.depth * transform.scaleZ)),
    elevationMm: mmRound(transform.y * 1000 - floorElevationMm +
      (isWallObject(object) ? sceneWalls.find((wall) => wall.id === object.id)?.floorSlabEmbedMm ?? 0 : 0)),
    rotation: transform.rotationY * 180 / Math.PI,
  } as PlanObject;

  if (isStructureObject(candidate) && candidate.type === "stairs") {
    const sourceFloorId = candidate.fromFloorId ?? candidate.floorId ?? activeFloorId;
    const placement = resolveStairPlacement(
      { x: candidate.x, y: candidate.y },
      {
        stairShape: candidate.stairShape ?? "straight",
        stepCount: candidate.stepCount ?? 12,
        stepDepthMm: candidate.stepDepthMm ?? 240,
        landingCount: candidate.landingCount ?? 0,
        widthMm: candidate.width,
        depthMm: candidate.depth,
        fromFloorId: sourceFloorId,
        toFloorId: candidate.toFloorId ?? "",
        spiralOuterRadiusMm: candidate.spiralOuterRadiusMm,
        spiralInnerRadiusMm: candidate.spiralInnerRadiusMm,
        spiralTurns: candidate.spiralTurns,
        clockwise: candidate.clockwise,
        centralPoleEnabled: candidate.centralPoleEnabled,
        centralPoleRadiusMm: candidate.centralPoleRadiusMm,
        openingAuto: candidate.openingAuto,
        openingClearanceMm: candidate.openingClearanceMm,
        stairOpeningShape: candidate.stairOpeningShape,
        headroomClearanceMm: candidate.headroomClearanceMm,
        openingOffsetXmm: candidate.openingOffsetXmm,
        openingOffsetYmm: candidate.openingOffsetYmm,
        openingRotationDeg: candidate.openingRotationDeg,
        rotationDeg: candidate.rotation,
        wallAlignmentAuto: false,
        manualPositionOverride: true,
      },
      objects.filter(isWallObject),
      objects.filter((other) => other.id !== candidate.id),
      floors,
      activeFloorId,
      slabFootprints
    );
    if (!placement.valid || placement.warnings.some((warning) => warning.startsWith("Opening clearance overlaps"))) return false;
    const startFloorId = candidate.fromFloorId ?? floorIdOfObject(candidate, activeFloorId);
    const stairFootprint = placement.footprint;
    return !objects.some((other) => {
      if (other.id === candidate.id || floorIdOfObject(other, activeFloorId) !== startFloorId) return false;
      if (!isFurnitureObject(other) && !isLandscapeObject(other)) return false;
      return polygonsOverlap(stairFootprint, rectanglePolygon(other.x, other.y, other.width, other.depth, other.rotation));
    });
  }

  if (candidate.type === "rectangle" && candidate.siteContext) return true;

  if (isWallObject(candidate)) return !objects.some((other) =>
    isWallObject(other) && other.id !== candidate.id && wallsOverlapAlongLane(candidate, other, activeFloorId)
  );

  const candidateFloorId = floorIdOfObject(candidate, activeFloorId);
  const footprint = rectanglePolygon(candidate.x, candidate.y, candidate.width, candidate.depth, candidate.rotation);
  const floorBoundaries = slabFootprints.get(candidateFloorId) ?? [];
  if (floorBoundaries.length > 0 && !floorBoundaries.some(({ points, insetMm }) =>
    isPolygonContained(footprint, insetMm > 0 ? insetPolygon(points, insetMm) : points)
  )) return false;

  const base = floorElevationMm + candidate.elevationMm;
  const top = base + candidate.height;
  const hasPlanCollision = objects.some((other) => {
    if (other.id === candidate.id || floorIdOfObject(other, activeFloorId) !== candidateFloorId) return false;
    if (isOpeningObject(other) || isRoomObject(other) || isWallObject(other) || isStructureObject(other) && other.type === "line") return false;
    const otherFloorElevation = floors.find((item) => item.id === candidateFloorId)?.elevationMm ?? 0;
    const otherBase = otherFloorElevation + other.elevationMm;
    const otherTop = otherBase + other.height;
    if (base >= otherTop || top <= otherBase) return false;
    return polygonsOverlap(footprint, rectanglePolygon(other.x, other.y, other.width, other.depth, other.rotation));
  });
  if (hasPlanCollision) return false;
  const hasWallCollision = objects.some((other) => {
    if (!isWallObject(other) || floorIdOfObject(other, activeFloorId) !== candidateFloorId) return false;
    const wallBase = floorElevationMm + other.elevationMm;
    const wallTop = wallBase + other.height;
    if (base >= wallTop || top <= wallBase) return false;
    return polygonsOverlap(footprint, rectanglePolygon(other.x, other.y, other.width, other.depth, other.rotation));
  });
  return !hasWallCollision;
}

function ObjectTransformPanel({
  object,
  floorElevationMm,
  floorSlabEmbedMm,
  mode,
  onModeChange,
  onCommit,
  onClose,
  onDelete,
}: {
  object: PlanObject;
  floorElevationMm: number;
  floorSlabEmbedMm: number;
  mode: TransformMode;
  onModeChange: (mode: TransformMode) => void;
  onCommit: (field: TransformField, value: number) => void;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState(() => createTransformDraft(object, floorElevationMm, floorSlabEmbedMm));
  const isOpening = isOpeningObject(object);
  const allModeButtons: Array<{ mode: TransformMode; label: string; shortcut: string }> = [
    { mode: "translate", label: "Move", shortcut: "G" },
    { mode: "rotate", label: "Rotate", shortcut: "R" },
    { mode: "scale", label: "Scale", shortcut: "S" },
  ];
  const modeButtons = allModeButtons.filter((button) => !isOpening || button.mode !== "rotate");
  const numericField = (field: TransformField, label: string, unit: "m" | "°", disabled = false) => (
    <label key={field} className="min-w-0 text-2xs font-medium text-slate-500">
      {label}
      <span className="relative mt-1 block">
        <input
          type="number"
          step={unit === "m" ? "0.0000001" : "0.0001"}
          value={draft[field]}
          disabled={disabled}
          onChange={(event) => setDraft((current) => ({ ...current, [field]: event.target.value }))}
          onBlur={() => {
            if (!draft[field].trim()) return;
            const value = Number(draft[field]);
            if (Number.isFinite(value)) onCommit(field, value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 pr-7 font-mono text-xs text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
          aria-label={`${label}${unit === "m" ? " in metres" : " in degrees"}`}
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">{unit}</span>
      </span>
    </label>
  );

  return (
    <div className="pointer-events-auto absolute inset-x-3 bottom-3 z-20 max-h-[62%] overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-3 sm:inset-x-auto sm:bottom-auto sm:right-3 sm:top-[6.25rem] sm:w-[18rem] shadow-lg backdrop-blur">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-2xs font-semibold uppercase tracking-[0.12em] text-slate-400">3D object</div>
          <div className="mt-0.5 truncate text-sm font-semibold text-slate-800">{object.name || "Object"}</div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={onDelete} disabled={!onDelete} title="Delete selected object" aria-label="Delete selected object"
            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-40">
            <Trash2 size={15} aria-hidden="true" />
          </button>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close object editor">×</button>
        </div>
      </div>
      <div className="mt-3 grid grid-flow-col auto-cols-fr gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="3D transform mode">
        {modeButtons.map((button) => (
          <button
            key={button.mode}
            type="button"
            onClick={() => onModeChange(button.mode)}
            aria-pressed={mode === button.mode}
            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${mode === button.mode ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
          >
            {button.label}
            <kbd className={`ml-1 text-[9px] ${mode === button.mode ? "text-slate-500" : "text-slate-400"}`}>{button.shortcut}</kbd>
          </button>
        ))}
      </div>
      <div className="mt-3">
        <div className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-slate-400">{isOpening ? "Opening position" : "Position"}</div>
        <div className={`grid ${isOpening ? "grid-cols-2" : "grid-cols-3"} gap-2`}>
          {numericField("x", isOpening ? "Along wall" : "X", "m")}
          {numericField("y", isOpening ? "Sill" : "Y", "m")}
          {!isOpening && numericField("z", "Z", "m")}
        </div>
      </div>
      <div className="mt-3">
        <div className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-slate-400">Size</div>
        <div className={`grid ${isOpening ? "grid-cols-2" : "grid-cols-3"} gap-2`}>
          {numericField("width", isOpening ? "Width" : "X", "m")}
          {numericField("height", isOpening ? "Height" : "Y", "m", object.type === "stairs")}
          {!isOpening && numericField("depth", "Z", "m")}
        </div>
      </div>
      {object.type === "window" && <WindowFrameColor opening={object} />}
      {!isOpening && <div className="mt-3 grid grid-cols-[1fr_2fr] items-end gap-2">
        <div className="pb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">Rotation</div>
        {numericField("rotation", "Y", "°")}
      </div>}
      <p className="mt-2 text-2xs leading-4 text-slate-400">{isOpening ? "Move along its wall or resize the opening. Ctrl+Z undoes edits." : "G move · R rotate · S scale · Ctrl+Z undo. Drag handles or enter values in metres."}</p>
    </div>
  );
}

interface CameraSnapshot {
  position: Vec3Tuple;
  target: Vec3Tuple;
  up: Vec3Tuple;
}

interface SavedCameraView {
  id: string;
  name: string;
  camera: CameraSnapshot;
  northUp?: true;
  lighting: LightingPreset;
  wallMode: WallViewMode;
  showFurniture: boolean;
  showLabels: boolean;
  doorsOpen: boolean;
  showCeilings: boolean;
  showFloorSurfaces?: boolean;
  showRoofs?: boolean;
}

interface ViewerActions {
  getCameraSnapshot?: () => CameraSnapshot | null;
  restoreCameraSnapshot?: (snapshot: CameraSnapshot) => void;
  captureImage?: (scale: number) => void;
}

type ViewerActionsRef = { current: ViewerActions };

function isVec3Tuple(value: unknown): value is Vec3Tuple {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
}

function isSavedCameraView(value: unknown): value is SavedCameraView {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SavedCameraView>;
  return typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    Boolean(candidate.camera) &&
    isVec3Tuple(candidate.camera?.position) &&
    isVec3Tuple(candidate.camera?.target) &&
    isVec3Tuple(candidate.camera?.up) &&
    (candidate.lighting === "day" || candidate.lighting === "golden" || candidate.lighting === "night") &&
    (candidate.wallMode === "full" || candidate.wallMode === "cutaway" || candidate.wallMode === "low") &&
    typeof candidate.showFurniture === "boolean" &&
    typeof candidate.showLabels === "boolean" &&
    typeof candidate.doorsOpen === "boolean" &&
    typeof candidate.showCeilings === "boolean" &&
    (candidate.showRoofs === undefined || typeof candidate.showRoofs === "boolean") &&
    (candidate.showFloorSurfaces === undefined || typeof candidate.showFloorSurfaces === "boolean");
}

function fitDistance(camera: PerspectiveCamera, bounds: SceneBounds): number {
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const depth = Math.max(1, bounds.maxZ - bounds.minZ);
  const radius = Math.max(width, height, depth) * 0.62;
  return Math.max(3, radius / Math.tan((camera.fov * Math.PI) / 360) * 1.35);
}

function applyCameraPreset(
  camera: PerspectiveCamera,
  controls: OrbitControlsHandle,
  bounds: SceneBounds,
  preset: CameraPreset
) {
  const target = [
    (bounds.minX + bounds.maxX) / 2,
    (bounds.minY + bounds.maxY) / 2,
    (bounds.minZ + bounds.maxZ) / 2,
  ] as const;
  const distance = fitDistance(camera, bounds);

  camera.up.set(0, 1, 0);
  if (preset === "top") {
    camera.up.copy(SCENE_NORTH);
    camera.position.set(target[0], target[1] + distance, target[2]);
  } else if (preset === "front") {
    camera.position.set(target[0], target[1] + distance * 0.06, target[2] + distance);
  } else if (preset === "north") {
    // Look north from the south, with east on the right.
    camera.position.set(target[0], target[1] + distance * 0.24, target[2] - SCENE_NORTH.z * distance);
  } else {
    const directionLength = Math.hypot(0.78, 0.72, 1);
    const scale = distance / directionLength;
    camera.position.set(
      target[0] + 0.78 * scale,
      target[1] + 0.72 * scale,
      target[2] + scale
    );
  }

  camera.lookAt(target[0], target[1], target[2]);
  camera.far = Math.max(1000, distance * 10);
  camera.updateProjectionMatrix();
  controls.target.set(target[0], target[1], target[2]);
  controls.minDistance = 0.65;
  controls.maxDistance = distance * 8;
  controls.update();
}

function animateCameraToBounds(
  camera: PerspectiveCamera,
  controls: OrbitControlsHandle,
  bounds: SceneBounds,
  center: [number, number, number],
  transitionRef: { current: CameraTransition | null }
) {
  const target = new Vector3(...center);
  const distance = fitFocusDistance(bounds, camera.fov, camera.aspect, camera.zoom);
  const destination = new Vector3(...FOCUS_CAMERA_DIRECTION).normalize().multiplyScalar(distance).add(target);

  camera.far = Math.max(1000, distance * 10);
  camera.updateProjectionMatrix();
  controls.minDistance = 0.65;
  controls.maxDistance = distance * 8;
  transitionRef.current = {
    fromPosition: camera.position.clone(),
    toPosition: destination,
    fromTarget: controls.target.clone(),
    toTarget: target,
    fromUp: camera.up.clone(),
    toUp: new Vector3(0, 1, 0),
    elapsed: 0,
    duration: 0.85,
  };
}

function CameraRig({
  command,
  bounds,
  roomTargets,
  projectId,
  ready,
  actionsRef,
  walking,
}: {
  command: CameraCommand;
  bounds: SceneBounds;
  roomTargets: RoomFocusTarget[];
  projectId: string;
  ready: boolean;
  actionsRef: ViewerActionsRef;
  walking: boolean;
}) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const controlsRef = useRef<OrbitControlsHandle | null>(null);
  const transitionRef = useRef<CameraTransition | null>(null);
  const hasFittedSceneRef = useRef(false);
  const lastProjectIdRef = useRef<string | null>(null);
  const lastCommandRevisionRef = useRef<number | null>(null);
  const focusedRoom = roomTargets.find((target) => target.id === command.roomId);
  const focusedBounds = focusedRoom ? modelToWorldBounds(focusedRoom.bounds) : command.floorId ? bounds : null;
  const { minX, maxX, minY, maxY, minZ, maxZ } = bounds;

  // Fit the initial project or an explicit camera command; object edits should not move the camera.
  useEffect(() => {
    const controls = controlsRef.current;
    if (walking) {
      transitionRef.current = null;
      return;
    }
    if (!ready || !(camera instanceof PerspectiveCamera) || !controls) return;

    const projectChanged = lastProjectIdRef.current !== projectId;
    const cameraCommandChanged = lastCommandRevisionRef.current !== command.revision;
    if (focusedBounds) {
      if (projectChanged || cameraCommandChanged) {
        animateCameraToBounds(camera, controls, focusedBounds, focusCenter(focusedBounds), transitionRef);
        invalidate();
      }
    } else if (!hasFittedSceneRef.current || projectChanged || cameraCommandChanged) {
      transitionRef.current = null;
      applyCameraPreset(camera, controls, { minX, maxX, minY, maxY, minZ, maxZ }, command.preset);
    }
    hasFittedSceneRef.current = true;
    lastProjectIdRef.current = projectId;
    lastCommandRevisionRef.current = command.revision;
  }, [
    invalidate,
    camera,
    ready,
    walking,
    projectId,
    command.revision,
    command.preset,
    command.roomId,
    focusedBounds,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
  ]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!(camera instanceof PerspectiveCamera) || !controls) return;

    const actions = actionsRef.current;
    actions.getCameraSnapshot = () => {
      const currentControls = controlsRef.current;
      if (!currentControls) return null;
      return {
        position: camera.position.toArray() as Vec3Tuple,
        target: currentControls.target.toArray() as Vec3Tuple,
        up: camera.up.toArray() as Vec3Tuple,
      };
    };
    actions.restoreCameraSnapshot = (snapshot) => {
      const currentControls = controlsRef.current;
      if (!currentControls) return;
      const target = new Vector3(...snapshot.target);
      const position = new Vector3(...snapshot.position);
      const distance = position.distanceTo(target);
      currentControls.minDistance = 0.65;
      currentControls.maxDistance = Math.max(1000, distance * 8);
      camera.far = Math.max(1000, distance * 10);
      camera.updateProjectionMatrix();
      transitionRef.current = {
        fromPosition: camera.position.clone(),
        toPosition: position,
        fromTarget: currentControls.target.clone(),
        toTarget: target,
        fromUp: camera.up.clone(),
        toUp: new Vector3(...snapshot.up),
        elapsed: 0,
        duration: 0.85,
      };
      invalidate();
    };

    return () => {
      delete actions.getCameraSnapshot;
      delete actions.restoreCameraSnapshot;
    };
  }, [actionsRef, camera, invalidate]);

  useFrame((_, delta) => {
    const transition = transitionRef.current;
    const controls = controlsRef.current;
    if (walking || !(camera instanceof PerspectiveCamera) || !controls || !transition) return;

    transition.elapsed += delta;
    const progress = Math.min(transition.elapsed / transition.duration, 1);
    const easedProgress = progress * progress * (3 - 2 * progress);
    camera.position.lerpVectors(transition.fromPosition, transition.toPosition, easedProgress);
    controls.target.lerpVectors(transition.fromTarget, transition.toTarget, easedProgress);
    camera.up.lerpVectors(transition.fromUp, transition.toUp, easedProgress).normalize();
    controls.update();

    if (progress === 1) transitionRef.current = null;
    else invalidate();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault={!walking}
      enabled={!walking}
      enableDamping
      dampingFactor={0.08}
      enablePan
      enableZoom
      enableRotate
      minPolarAngle={0.02}
      maxPolarAngle={Math.PI * 0.52}
    />
  );
}

function CanvasCaptureBridge({ actionsRef }: { actionsRef: ViewerActionsRef }) {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    const captureImage = (scale: number) => {
      const size = gl.getSize(new Vector2());
      const originalPixelRatio = gl.getPixelRatio();
      const outputPixelRatio = scale > 1
        ? Math.min(3, originalPixelRatio * scale)
        : originalPixelRatio;

      try {
        gl.setPixelRatio(outputPixelRatio);
        gl.setSize(size.x, size.y, false);
        gl.render(scene, camera);

        const link = document.createElement("a");
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        link.download = `ek-planner-3d-${scale > 1 ? "render" : "screenshot"}-${timestamp}.png`;
        link.href = gl.domElement.toDataURL("image/png");
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        gl.setPixelRatio(originalPixelRatio);
        gl.setSize(size.x, size.y, false);
      }
    };

    const actions = actionsRef.current;
    actions.captureImage = captureImage;
    return () => {
      if (actions.captureImage === captureImage) {
        delete actions.captureImage;
      }
    };
  }, [actionsRef, camera, gl, scene]);

  return null;
}

const LIGHTING_BUTTONS = [
  { preset: "day", label: "Day", icon: Sun },
  { preset: "golden", label: "Golden", icon: Sunrise },
  { preset: "night", label: "Night", icon: Moon },
] as const;

const WALL_MODE_BUTTONS: Array<{ mode: WallViewMode; label: string }> = [
  { mode: "full", label: "Full walls" },
  { mode: "cutaway", label: "Cutaway" },
  { mode: "low", label: "Low" },
];

const EMPTY_POWER_SET: ReadonlySet<string> = new Set();

export function Viewer3DWorkspace() {
  const { account, checkFileAccess } = useAccount();
  const isArchitect = account?.role === "ARCHITECT";
  const savedStudy = useProjectStore(state => state.project.settings.sunStudy);
  const [initialStudy] = useState(defaultSunStudy);
  const [studyOpen, setStudyOpen] = useState(false);
  const study = savedStudy ?? initialStudy;
  const realSun = useMemo(() => getStudySun(study), [study]);
  const [sceneReady, setSceneReady] = useState(false);
  const hydrated = useProjectStore((state) => state.hydrated);
  const viewerReady = hydrated && sceneReady;
  const compassRoseRef = useRef<HTMLDivElement | null>(null);
  const projectId = useProjectStore((state) => state.project.id);
  const objects = useProjectStore((state) => state.project.objects);
  const layers = useProjectStore((state) => state.project.layers);
  const floors = useProjectStore((state) => state.project.floors);
  const activeFloorId = useProjectStore((state) => state.project.activeFloorId);
  const [floorDisplayMode, setFloorDisplayMode] = useState<"all" | "active">("all");
  const [hiddenFloorIds, setHiddenFloorIds] = useState<string[]>([]);
  const [isolatedFloorId, setIsolatedFloorId] = useState<string | null>(null);
  const displayedFloorId = floors.some((floor) => floor.id === isolatedFloorId) ? isolatedFloorId : activeFloorId;
  const freePlacement = useEditorStore((state) => state.freePlacement);
  const [transformMode, setTransformMode] = useState<TransformMode>("translate");
  const [transformPreview, setTransformPreview] = useState<{ id: string; transform: ObjectTransform } | null>(null);
  const lastTransformPreviewAtRef = useRef(0);
  const [walkStart, setWalkStart] = useState<{ floorId: string } | null>(null);
  const [walkCurrentFloorId, setWalkCurrentFloorId] = useState<string | null>(null);
  const [walkAimedId, setWalkAimedId] = useState<string | null>(null);
  const [walkSelectedId, setWalkSelectedId] = useState<string | null>(null);
  const walkButtonRef = useRef<HTMLButtonElement>(null);
  const [walkInput] = useState(createWalkInput);
  const walking = walkStart !== null;
  const [powerPreview, setPowerPreview] = useState<{ projectId: string; off: ReadonlySet<string> }>();
  const powerPreviewOpen = useEditorStore((state) => state.powerPreviewOpen);
  const setPowerPreviewOpen = useEditorStore((state) => state.setPowerPreviewOpen);
  const [breakerPreview, setBreakerPreview] = useState<{ projectId: string; off: ReadonlySet<string> }>();
  const topology = useMemo(() => getPowerTopology(objects, activeFloorId), [objects, activeFloorId]);
  const { links } = topology;
  const breakersOff = breakerPreview?.projectId === projectId ? breakerPreview.off : EMPTY_POWER_SET;
  const { switches: electricalSwitches, switchedLights } = useMemo(() =>
    getPlanPowerPreview(topology, powerPreview?.projectId === projectId ? powerPreview.off : EMPTY_POWER_SET, breakersOff),
  [topology, powerPreview, projectId, breakersOff]);
  const flipBreaker = (key: string) => {
    setBreakerPreview((previous) => {
      const off = new Set(previous?.projectId === projectId ? previous.off : []);
      if (off.has(key)) off.delete(key);
      else off.add(key);
      return { projectId, off };
    });
  };
  const flipSwitch = (id: string) => {
    if (!electricalSwitches.has(id)) return;
    setPowerPreview((previous) => {
      const off = new Set(previous?.projectId === projectId ? previous.off : []);
      if (off.has(id)) off.delete(id);
      else off.add(id);
      return { projectId, off };
    });
  };
  const visibleFloorIds = useMemo(
    () => walking ? floors.map((floor) => floor.id) : floors
      .filter((floor) => floorDisplayMode === "all" || floor.id === displayedFloorId)
      .filter((floor) => !hiddenFloorIds.includes(floor.id))
      .map((floor) => floor.id),
    [floors, floorDisplayMode, displayedFloorId, hiddenFloorIds, walking]
  );
  const baseScene = useMemo(
    () => deriveSceneModel({ objects, layers, floors, activeFloorId, visibleFloorIds }),
    [objects, layers, floors, activeFloorId, visibleFloorIds]
  );
  const previewObjects = useMemo(() => {
    if (!transformPreview) return objects;
    const object = objects.find((candidate) => candidate.id === transformPreview.id);
    if (!object) return objects;
    const transformed = transformedPlanObject(
      object,
      transformPreview.transform,
      floors,
      activeFloorId,
      baseScene.walls,
      transformMode !== "scale"
    );
    const nextObjects = objects.map((candidate) => candidate.id === object.id ? transformed : candidate);
    return isStructureObject(transformed) && transformed.type === "stairs"
      ? syncStaircaseOpenings(nextObjects, floors, activeFloorId)
      : nextObjects;
  }, [objects, floors, activeFloorId, baseScene.walls, transformMode, transformPreview]);
  const scene = useMemo(
    () => transformPreview
      ? deriveSceneModel({ objects: previewObjects, layers, floors, activeFloorId, visibleFloorIds })
      : baseScene,
    [transformPreview, previewObjects, layers, floors, activeFloorId, visibleFloorIds, baseScene]
  );
  const worldBounds = useMemo(() => modelToWorldBounds(scene.bounds), [scene.bounds]);
  const readSlabFootprints = useMemo(
    () => createSlabFootprintReader(objects, floors, activeFloorId),
    [objects, floors, activeFloorId]
  );
  const roomTargets = useMemo(() => {
    // Use all storeys for the Rooms menu so a hidden storey is still reachable.
    const navigationScene = visibleFloorIds.length === floors.length
      ? baseScene
      : deriveSceneModel({ objects, layers, floors, activeFloorId });
    return getRoomFocusTargets(navigationScene.rooms, navigationScene.loopFloors);
  }, [objects, layers, floors, activeFloorId, visibleFloorIds.length, baseScene]);
  const sortedFloors = useMemo(() => [...floors].sort((a, b) => b.elevationMm - a.elevationMm), [floors]);

  const actionsRef = useRef<ViewerActions>({});
  const [command, setCommand] = useState<CameraCommand>({ preset: "perspective", revision: 0 });
  const walkWorld = useMemo(() => walking ? buildWalkWorld(baseScene, floors) : null, [baseScene, floors, walking]);
  const walkSpawn = useMemo(() => {
    if (!walkWorld || !walkStart) return null;
    const selectedRoom = roomTargets.find((room) => room.id === command.roomId && room.floorId === walkStart.floorId);
    const center = selectedRoom ? focusCenter(selectedRoom.bounds) : null;
    return spawnInWalkWorld(walkWorld, walkStart.floorId, center ? { x: center[0] * 1000, y: -center[2] * 1000 } : undefined);
  }, [command.roomId, roomTargets, walkWorld, walkStart]);
  const exitWalkthrough = useCallback(() => {
    setWalkStart(null);
    setWalkCurrentFloorId(null);
    setWalkAimedId(null);
    setWalkSelectedId(null);
    requestAnimationFrame(() => walkButtonRef.current?.focus({ preventScroll: true }));
  }, []);
  const [showCeilings, setShowCeilings] = useState(false);
  const [showRoofs, setShowRoofs] = useState(true);
  const [lighting, setLighting] = useState<LightingPreset>("day");
  const [wallMode, setWallMode] = useState<WallViewMode>(() => { const id = useEditorStore.getState().selectedIds[0]; return objects.some((o) => o.id === id && isExteriorObject(o)) ? "full" : "cutaway"; });
  const [showFurniture, setShowFurniture] = useState(true);
  const visibleSwitches = useMemo(() => {
    const visibleFixtureIds = new Set([
      ...scene.electrical.filter(({ object }) => object.type === "light").map(({ object }) => object.id),
      ...scene.furniture.filter((item) => showFurniture || item.category === "lighting").map(({ id }) => id),
    ]);
    const countBySwitch = new Map<string, number>();
    for (const { control, light } of links) {
      if (visibleFixtureIds.has(light.id)) countBySwitch.set(control.id, (countBySwitch.get(control.id) ?? 0) + 1);
    }
    return scene.electrical.flatMap(({ object }) => {
      const count = countBySwitch.get(object.id);
      return object.type === "switch" && count ? [{ object, count }] : [];
    });
  }, [scene.electrical, scene.furniture, links, showFurniture]);
  const [showLabels, setShowLabels] = useState(false);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [showFloorSurfaces, setShowFloorSurfaces] = useState(true);
  const [showGroundPlatform, setShowGroundPlatform] = useState(true);
  const selectedObjectId = useEditorStore((s) => s.selectedIds[0] ?? null);
  const setSelectedObjectId = (id: string | null) => useEditorStore.getState().setSelectedIds(id ? [id] : []);
  const [transformRevision, setTransformRevision] = useState(0);
  const [savedViews, setSavedViews] = useState<SavedCameraView[]>([]);
  const savedViewsStorageKey = `ekplanner:3d-saved-views:${projectId}`;
  const activeFloor = floors.find((floor) => floor.id === activeFloorId) ?? floors[0];
  const selectedObject = useMemo(() => {
    const object = objects.find((candidate) => candidate.id === selectedObjectId);
    return object && (isExteriorObject(object) || object.type === "fence") ? object : isEditable3DObject(object) ? object : null;
  }, [objects, selectedObjectId]);
  const objectById = useMemo(() => new Map(objects.map((object) => [object.id, object])), [objects]);
  const lockedLayerIds = useMemo(() => new Set(layers.filter((layer) => layer.locked).map((layer) => layer.id)), [layers]);
  const isLocked = (object: PlanObject) => object.locked || lockedLayerIds.has(object.layerId);
  const describeWalkTarget = (id: string | null) => {
    const object = id ? objectById.get(id) : undefined;
    return object ? { name: object.name || "Object", locked: isLocked(object),
      switchOn: studyOpen ? undefined : electricalSwitches.get(object.id) } : null;
  };
  const visibleWalkSelection = describeWalkTarget(walkSelectedId);
  const delete3DObjects = useCallback((ids: string[]) => {
    if (!actionDeleteObjects(ids)) return;
    setTransformPreview(null);
    setWalkSelectedId(null);
  }, []);
  const selectedFloor = selectedObject
    ? floors.find((floor) => floor.id === selectedObject.floorId) ?? activeFloor
    : activeFloor;
  const selectedWallSlabEmbedMm = selectedObject && isWallObject(selectedObject)
    ? scene.walls.find((wall) => wall.id === selectedObject.id)?.floorSlabEmbedMm ?? 0
    : 0;

  useEffect(() => {
    try {
      const stored = localStorage.getItem(savedViewsStorageKey);
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      // Read browser-only saved views after hydration to keep server output deterministic.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSavedViews(Array.isArray(parsed) ? parsed.filter(isSavedCameraView).map((view): SavedCameraView => view.northUp ? view : {
        ...view,
        northUp: true,
        camera: {
          position: modelToWorldVector(view.camera.position),
          target: modelToWorldVector(view.camera.target),
          // Older overhead saves used the opposite world heading for canvas north.
          up: view.camera.up[1] === 0 ? [0, 0, -1] : modelToWorldVector(view.camera.up),
        },
      }) : []);
    } catch {
      setSavedViews([]);
    }
  }, [savedViewsStorageKey]);

  const selectPreset = (preset: CameraPreset) =>
    setCommand((current) => ({ preset, revision: current.revision + 1 }));
  const isolateFloor = (floorId: string) => {
    setFloorDisplayMode("active");
    setIsolatedFloorId(floorId);
    setHiddenFloorIds((current) => current.filter((id) => id !== floorId));
    setSelectedObjectId(null);
    setTransformPreview(null);
  };
  const selectFloor = (floorId: string) => {
    isolateFloor(floorId);
    setShowLabels(false);
    setCommand((current) => ({ preset: "perspective", floorId, revision: current.revision + 1 }));
  };
  const revealFloor = (floorId: string) => {
    if (visibleFloorIds.includes(floorId)) return;
    if (floorDisplayMode === "active" && floorId !== displayedFloorId) {
      const nextVisible = new Set([...visibleFloorIds, floorId]);
      setFloorDisplayMode("all");
      setIsolatedFloorId(null);
      setHiddenFloorIds(floors.filter((level) => !nextVisible.has(level.id)).map((level) => level.id));
    } else {
      setHiddenFloorIds((current) => current.filter((id) => id !== floorId));
    }
  };
  const changeWalkFloor = (floorId: string) => {
    setTransformPreview(null);
    useEditorStore.getState().setSelectedIds([]);
    setWalkSelectedId(null);
    setWalkStart({ floorId });
    setWalkCurrentFloorId(floorId);
  };
  const startWalkthrough = () => {
    const room = roomTargets.find((candidate) => candidate.id === command.roomId);
    const floorId = room?.floorId ?? (floorDisplayMode === "active" ? displayedFloorId : activeFloor?.id);
    if (!floorId) return;
    setTransformPreview(null);
    changeWalkFloor(floorId);
  };
  const selectRoom = (room: RoomFocusTarget) => {
    // Focus is a camera move, not a room cut. Only add a storey if the
    // selected room was on a level the separate Floors control hid.
    revealFloor(room.floorId);
    setCommand((current) => ({ preset: "perspective", roomId: room.id, revision: current.revision + 1 }));
  };
  const showAllFloors = () => {
    setFloorDisplayMode("all");
    setIsolatedFloorId(null);
    setHiddenFloorIds([]);
    selectPreset("perspective");
  };
  const saveCurrentView = () => {
    const camera = actionsRef.current.getCameraSnapshot?.();
    if (!camera) return;
    const next = [
      ...savedViews,
      {
        id: `${Date.now()}-${savedViews.length}`,
        name: `View ${savedViews.length + 1}`,
        camera,
        northUp: true as const,
        lighting,
        wallMode,
        showFurniture,
        showLabels,
        doorsOpen,
        showCeilings,
        showRoofs,
        showFloorSurfaces,
      },
    ].slice(-12);
    setSavedViews(next);
    try {
      localStorage.setItem(savedViewsStorageKey, JSON.stringify(next));
    } catch {
      // Keep the in-memory view available if browser storage is unavailable.
    }
  };
  const resetViewerOptions = () => {
    setLighting("day");
    setWallMode("cutaway");
    setShowFurniture(true);
    setShowLabels(false);
    setDoorsOpen(false);
    setShowCeilings(false);
    setShowRoofs(true);
    setShowFloorSurfaces(true);
    setFloorDisplayMode("all");
    setIsolatedFloorId(null);
    setHiddenFloorIds([]);
    selectPreset("reset");
  };
  const captureImage = async (scale: number) => {
    if (await checkFileAccess("ARCHITECT")) actionsRef.current.captureImage?.(scale);
  };
  const diagnosticsSignature = JSON.stringify(scene.diagnostics);

  const commitObjectPatch = (
    object: PlanObject,
    patch: Partial<PlanObject> & { offsetFromWallCenter?: number; sillHeight?: number; points?: Point2D[] }
  ) => {
    if (object.type === "fence" && !PlanObjectSchema.safeParse({ ...object, ...patch }).success) {
      toast.error("Keep fence height between 0.3 and 4 m, with segments between 0.1 and 200 m.");
      setTransformRevision((revision) => revision + 1);
      return false;
    }
    if (isOpeningObject(object) && (patch.offsetFromWallCenter !== undefined || patch.width !== undefined)) {
      const host = useProjectStore.getState().project.objects.find(
        (candidate) => isWallObject(candidate) && candidate.id === object.hostWallId
      );
      if (host && isWallObject(host)) {
        const pose = computeOpeningWorldPose(host, patch.offsetFromWallCenter ?? object.offsetFromWallCenter, patch.width ?? object.width);
        patch = { ...patch, x: pose.x, y: pose.y, rotation: pose.rotation, depth: pose.depth,
          offsetFromWallCenter: pose.clampedOffset };
      }
    }
    const objectRecord = object as unknown as Record<string, unknown>;
    const patchRecord = patch as Record<string, unknown>;
    const keys = Object.keys(patch);
    const hasChanges = keys.some((key) => {
      const before = objectRecord[key];
      const after = patchRecord[key];
      if (Array.isArray(before) && Array.isArray(after)) {
        return JSON.stringify(before) !== JSON.stringify(after);
      }
      return !Object.is(before, after);
    });
    if (!hasChanges) return true;

    if (object.type === "stairs") {
      const project = useProjectStore.getState().project;
      const candidate = { ...object, ...patch } as typeof object;
      const placement = resolveExistingStairPlacement(
        candidate, project.objects, project.floors, project.activeFloorId, project.layers
      );
      const floorId = candidate.fromFloorId ?? floorIdOfObject(candidate, project.activeFloorId);
      const furnitureCollision = project.objects.some((other) =>
        other.visible && (isFurnitureObject(other) || isLandscapeObject(other)) &&
        floorIdOfObject(other, project.activeFloorId) === floorId &&
        polygonsOverlap(placement.footprint, rectanglePolygon(other.x, other.y, other.width, other.depth, other.rotation))
      );
      const openingCollision = placement.warnings.find((warning) => warning.startsWith("Opening clearance overlaps"));
      const blocked = !placement.valid || !!openingCollision || furnitureCollision;
      const reason = placement.warnings[0] ??
        (furnitureCollision ? "The stair overlaps furniture or landscaping." : "The opening does not fit the connected slab.");
      if (blocked && !useEditorStore.getState().freePlacement) {
        toast.error(reason, { description: "Turn on Free Placement to keep intentional overlaps or stairs outside the slab." });
        setTransformRevision((revision) => revision + 1);
        return false;
      }
      if (blocked || placement.warnings.length) toast.warning(reason);
    }

    const before = Object.fromEntries(keys.map((key) => [key, objectRecord[key]])) as Partial<PlanObject>;
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand(
      [{ id: object.id, before, after: patch as Partial<PlanObject> }],
      `Transform ${object.name || object.type}`
    ));
    setTransformRevision((revision) => revision + 1);
    return true;
  };

  const commitObjectField = (id: string, field: TransformField, value: number) => {
    if (!Number.isFinite(value)) return;
    const project = useProjectStore.getState().project;
    const object = project.objects.find((candidate) => candidate.id === id);
    if (!isEditable3DObject(object)) return;
    if (isOpeningObject(object)) {
      const patch: Partial<PlanObject> & { offsetFromWallCenter?: number; sillHeight?: number } = {};
      if (field === "x") patch.offsetFromWallCenter = mmRound(value * 1000);
      if (field === "y") patch.sillHeight = Math.max(0, mmRound(value * 1000));
      if (field === "width") patch.width = Math.max(1, mmRound(value * 1000));
      if (field === "height") patch.height = Math.max(1, mmRound(value * 1000));
      commitObjectPatch(object, patch);
      return;
    }
    const floor = project.floors.find((candidate) => candidate.id === object.floorId) ??
      project.floors.find((candidate) => candidate.id === project.activeFloorId);
    const wallSlabEmbedMm = isWallObject(object)
      ? scene.walls.find((wall) => wall.id === object.id)?.floorSlabEmbedMm ?? 0
      : 0;
    const patch: Partial<PlanObject> & { points?: Point2D[] } = {};
    if (field === "x") patch.x = mmRound(value * 1000);
    if (field === "y") patch.elevationMm = mmRound(value * 1000 - (floor?.elevationMm ?? 0) + wallSlabEmbedMm);
    if (field === "z") patch.y = mmRound(value * 1000);
    if (field === "width") {
      const nextWidth = Math.max(1, mmRound(value * 1000));
      patch.width = nextWidth;
      if (isLandscapeObject(object) && object.type === "path" && object.points) {
        const factor = nextWidth / Math.max(1, object.width);
        patch.points = object.points.map((point) => ({ ...point, x: mmRound(point.x * factor) }));
      }
    }
    if (field === "height" && object.type !== "stairs") patch.height = Math.max(1, mmRound(value * 1000));
    if (field === "depth") {
      const nextDepth = Math.max(1, mmRound(value * 1000));
      patch.depth = nextDepth;
      if (isLandscapeObject(object) && object.type === "path" && object.points) {
        const factor = nextDepth / Math.max(1, object.depth);
        patch.points = object.points.map((point) => ({ ...point, y: mmRound(point.y * factor) }));
      }
    }
    if (field === "rotation") patch.rotation = value;
    commitObjectPatch(object, patch);
  };

  const commitObjectTransform = (id: string, transform: ObjectTransform) => {
    const project = useProjectStore.getState().project;
    const object = project.objects.find((candidate) => candidate.id === id);
    if (!isEditable3DObject(object)) return false;
    if (isOpeningObject(object)) {
      const host = project.objects.find((candidate) => isWallObject(candidate) && candidate.id === object.hostWallId);
      if (!host || !isWallObject(host)) return false;
      const renderedHost = scene.walls.find((wall) => wall.id === host.id);
      return commitObjectPatch(object, {
        offsetFromWallCenter: mmRound(transform.x * 1000),
        sillHeight: Math.max(0, mmRound(transform.y * 1000 + host.elevationMm - (renderedHost?.floorSlabEmbedMm ?? 0))),
        width: Math.max(1, mmRound(object.width * transform.scaleX)),
        height: Math.max(1, mmRound(object.height * transform.scaleY)),
      });
    }
    const floor = project.floors.find((candidate) => candidate.id === object.floorId) ??
      project.floors.find((candidate) => candidate.id === project.activeFloorId);
    const wallSlabEmbedMm = isWallObject(object)
      ? scene.walls.find((wall) => wall.id === object.id)?.floorSlabEmbedMm ?? 0
      : 0;
    const patch: Partial<PlanObject> & { points?: Point2D[] } = {
      x: mmRound(transform.x * 1000),
      y: -mmRound(transform.z * 1000),
      elevationMm: mmRound(transform.y * 1000 - (floor?.elevationMm ?? 0) + wallSlabEmbedMm),
      rotation: transform.rotationY * 180 / Math.PI,
      width: Math.max(1, mmRound(object.width * transform.scaleX)),
      depth: Math.max(1, mmRound(object.depth * transform.scaleZ)),
    };
    if (object.type === "roof" && object.autoElevation && Math.abs(transform.y*1000-exteriorBaseElevation(object,project.objects,project.floors,project.activeFloorId)) > 0.01) {
      Object.assign(patch, { autoElevation: false });
    }
    if (object.type !== "stairs") {
      patch.height = Math.max(1, mmRound(object.height * transform.scaleY));
    }
    if (isLandscapeObject(object) && object.type === "path" && object.points) {
      patch.points = object.points.map((point) => ({
        ...point,
        x: mmRound(point.x * transform.scaleX),
        y: mmRound(point.y * transform.scaleZ),
      }));
    }
    return commitObjectPatch(object, patch);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (target instanceof HTMLElement && (
        target.isContentEditable ||
        target.closest("input, textarea, select, [role='textbox']")
      )) return;

      const key = event.key.toLowerCase();
      const commandKey = event.ctrlKey || event.metaKey;
      if (key === "?" && !commandKey && !event.altKey && !event.repeat) {
        event.preventDefault();
        openShortcutGuide();
        return;
      }
      if (commandKey && !event.altKey) {
        if (key === "z") {
          event.preventDefault();
          if (event.shiftKey) actionRedo();
          else actionUndo();
          return;
        }
        if (key === "y") {
          event.preventDefault();
          actionRedo();
          return;
        }
      }

      if (commandKey || event.altKey || event.shiftKey) return;
      if (key === "delete" || key === "backspace") {
        const ids = walking ? (walkSelectedId ? [walkSelectedId] : []) : useEditorStore.getState().selectedIds;
        if (ids.length === 0) return;
        event.preventDefault();
        if (!event.repeat) delete3DObjects(ids);
        return;
      }
      if (walking || !selectedObjectId) return;
      const mode = key === "g" ? "translate" : key === "r" ? "rotate" : key === "s" ? "scale" : null;
      if (!mode) return;
      event.preventDefault();
      setTransformMode(mode);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [delete3DObjects, selectedObjectId, walking, walkSelectedId]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      (JSON.parse(diagnosticsSignature) as SceneDiagnostic[]).forEach((diagnostic) => {
        console.warn(`[EK Planner 3D] ${diagnostic.message}`);
      });
    }
  }, [diagnosticsSignature]);

  return (
    <section
      aria-label="3D interior viewer"
      data-testid="viewport-3d"
      aria-busy={!viewerReady}
      className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-[#F4F6F8]"
    >
      <Canvas
        frameloop="demand"
        onPointerMissed={(event) => {
          if (!walking && event.type === "click" && event.button === 0) {
            setSelectedObjectId(null);
          }
        }}
        shadows
        onCreated={({ gl }) => { gl.shadowMap.autoUpdate = false; }}
        dpr={[1, 1.5]}
        camera={{ position: [8, 7, 10], fov: 42, near: 0.05, far: 1000 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <CompassRotationTracker roseRef={compassRoseRef} />
        <CameraRig
          command={command}
          bounds={worldBounds}
          roomTargets={roomTargets}
          projectId={projectId}
          ready={hydrated}
          actionsRef={actionsRef}
          walking={walking}
        />
        {walkWorld && walkSpawn && walkStart && <WalkthroughCamera world={walkWorld} spawn={walkSpawn} spawnKey={walkStart}
          input={walkInput} onFloorReached={setWalkCurrentFloorId} onAim={setWalkAimedId} onPick={(id) => {
            if (id && electricalSwitches.has(id) && !studyOpen) flipSwitch(id);
            else setWalkSelectedId(id);
          }} />}
        <CanvasCaptureBridge actionsRef={actionsRef} />
        <Suspense fallback={<SceneLoadingSignal onReady={setSceneReady} />}>
          <SceneReadySignal onReady={setSceneReady} />
          <SceneRoot
            scene={scene}
            showCeilings={walking || showCeilings}
            showRoofs={walking || showRoofs}
            showFloorSurfaces={walking || showFloorSurfaces}
            showGroundPlatform={showGroundPlatform}
            showFurniture={showFurniture}
            showLabels={!walking && showLabels}
            doorsOpen={walking || doorsOpen}
            switchedLights={switchedLights}
            electricalSwitches={studyOpen ? new Map() : electricalSwitches}
            onElectricalToggle={flipSwitch}
            lighting={lighting}
            realSun={studyOpen ? realSun : undefined}
            wallMode={walking ? "full" : wallMode}
            selectedObjectId={walking ? (visibleWalkSelection ? walkSelectedId : null) : selectedObjectId}
            walking={walking}
            transformMode={transformMode}
            onSelectObject={setSelectedObjectId}
            onTransformCommit={commitObjectTransform}
            onTransformPreviewValidate={(id, transform) => {
              const object = objectById.get(id);
              if (!object) return false;
              if (freePlacement && !isOpeningObject(object) && object.type !== "fence") {
                return Object.values(transform).every(Number.isFinite);
              }
              return transformIsPlaceable(
                object,
                transform,
                objects,
                floors,
                activeFloorId,
                scene.walls,
                readSlabFootprints()
              );
            }}
            onTransformPreviewChange={(id, transform) => {
              if (!transform) {
                lastTransformPreviewAtRef.current = 0;
                setTransformPreview(null);
                return;
              }
              // TransformControls already moves the selected group. Only rebuild
              // the plan when the preview also changes other geometry.
              const object = objectById.get(id);
              if (!object || !(isWallObject(object) || isOpeningObject(object) || object.type === "stairs")) return;
              const now = performance.now();
              if (now - lastTransformPreviewAtRef.current < 34) return;
              lastTransformPreviewAtRef.current = now;
              setTransformPreview({ id, transform });
            }}
          />
        </Suspense>
      </Canvas>
      {!viewerReady && <ViewerLoading />}

      {!walking && <CompassOverlay
        roseRef={compassRoseRef}
        onClick={() => selectPreset("north")}
        className="absolute right-3 top-3 z-20"
      />}

      {!walking && selectedObject && (isExteriorObject(selectedObject) || selectedObject.type === "fence") && (
        <aside className="absolute inset-x-3 bottom-3 z-20 max-h-[62%] overflow-y-auto sm:inset-x-auto sm:right-3 sm:top-16 sm:bottom-20 sm:max-h-none sm:w-[18rem] rounded-xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white p-2">
            <div className="flex gap-1">{(["translate", "rotate", "scale"] as const).map((mode) => <button key={mode} aria-pressed={transformMode === mode} onClick={() => setTransformMode(mode)} className={`rounded px-2 py-1.5 text-2xs capitalize ${transformMode === mode ? "bg-blue-50 text-blue-700" : "text-slate-500"}`}>{mode === "translate" ? "Move" : mode}</button>)}</div>
            <button aria-label="Close selection" onClick={() => setSelectedObjectId(null)} className="px-2 text-slate-500">×</button>
          </div>
          {selectedObject.type === "fence" ? <FenceProperties object={selectedObject} in3D /> : <ExteriorProperties object={selectedObject} in3D />}
        </aside>
      )}
      {!walking && selectedObject && selectedObject.type !== "fence" && !isExteriorObject(selectedObject) && selectedFloor && (
        <ObjectTransformPanel
          key={`${selectedObject.id}:${transformRevision}:${selectedObject.x}:${selectedObject.y}:${selectedObject.elevationMm}:${selectedObject.width}:${selectedObject.height}:${selectedObject.depth}:${selectedObject.rotation}`}
          object={selectedObject}
          floorElevationMm={selectedFloor.elevationMm}
          floorSlabEmbedMm={selectedWallSlabEmbedMm}
          mode={transformMode}
          onModeChange={setTransformMode}
          onCommit={(field, value) => commitObjectField(selectedObject.id, field, value)}
          onClose={() => setSelectedObjectId(null)}
          onDelete={isLocked(selectedObject) ? undefined : () => delete3DObjects([selectedObject.id])}
        />
      )}
      {!walking && <>
      {!selectedObject && (
        <div className="pointer-events-none absolute right-3 top-[6.25rem] z-20 hidden w-[276px] sm:block max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white/90 p-3 text-xs text-slate-600 shadow-sm backdrop-blur">
          <div className="font-semibold text-slate-800">Edit in 3D</div>
          <p className="mt-1 leading-5">Select a wall or object, then use G to move, R to rotate, S to scale, or Delete to remove it. Ctrl+Z undoes changes.</p>
        </div>
      )}

      <div className="pointer-events-none absolute left-3 top-[5.75rem] z-20 flex flex-col items-start gap-1.5 sm:top-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="Focus on a floor"
              className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-white">
              <Layers className="h-3.5 w-3.5 text-slate-500" /> Floors
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[60vh] w-56 overflow-y-auto">
            <DropdownMenuItem onSelect={showAllFloors}>
              <span className="w-4">{floorDisplayMode === "all" && hiddenFloorIds.length === 0 && <Check className="h-3 w-3" />}</span>
              All floors
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {sortedFloors.map((floor) => (
              <DropdownMenuItem key={floor.id} onSelect={() => selectFloor(floor.id)}>
                <span className="w-4">{floorDisplayMode === "active" && displayedFloorId === floor.id && <Check className="h-3 w-3" />}</span>
                <span className="truncate">{floor.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="Focus on a room"
              className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-white">
              <PanelsTopLeft className="h-3.5 w-3.5 text-slate-500" /> Rooms
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[60vh] w-56 overflow-y-auto">
            {roomTargets.length === 0 && <DropdownMenuItem disabled>No rooms to focus on</DropdownMenuItem>}
            {roomTargets.map((room) => (
              <DropdownMenuItem key={room.id} onSelect={() => selectRoom(room)}>
                <span className="w-4 shrink-0">{command.roomId === room.id && <Check className="h-3 w-3" />}</span>
                <span className="min-w-0">
                  <span className="block truncate">{room.label}</span>
                  <span className="block truncate text-2xs text-slate-500">{floors.find((floor) => floor.id === room.floorId)?.name}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="3D visibility options"
              className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm hover:bg-white">
              <Settings2 className="h-3.5 w-3.5 text-slate-500" /> Visibility
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[60vh] w-56 overflow-y-auto">
            <DropdownMenuCheckboxItem checked={showFloorSurfaces} onCheckedChange={setShowFloorSurfaces}
              onSelect={(event) => event.preventDefault()}>Floor surfaces</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={showCeilings} onCheckedChange={setShowCeilings}
              onSelect={(event) => event.preventDefault()}>Ceilings</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={showRoofs} onCheckedChange={setShowRoofs}
              onSelect={(event) => event.preventDefault()}>Roofs</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={showGroundPlatform} onCheckedChange={setShowGroundPlatform}
              onSelect={(event) => event.preventDefault()}>Ground platform</DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <div className="px-2.5 py-1.5 text-2xs font-semibold text-slate-500">Visible levels</div>
            {sortedFloors.map((floor) => (
              <DropdownMenuCheckboxItem key={floor.id} checked={visibleFloorIds.includes(floor.id)}
                onCheckedChange={(checked) => {
                  if (checked) revealFloor(floor.id);
                  else setHiddenFloorIds((current) => current.includes(floor.id) ? current : [...current, floor.id]);
                }}
                onSelect={(event) => event.preventDefault()}>
                <span className="truncate">{floor.name}</span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <CameraDock preset={command.preset} ready={viewerReady} walkButtonRef={walkButtonRef}
        onPreset={selectPreset} onWalk={startWalkthrough} />

      {studyOpen && <SunStudyPanel
        study={study}
        sun={realSun}
        onClose={() => setStudyOpen(false)}
        onChange={patch => useProjectStore.getState().updateSettings({sunStudy: {...study, ...patch}})}
        onAdd={(side, height) => {
          const { project } = useProjectStore.getState();
          const neighbor = createNeighborBuilding(project, scene.bounds, side, height);
          useHistoryStore.getState().executeCommand(createAddObjectsCommand([neighbor], "Add neighbor building"));
          setSelectedObjectId(neighbor.id);
        }}
      />}

      <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-lg backdrop-blur">
          {LIGHTING_BUTTONS.map(({ preset, label, icon: Icon }) => (
            <button
              key={preset}
              type="button"
              onClick={() => { setStudyOpen(false); setLighting(preset); }}
              aria-pressed={!studyOpen && lighting === preset}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                !studyOpen && lighting === preset
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}

          <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

          <button type="button" aria-pressed={studyOpen}
            className="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium hover:bg-slate-100 aria-pressed:bg-amber-100"
            onClick={() => {
              if (!studyOpen) {
                setWallMode("full");
                setShowRoofs(true);
                setShowCeilings(true);
                showAllFloors();
              }
              setStudyOpen(!studyOpen);
            }}>
            <Sun className="h-3.5 w-3.5" />Sun Study
          </button>

          <DropdownMenu open={viewerReady && powerPreviewOpen} onOpenChange={setPowerPreviewOpen}>
            <DropdownMenuTrigger asChild>
              <button type="button" className="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> Lights &amp; power
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="max-h-[min(60vh,26rem)] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto">
              {!studyOpen && topology.boards.length > 0 && <>
                <div className="px-2 py-1.5 text-xs font-semibold text-slate-700">Power preview</div>
                <DropdownMenuCheckboxItem checked={!breakersOff.has(MAIN_SUPPLY_KEY)}
                  onCheckedChange={() => flipBreaker(MAIN_SUPPLY_KEY)} onSelect={(event) => event.preventDefault()}
                  className="font-semibold">
                  Main supply <span className="ml-auto text-xs font-normal text-slate-500">
                    {topology.boards.length} {topology.boards.length === 1 ? "board" : "boards"}
                  </span>
                </DropdownMenuCheckboxItem>
                <p className="px-2 py-1 text-xs text-slate-600">Turn this off to cut power to lights on every board. Turn off a board or circuit to test just that group.</p>
                {topology.boards.map((board) => {
                  const noSupply = breakersOff.has(MAIN_SUPPLY_KEY) || breakersOff.has(board.powerKey);
                  return <div key={board.id}>
                    <DropdownMenuCheckboxItem checked={!breakersOff.has(board.powerKey)}
                      onCheckedChange={() => flipBreaker(board.powerKey)} onSelect={(event) => event.preventDefault()}
                      className="font-medium">
                      <span className="min-w-0 break-words">{board.name}</span>
                      <span className="ml-auto shrink-0 text-xs font-normal text-slate-500">{noSupply ? "No power" : "Powered"}</span>
                    </DropdownMenuCheckboxItem>
                    {board.circuits.map((circuit) => (
                      <DropdownMenuCheckboxItem key={circuit.powerKey} checked={!breakersOff.has(circuit.powerKey)}
                        onCheckedChange={() => flipBreaker(circuit.powerKey)} onSelect={(event) => event.preventDefault()}
                        aria-label={`${board.name}: ${circuit.name}`}
                        className="ml-3">
                        <span className="min-w-0 break-words">{circuit.name}</span>
                        <span className="ml-auto shrink-0 text-xs text-slate-500">
                          {circuit.lightCount} {circuit.lightCount === 1 ? "light" : "lights"}
                        </span>
                      </DropdownMenuCheckboxItem>
                    ))}
                  </div>;
                })}
                <DropdownMenuSeparator />
              </>}
              {!studyOpen && <div className="px-2 py-1.5 text-xs font-semibold text-slate-700">Wall switches</div>}
              {studyOpen ? (
                <p className="p-2 text-xs text-slate-600">Exit Sun Study to preview artificial lights.</p>
              ) : visibleSwitches.length === 0 ? (
                <p className="p-2 text-xs leading-relaxed text-slate-600">No linked switches in view. In 2D, place one under Annotate → Electrical and link it to a light.</p>
              ) : visibleSwitches.map(({ object, count }) => (
                <DropdownMenuCheckboxItem key={object.id} checked={electricalSwitches.get(object.id) === true}
                  onCheckedChange={() => flipSwitch(object.id)} onSelect={(event) => event.preventDefault()}
                  className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">{object.name}</span>
                  <span className="shrink-0 text-xs text-slate-500">{count} {count === 1 ? "light" : "lights"}</span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {WALL_MODE_BUTTONS.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              onClick={() => setWallMode(mode)}
              aria-pressed={wallMode === mode}
              className={`shrink-0 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                wallMode === mode
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}

          <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

          <button
            type="button"
            onClick={() => setShowFurniture((current) => !current)}
            aria-pressed={showFurniture}
            className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              showFurniture ? "bg-slate-100 text-slate-800" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${showFurniture ? "bg-slate-700" : "bg-slate-300"}`} />
            <Sofa className="h-3.5 w-3.5" />
            Furniture
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((current) => !current)}
            aria-pressed={showLabels}
            className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              showLabels ? "bg-slate-100 text-slate-800" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${showLabels ? "bg-slate-700" : "bg-slate-300"}`} />
            <Tags className="h-3.5 w-3.5" />
            Labels
          </button>
          <button
            type="button"
            onClick={() => setDoorsOpen((current) => !current)}
            aria-pressed={doorsOpen}
            className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              doorsOpen ? "bg-slate-100 text-slate-800" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${doorsOpen ? "bg-slate-700" : "bg-slate-300"}`} />
            <DoorOpen className="h-3.5 w-3.5" />
            Doors open
          </button>

          <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

          <button
            type="button"
            onClick={saveCurrentView}
            className="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Save className="h-3.5 w-3.5" />
            Save view
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="shrink-0 rounded-md px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                Saved views
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top">
              {savedViews.length === 0 ? (
                <DropdownMenuItem disabled>No saved views yet</DropdownMenuItem>
              ) : savedViews.map((view) => (
                <DropdownMenuItem
                  key={view.id}
                  onClick={() => {
                    actionsRef.current.restoreCameraSnapshot?.(view.camera);
                    setLighting(view.lighting);
                    setWallMode(view.wallMode);
                    setShowFurniture(view.showFurniture);
                    setShowLabels(view.showLabels);
                    setDoorsOpen(view.doorsOpen);
                    setShowCeilings(view.showCeilings);
                    setShowRoofs(view.showRoofs ?? true);
                    setShowFloorSurfaces(view.showFloorSurfaces ?? true);
                  }}
                >
                  {view.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {isArchitect && (
            <>
              <button
                type="button"
                onClick={() => captureImage(1)}
                className="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                <CameraIcon className="h-3.5 w-3.5" />
                Screenshot
              </button>
              <button
                type="button"
                onClick={() => captureImage(2)}
                className="flex shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Render
              </button>
            </>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="More 3D viewer options"
                className="shrink-0 rounded-md px-2.5 py-2 text-slate-600 transition-colors hover:bg-slate-100"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top">
              <DropdownMenuItem onClick={() => selectPreset("reset")}>
                <CameraIcon className="h-3.5 w-3.5" />
                Focus whole plan
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={resetViewerOptions}>
                Reset viewer options
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={savedViews.length === 0}
                onClick={() => {
                  setSavedViews([]);
                  try {
                    localStorage.removeItem(savedViewsStorageKey);
                  } catch {
                    // The current session still clears even when storage is unavailable.
                  }
                }}
              >
                Clear saved views
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border border-slate-200 bg-white/90 px-2.5 py-1.5 text-2xs text-slate-600 shadow-sm">
        <span className="font-medium text-slate-800">{scene.floorName}</span>
        <span className="mx-2 text-slate-300">·</span>
        {freePlacement ? "Free placement" : "3D editor"}
      </div>

      <div className="pointer-events-none absolute bottom-3 right-3 z-10 hidden rounded-md bg-slate-900/75 sm:block px-2.5 py-1.5 text-2xs text-white/90">
        Drag to orbit · Right-drag to pan · Scroll to zoom
      </div>
      </>}
      {walkStart && <WalkthroughHud input={walkInput} floors={sortedFloors} floorId={walkCurrentFloorId ?? walkStart.floorId}
        onFloorChange={changeWalkFloor} onExit={exitWalkthrough}
        aimed={describeWalkTarget(walkAimedId)} selected={visibleWalkSelection}
        onDelete={() => { if (walkSelectedId) delete3DObjects([walkSelectedId]); }} />}
    </section>
  );
}
