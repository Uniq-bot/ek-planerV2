"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { ComponentRef } from "react";
import { Camera as CameraIcon, Check, ChevronDown, DoorOpen, Layers, MoreHorizontal, Moon, Save, Sofa, Sparkles, Sun, Sunrise, Tags } from "lucide-react";
import { PerspectiveCamera, Vector2, Vector3 } from "three";
import { useProjectStore } from "@/store/projectStore";
import {
  deriveSceneModel,
  type SceneBounds,
  type SceneDiagnostic,
  type SceneLoopFloor,
  type SceneRoom,
} from "@/lib/3d/sceneModel";
import { SceneRoot } from "./SceneRoot";
import type { LightingPreset, WallViewMode } from "./viewerTypes";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type CameraPreset = "perspective" | "top" | "front" | "reset";
type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

interface CameraCommand {
  preset: CameraPreset;
  revision: number;
  roomId?: string;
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

interface CameraSnapshot {
  position: Vec3Tuple;
  target: Vec3Tuple;
  up: Vec3Tuple;
}

interface SavedCameraView {
  id: string;
  name: string;
  camera: CameraSnapshot;
  lighting: LightingPreset;
  wallMode: WallViewMode;
  showFurniture: boolean;
  showLabels: boolean;
  doorsOpen: boolean;
  showCeilings: boolean;
}

interface ViewerActions {
  getCameraSnapshot?: () => CameraSnapshot | null;
  restoreCameraSnapshot?: (snapshot: CameraSnapshot) => void;
  captureImage?: (scale: number) => void;
}

type ViewerActionsRef = { current: ViewerActions };

interface RoomFocusTarget {
  id: string;
  label: string;
  title: string;
  bounds: SceneBounds;
  center: [number, number, number];
}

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
    typeof candidate.showCeilings === "boolean";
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
    camera.up.set(0, 0, 1);
    camera.position.set(target[0], target[1] + distance, target[2]);
  } else if (preset === "front") {
    camera.position.set(target[0], target[1] + distance * 0.06, target[2] + distance);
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

function getRoomBounds(
  room: Pick<
    SceneRoom,
    "xMm" | "yMm" | "floorElevationMm" | "ceilingElevationMm" | "elevationMm" | "widthMm" | "depthMm" | "rotationRad"
  > & Partial<Pick<SceneRoom, "footprint">>
): SceneBounds {
  if (room.footprint?.length) {
    const xs = room.footprint.map((point) => point.x / 1000);
    const zs = room.footprint.map((point) => -point.y / 1000);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min((room.floorElevationMm + room.elevationMm) / 1000, room.ceilingElevationMm / 1000),
      maxY: Math.max((room.floorElevationMm + room.elevationMm) / 1000, room.ceilingElevationMm / 1000),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  }

  const cos = Math.abs(Math.cos(room.rotationRad));
  const sin = Math.abs(Math.sin(room.rotationRad));
  const halfWidth = (cos * room.widthMm + sin * room.depthMm) / 2000;
  const halfDepth = (sin * room.widthMm + cos * room.depthMm) / 2000;
  const floorY = (room.floorElevationMm + room.elevationMm) / 1000;
  const ceilingY = room.ceilingElevationMm / 1000;
  const centerX = room.xMm / 1000;
  const centerZ = -room.yMm / 1000;

  return {
    minX: centerX - halfWidth,
    maxX: centerX + halfWidth,
    minY: Math.min(floorY, ceilingY),
    maxY: Math.max(floorY, ceilingY),
    minZ: centerZ - halfDepth,
    maxZ: centerZ + halfDepth,
  };
}

function getLoopBounds(loop: SceneLoopFloor): SceneBounds {
  const xs = loop.points.map((point) => point.x / 1000);
  const zs = loop.points.map((point) => -point.y / 1000);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: loop.floorElevationMm / 1000,
    maxY: loop.ceilingElevationMm / 1000,
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

function animateCameraToBounds(
  camera: PerspectiveCamera,
  controls: OrbitControlsHandle,
  bounds: SceneBounds,
  center: [number, number, number],
  transitionRef: { current: CameraTransition | null }
) {
  const target = new Vector3(...center);
  const distance = fitDistance(camera, bounds);
  const directionLength = Math.hypot(0.78, 0.72, 1);
  const scale = distance / directionLength;
  const destination = new Vector3(
    target.x + 0.78 * scale,
    target.y + 0.72 * scale,
    target.z + scale
  );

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
  actionsRef,
}: {
  command: CameraCommand;
  bounds: SceneBounds;
  roomTargets: RoomFocusTarget[];
  actionsRef: ViewerActionsRef;
}) {
  const camera = useThree((state) => state.camera);
  const controlsRef = useRef<OrbitControlsHandle | null>(null);
  const transitionRef = useRef<CameraTransition | null>(null);
  const focusedRoom = roomTargets.find((target) => target.id === command.roomId);
  const focusedRoomBounds = focusedRoom?.bounds ?? null;
  const focusedRoomCenter = focusedRoom?.center ?? null;
  const { minX, maxX, minY, maxY, minZ, maxZ } = bounds;

  // Fit the scene when its bounds change, or smoothly refocus the selected room.
  useEffect(() => {
    const controls = controlsRef.current;
    if (camera instanceof PerspectiveCamera && controls) {
      if (focusedRoomBounds && focusedRoomCenter) {
        animateCameraToBounds(camera, controls, focusedRoomBounds, focusedRoomCenter, transitionRef);
      } else {
        transitionRef.current = null;
        applyCameraPreset(camera, controls, { minX, maxX, minY, maxY, minZ, maxZ }, command.preset);
      }
    }
  }, [
    camera,
    command.revision,
    command.preset,
    command.roomId,
    focusedRoomBounds,
    focusedRoomCenter,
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

    actionsRef.current.getCameraSnapshot = () => {
      const currentControls = controlsRef.current;
      if (!currentControls) return null;
      return {
        position: camera.position.toArray() as Vec3Tuple,
        target: currentControls.target.toArray() as Vec3Tuple,
        up: camera.up.toArray() as Vec3Tuple,
      };
    };
    actionsRef.current.restoreCameraSnapshot = (snapshot) => {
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
    };

    return () => {
      delete actionsRef.current.getCameraSnapshot;
      delete actionsRef.current.restoreCameraSnapshot;
    };
  }, [actionsRef, camera]);

  useFrame((_, delta) => {
    const transition = transitionRef.current;
    const controls = controlsRef.current;
    if (!(camera instanceof PerspectiveCamera) || !controls || !transition) return;

    transition.elapsed += delta;
    const progress = Math.min(transition.elapsed / transition.duration, 1);
    const easedProgress = progress * progress * (3 - 2 * progress);
    camera.position.lerpVectors(transition.fromPosition, transition.toPosition, easedProgress);
    controls.target.lerpVectors(transition.fromTarget, transition.toTarget, easedProgress);
    camera.up.lerpVectors(transition.fromUp, transition.toUp, easedProgress).normalize();
    controls.update();

    if (progress === 1) transitionRef.current = null;
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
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

    actionsRef.current.captureImage = captureImage;
    return () => {
      if (actionsRef.current.captureImage === captureImage) {
        delete actionsRef.current.captureImage;
      }
    };
  }, [actionsRef, camera, gl, scene]);

  return null;
}

const VIEW_BUTTONS: Array<{ preset: CameraPreset; label: string }> = [
  { preset: "perspective", label: "Perspective" },
  { preset: "top", label: "Top" },
  { preset: "front", label: "Front" },
  { preset: "reset", label: "Reset" },
];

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

export function Viewer3DWorkspace() {
  const projectId = useProjectStore((state) => state.project.id);
  const objects = useProjectStore((state) => state.project.objects);
  const layers = useProjectStore((state) => state.project.layers);
  const floors = useProjectStore((state) => state.project.floors);
  const activeFloorId = useProjectStore((state) => state.project.activeFloorId);
  const [floorDisplayMode, setFloorDisplayMode] = useState<"all" | "active">("all");
  const [hiddenFloorIds, setHiddenFloorIds] = useState<string[]>([]);
  const visibleFloorIds = useMemo(
    () => floors
      .filter((floor) => floorDisplayMode === "all" || floor.id === activeFloorId)
      .filter((floor) => !hiddenFloorIds.includes(floor.id))
      .map((floor) => floor.id),
    [floors, floorDisplayMode, activeFloorId, hiddenFloorIds]
  );
  const scene = useMemo(
    () => deriveSceneModel({ objects, layers, floors, activeFloorId, visibleFloorIds }),
    [objects, layers, floors, activeFloorId, visibleFloorIds]
  );
  const roomTargets = useMemo<RoomFocusTarget[]>(() => [
    ...scene.rooms.map((room, index) => ({
      id: `room:${room.id}`,
      label: room.name || `Room ${index + 1}`,
      title: room.name,
      bounds: getRoomBounds(room),
      center: [
        room.xMm / 1000,
        ((room.floorElevationMm + room.elevationMm) + room.ceilingElevationMm) / 2000,
        -room.yMm / 1000,
      ] as [number, number, number],
    })),
    ...scene.loopFloors.map((loop) => ({
      id: `loop:${loop.id}`,
      label: loop.name,
      title: loop.name,
      bounds: getLoopBounds(loop),
      center: [
        loop.centerXMm / 1000,
        (loop.floorElevationMm + loop.ceilingElevationMm) / 2000,
        -loop.centerYMm / 1000,
      ] as [number, number, number],
    })),
  ], [scene.rooms, scene.loopFloors]);

  const actionsRef = useRef<ViewerActions>({});
  const [command, setCommand] = useState<CameraCommand>({ preset: "perspective", revision: 0 });
  const [showCeilings, setShowCeilings] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>("day");
  const [wallMode, setWallMode] = useState<WallViewMode>("cutaway");
  const [showFurniture, setShowFurniture] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [savedViews, setSavedViews] = useState<SavedCameraView[]>([]);
  const savedViewsStorageKey = `ekplanner:3d-saved-views:${projectId}`;
  const activeFloor = floors.find((floor) => floor.id === activeFloorId) ?? floors[0];

  useEffect(() => {
    try {
      const stored = localStorage.getItem(savedViewsStorageKey);
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      // Read browser-only saved views after hydration to keep server output deterministic.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSavedViews(Array.isArray(parsed) ? parsed.filter(isSavedCameraView) : []);
    } catch {
      setSavedViews([]);
    }
  }, [savedViewsStorageKey]);

  const selectPreset = (preset: CameraPreset) =>
    setCommand((current) => ({ preset, revision: current.revision + 1 }));
  const selectRoom = (roomId: string) =>
    setCommand((current) => ({ preset: "perspective", roomId, revision: current.revision + 1 }));
  const saveCurrentView = () => {
    const camera = actionsRef.current.getCameraSnapshot?.();
    if (!camera) return;
    const next = [
      ...savedViews,
      {
        id: `${Date.now()}-${savedViews.length}`,
        name: `View ${savedViews.length + 1}`,
        camera,
        lighting,
        wallMode,
        showFurniture,
        showLabels,
        doorsOpen,
        showCeilings,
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
    setShowLabels(true);
    setDoorsOpen(false);
    setShowCeilings(false);
    setFloorDisplayMode("all");
    setHiddenFloorIds([]);
    selectPreset("reset");
  };
  const captureImage = (scale: number) => actionsRef.current.captureImage?.(scale);
  const diagnosticsSignature = JSON.stringify(scene.diagnostics);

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
      className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-[#F4F6F8]"
    >
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [8, 7, 10], fov: 42, near: 0.05, far: 1000 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <CameraRig command={command} bounds={scene.bounds} roomTargets={roomTargets} actionsRef={actionsRef} />
        <CanvasCaptureBridge actionsRef={actionsRef} />
        <Suspense fallback={null}>
          <SceneRoot
            scene={scene}
            showCeilings={showCeilings}
            showFurniture={showFurniture}
            showLabels={showLabels}
            doorsOpen={doorsOpen}
            lighting={lighting}
            wallMode={wallMode}
          />
        </Suspense>
      </Canvas>

      <div className="pointer-events-none absolute left-3 top-3 z-10">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Choose floors to show in 3D"
              className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm backdrop-blur transition-colors hover:bg-white"
            >
              <Layers className="h-3.5 w-3.5 text-slate-500" />
              <span>Floors</span>
              <span className="text-slate-400">
                {floorDisplayMode === "active" ? activeFloor?.name ?? "This floor" : "All floors"}
              </span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">In 3D</div>
            <DropdownMenuItem onSelect={() => setFloorDisplayMode("all")}>
              <span className="flex h-3.5 w-3.5 items-center justify-center">
                {floorDisplayMode === "all" && <Check className="h-3 w-3" />}
              </span>
              All floors
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setFloorDisplayMode("active")}>
              <span className="flex h-3.5 w-3.5 items-center justify-center">
                {floorDisplayMode === "active" && <Check className="h-3 w-3" />}
              </span>
              This floor only
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500">Show floors</div>
            {[...floors]
              .sort((a, b) => b.elevationMm - a.elevationMm)
              .map((floor) => (
                <DropdownMenuCheckboxItem
                  key={floor.id}
                  checked={
                    !hiddenFloorIds.includes(floor.id) &&
                    (floorDisplayMode === "all" || floor.id === activeFloorId)
                  }
                  onCheckedChange={(checked) => {
                    setHiddenFloorIds((current) => checked
                      ? current.filter((id) => id !== floor.id)
                      : current.includes(floor.id) ? current : [...current, floor.id]
                    );
                    if (checked && floorDisplayMode === "active" && floor.id !== activeFloorId) {
                      setFloorDisplayMode("all");
                    }
                  }}
                  onSelect={(event) => event.preventDefault()}
                  className="justify-between"
                >
                  <span>{floor.name}</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {floor.elevationMm === 0
                      ? "±0 cm"
                      : `${floor.elevationMm > 0 ? "+" : "−"}${Math.round(Math.abs(floor.elevationMm) / 10)} cm`}
                  </span>
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="pointer-events-none absolute left-1/2 top-3 z-10 flex flex-col items-center -translate-x-1/2">
        <div className="pointer-events-auto flex w-fit items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
          {VIEW_BUTTONS.map(({ preset, label }) => (
            <button
              key={preset}
              type="button"
              onClick={() => selectPreset(preset)}
              aria-pressed={command.preset === preset}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                command.preset === preset
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200" />
          <button
            type="button"
            onClick={() => setShowCeilings((current) => !current)}
            aria-label="Show ceilings"
            aria-pressed={showCeilings}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              showCeilings
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            Ceilings
          </button>
        </div>
        {roomTargets.length > 0 && (
          <div
            role="group"
            aria-label="Focus on a room"
            className="pointer-events-auto mt-2 flex max-w-[90vw] items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur"
          >
            {roomTargets.map((target) => (
              <button
                key={target.id}
                type="button"
                onClick={() => selectRoom(target.id)}
                aria-label={`Focus on ${target.label}${target.title && target.title !== target.label ? `: ${target.title}` : ""}`}
                aria-pressed={command.roomId === target.id}
                title={target.title}
                className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  command.roomId === target.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {target.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-lg backdrop-blur">
          {LIGHTING_BUTTONS.map(({ preset, label, icon: Icon }) => (
            <button
              key={preset}
              type="button"
              onClick={() => setLighting(preset)}
              aria-pressed={lighting === preset}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                lighting === preset
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}

          <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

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
                  }}
                >
                  {view.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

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

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border border-slate-200 bg-white/90 px-2.5 py-1.5 text-[11px] text-slate-600 shadow-sm">
        <span className="font-medium text-slate-800">{scene.floorName}</span>
        <span className="mx-2 text-slate-300">·</span>
        Viewer only
      </div>

      <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-md bg-slate-900/75 px-2.5 py-1.5 text-[10px] text-white/90">
        Drag to orbit · Right-drag to pan · Scroll to zoom
      </div>
    </section>
  );
}
