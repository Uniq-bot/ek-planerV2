"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { ComponentRef } from "react";
import { PerspectiveCamera } from "three";
import { useProjectStore } from "@/store/projectStore";
import { deriveSceneModel, type SceneBounds } from "@/lib/3d/sceneModel";
import { SceneRoot } from "./SceneRoot";

type CameraPreset = "perspective" | "top" | "front" | "reset";
type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

interface CameraCommand {
  preset: CameraPreset;
  revision: number;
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

function CameraRig({
  command,
  bounds,
}: {
  command: CameraCommand;
  bounds: SceneBounds;
}) {
  const camera = useThree((state) => state.camera);
  const controlsRef = useRef<OrbitControlsHandle | null>(null);
  const { minX, maxX, minY, maxY, minZ, maxZ } = bounds;

  // Fit after project hydration or a meaningful scene-bound change, while leaving the
  // camera alone when the scene changes only in color or material.
  useEffect(() => {
    const controls = controlsRef.current;
    if (camera instanceof PerspectiveCamera && controls) {
      applyCameraPreset(
        camera,
        controls,
        { minX, maxX, minY, maxY, minZ, maxZ },
        command.preset
      );
    }
  }, [
    camera,
    command,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
  ]);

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

const VIEW_BUTTONS: Array<{ preset: CameraPreset; label: string }> = [
  { preset: "perspective", label: "Perspective" },
  { preset: "top", label: "Top" },
  { preset: "front", label: "Front" },
  { preset: "reset", label: "Reset" },
];

export function Viewer3DWorkspace() {
  const objects = useProjectStore((state) => state.project.objects);
  const layers = useProjectStore((state) => state.project.layers);
  const floors = useProjectStore((state) => state.project.floors);
  const activeFloorId = useProjectStore((state) => state.project.activeFloorId);
  const scene = useMemo(
    () => deriveSceneModel({ objects, layers, floors, activeFloorId }),
    [objects, layers, floors, activeFloorId]
  );

  const [command, setCommand] = useState<CameraCommand>({ preset: "perspective", revision: 0 });
  const selectPreset = (preset: CameraPreset) =>
    setCommand((current) => ({ preset, revision: current.revision + 1 }));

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
        <CameraRig command={command} bounds={scene.bounds} />
        <Suspense fallback={null}>
          <SceneRoot scene={scene} />
        </Suspense>
      </Canvas>

      <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur">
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
