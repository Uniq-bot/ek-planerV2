"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TransformControls } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import type { Euler, Material, Mesh } from "three";
import { BoxHelper, CanvasTexture, Object3D, SRGBColorSpace, Vector3 } from "three";
import {
  CeilingSurfaces,
  RoomFloors,
  LoopFloors,
  StructuralSlabs,
} from "./FloorScene";
import { GroundPlatform } from "./GroundPlatform";
import { WallScene } from "./WallScene";
import { OpeningScene } from "./OpeningScene";
import { ElectricalScene } from "./ElectricalScene";
import { FurnitureScene } from "./FurnitureScene";
import { StructureScene } from "./StructureScene";
import { ExteriorScene } from "./ExteriorScene";
import { FenceScene } from "./FenceScene";
import { LandscapeScene } from "./LandscapeScene";
import type { getStudySun } from "@/lib/3d/sunStudy";
import { modelToWorldBounds, PLAN_MESH_SCALE, planYToWorldZ } from "@/lib/3d/planOrientation";
import type { SceneModel } from "@/lib/3d/sceneModel";
import type { LightingPreset, WallViewMode } from "./viewerTypes";
import { addSelectionTargets, resolveSceneClick } from "@/lib/3d/selection";

function SelectionHighlight({ object }: { object: Object3D }) {
  const helper = useMemo(() => new BoxHelper(object, "#0284C7"), [object]);
  useEffect(() => () => {
    helper.geometry.dispose();
    helper.material.dispose();
  }, [helper]);
  useFrame(() => helper.update());
  return <primitive object={helper} raycast={() => null} />;
}

function RoomLabel({
  label,
  position,
}: {
  label: string;
  position: [number, number, number];
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) return null;

    context.fillStyle = "rgba(255, 255, 255, 0.94)";
    context.strokeStyle = "rgba(148, 163, 184, 0.8)";
    context.lineWidth = 4;
    context.beginPath();
    context.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 22);
    context.fill();
    context.stroke();
    context.fillStyle = "#334155";
    context.font = "600 44px Arial, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(label, canvas.width / 2, canvas.height / 2);

    const nextTexture = new CanvasTexture(canvas);
    nextTexture.colorSpace = SRGBColorSpace;
    nextTexture.needsUpdate = true;
    return nextTexture;
  }, [label]);
  const width = Math.max(0.8, label.length * 0.115 + 0.32);

  useEffect(() => {
    return () => texture?.dispose();
  }, [texture]);

  if (!texture) return null;
  return (
    <sprite position={position} scale={[width, 0.25, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

function RoomLabels({ scene }: { scene: SceneModel }) {
  return (
    <>
      {scene.rooms.filter((room) => !room.manualFloor).map((room) => (
        <RoomLabel
          key={`room-label:${room.id}`}
          label={room.name}
          position={[
            room.xMm / 1000,
            (room.floorElevationMm + room.elevationMm) / 1000 + 0.08,
            planYToWorldZ(room.yMm),
          ]}
        />
      ))}
      {scene.loopFloors.map((loop) => (
        <RoomLabel
          key={`loop-label:${loop.id}`}
          label={loop.name}
          position={[
            loop.centerXMm / 1000,
            loop.floorElevationMm / 1000 + 0.08,
            planYToWorldZ(loop.centerYMm),
          ]}
        />
      ))}
    </>
  );
}

function findObjectByPlanId(root: Object3D, id: string): Object3D | null {
  if (root.userData.planObjectId === id) return root;
  for (const child of root.children) {
    const result = findObjectByPlanId(child, id);
    if (result) return result;
  }
  return null;
}

interface DragTransformSnapshot {
  position: Vector3;
  rotation: Euler;
  scale: Vector3;
}

interface DragTintEntry {
  mesh: Mesh;
  original: Material | Material[];
  tinted: Material[];
}

function tintDragMaterials(entries: DragTintEntry[], color: string) {
  entries.forEach(({ tinted }) => tinted.forEach((material) => {
    const previewMaterial = material as Material & {
      color?: { set: (value: string) => void };
      emissive?: { set: (value: string) => void };
      transparent: boolean;
      opacity: number;
      depthWrite: boolean;
    };
    previewMaterial.color?.set(color);
    previewMaterial.emissive?.set(color);
    previewMaterial.transparent = true;
    previewMaterial.opacity = 0.48;
    previewMaterial.depthWrite = false;
    previewMaterial.needsUpdate = true;
  }));
}

function beginDragTint(object: Object3D): DragTintEntry[] {
  const entries: DragTintEntry[] = [];
  object.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const original = mesh.material;
    const tinted = (Array.isArray(original) ? original : [original]).map((material) => material.clone());
    mesh.material = Array.isArray(original) ? tinted : tinted[0];
    entries.push({ mesh, original, tinted });
  });
  return entries;
}

function endDragTint(entries: DragTintEntry[]) {
  entries.forEach(({ mesh, original, tinted }) => {
    mesh.material = original;
    tinted.forEach((material) => material.dispose());
  });
}

function StudyDirectLight({sun, center, radius}: {
  sun: ReturnType<typeof getStudySun>; center: [number, number, number]; radius: number;
}) {
  const target = useMemo(() => new Object3D(), []);
  if (!sun.aboveHorizon) return null;
  const [x, y, z] = center;
  const [dx, dy, dz] = sun.direction;
  const distance = radius * 3;
  return <>
    <primitive object={target} position={center} />
    <directionalLight
      position={[x + dx*distance, y + dy*distance, z + dz*distance]}
      target={target}
      color={sun.elevationDeg < 12 ? "#FFE0AD" : "#FFF5E5"}
      intensity={1.7 + .6 * dy}
      castShadow
      shadow-mapSize-width={2048} shadow-mapSize-height={2048}
      shadow-bias={-0.00015} shadow-normalBias={0.016}
    >
      <orthographicCamera attach="shadow-camera" args={[-radius, radius, radius, -radius, 0.1, radius * 7]} />
    </directionalLight>
  </>;
}

export function SceneRoot({
  scene,
  showCeilings,
  showRoofs,
  showFloorSurfaces,
  showGroundPlatform,
  showFurniture,
  showLabels,
  doorsOpen,
  lighting,
  realSun,
  wallMode,
  selectedObjectId,
  walking,
  transformMode,
  onSelectObject,
  switchedLights,
  electricalSwitches,
  onElectricalToggle,
  onTransformCommit,
  onTransformPreviewValidate,
  onTransformPreviewChange,
}: {
  scene: SceneModel;
  showCeilings: boolean;
  showRoofs: boolean;
  showFloorSurfaces: boolean;
  showGroundPlatform: boolean;
  showFurniture: boolean;
  showLabels: boolean;
  doorsOpen: boolean;
  lighting: LightingPreset;
  realSun?: ReturnType<typeof getStudySun>;
  wallMode: WallViewMode;
  selectedObjectId: string | null;
  walking: boolean;
  transformMode: "translate" | "rotate" | "scale";
  switchedLights: ReadonlySet<string>;
  electricalSwitches: ReadonlyMap<string, boolean>;
  onElectricalToggle: (id: string) => void;
  onSelectObject: (id: string | null) => void;
  onTransformCommit: (id: string, transform: {
    x: number;
    y: number;
    z: number;
    rotationY: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
  }) => boolean;
  onTransformPreviewValidate: (id: string, transform: {
    x: number;
    y: number;
    z: number;
    rotationY: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
  }) => boolean;
  onTransformPreviewChange: (id: string, transform: {
    x: number;
    y: number;
    z: number;
    rotationY: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
  } | null) => void;
}) {
  const threeScene = useThree((state) => state.scene);
  const shadowsDirty = useRef(true);
  // Orbit and walkthrough move the camera, not the sun. Reuse the shadow
  // pass until a scene commit, a gizmo move, or a cutaway visibility change.
  useLayoutEffect(() => { shadowsDirty.current = true; });
  useFrame(({ gl }) => {
    if (shadowsDirty.current) {
      gl.shadowMap.needsUpdate = true;
      shadowsDirty.current = false;
    }
  });
  const visibleFurniture = useMemo(() => showFurniture ? scene.furniture : scene.furniture.filter((item) => item.category === "lighting"),
    [scene.furniture, showFurniture]);
  useEffect(() => walking ? undefined : addSelectionTargets(threeScene, new Set([
    ...visibleFurniture.map((item) => item.id),
    ...scene.structures.map((item) => item.id),
    ...scene.landscape.filter((item) => item.type !== "path").map((item) => item.id),
    ...scene.walls.flatMap((wall) => wall.openings.map((opening) => opening.id)),
  ])), [threeScene, scene, visibleFurniture, showRoofs, walking]);
  const [selectedObject, setSelectedObject] = useState<Object3D | null>(null);
  useLayoutEffect(() => {
    // Resolve after child groups mount, including a selection carried over from 2D.
    // The mounted Three.js graph is external state and is available only after the commit.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedObject(selectedObjectId ? findObjectByPlanId(threeScene, selectedObjectId) : null);
  }, [selectedObjectId, threeScene, scene, showRoofs, showFurniture]);
  const selectedExteriorItem = scene.exteriors.find((item) => item.object.id === selectedObjectId);
  const selectedExterior = Boolean(selectedExteriorItem);
  const selectedFenceItem = scene.fences.find((item) => item.object.id === selectedObjectId);
  const selectedStair = scene.structures.some((item) => item.id === selectedObjectId && item.type === "stairs");
  const selectedOpening = selectedObject?.userData.planObjectType === "opening";
  const transformHandle = useMemo(() => new Object3D(), []);
  const syncHandle = () => {
    if (!selectedObject) return;
    selectedObject.getWorldPosition(transformHandle.position);
    // The plan reflection negates the yaw but not the object dimensions.
    transformHandle.rotation.set(0, -selectedObject.rotation.y - (selectedOpening ? selectedObject.parent?.rotation.y ?? 0 : 0), 0, "YXZ");
    transformHandle.scale.copy(selectedObject.scale);
    transformHandle.updateMatrixWorld(true);
  };
  const dragSnapshotRef = useRef({
    transform: null as DragTransformSnapshot | null,
    tint: [] as DragTintEntry[],
    valid: true,
  });
  // Sync before browser paint so selection and gizmo appear together.
  useLayoutEffect(() => {
    if (!dragSnapshotRef.current.transform) syncHandle();
  });
  const worldBounds = modelToWorldBounds(scene.bounds);
  const centerX = (scene.bounds.minX + scene.bounds.maxX) / 2;
  const centerY = (scene.bounds.minY + scene.bounds.maxY) / 2;
  const centerZ = (worldBounds.minZ + worldBounds.maxZ) / 2;
  const lightRadius = Math.max(
    4,
    scene.bounds.maxX - scene.bounds.minX,
    scene.bounds.maxZ - scene.bounds.minZ
  );
  const studyRadius = Math.max(7, Math.hypot(
    scene.bounds.maxX - scene.bounds.minX,
    scene.bounds.maxY - scene.bounds.minY,
    scene.bounds.maxZ - scene.bounds.minZ
  ) * .82);
  const lightingStyle = {
    day: {
      background: "#E6EDF1",
      ambientColor: "#FFFFFF",
      ambient: 0.48,
      sky: "#EAF4FF",
      hemisphereGround: "#76695C",
      hemisphere: 0.52,
      sun: "#FFF4DE",
      sunIntensity: 1.6,
      sunPosition: [centerX + lightRadius, scene.bounds.maxY + lightRadius, centerZ - lightRadius * 0.65] as [number, number, number],
    },
    golden: {
      background: "#F1D7BC",
      ambientColor: "#FFE7CB",
      ambient: 0.6,
      sky: "#FFD5A1",
      hemisphereGround: "#59453C",
      hemisphere: 0.6,
      sun: "#FFB65C",
      sunIntensity: 2.7,
      sunPosition: [centerX + lightRadius * 1.6, scene.bounds.minY + lightRadius * 0.45, centerZ - lightRadius * 1.45] as [number, number, number],
    },
    night: {
      background: "#101A2B",
      ambientColor: "#9EB9F4",
      ambient: 0.24,
      sky: "#6077A8",
      hemisphereGround: "#10131D",
      hemisphere: 0.36,
      sun: "#9BB9FF",
      sunIntensity: 0.65,
      sunPosition: [centerX - lightRadius, scene.bounds.maxY + lightRadius * 0.65, centerZ + lightRadius] as [number, number, number],
    },
  }[lighting];
  const building = useMemo(() => {
    const target = { x: centerX, z: centerZ };
    return (
      <>
        {showFloorSurfaces && (
          <>
            <RoomFloors rooms={scene.rooms} openings={scene.floorOpenings} />
            <LoopFloors loops={scene.loopFloors} openings={scene.floorOpenings} rooms={scene.rooms} />
            <StructuralSlabs slabs={scene.structuralSlabs} openings={scene.floorOpenings} />
          </>
        )}
        {showCeilings && <CeilingSurfaces surfaces={scene.ceilingSurfaces} showFloorSurfaces={showFloorSurfaces} />}
        <WallScene walls={scene.walls} mode={wallMode} target={target} />
        <OpeningScene walls={scene.walls} mode={wallMode} target={target} doorsOpen={doorsOpen} />
        <StructureScene items={scene.structures} />
        <ExteriorScene items={scene.exteriors} showRoofs={showRoofs} />
        <FenceScene items={scene.fences} />
        <LandscapeScene items={scene.landscape} />
      </>
    );
  }, [scene, centerX, centerZ, wallMode, doorsOpen, showFloorSurfaces, showCeilings, showRoofs]);

  // TransformControls releases its drag before the browser dispatches click.
  const usedHandle = useRef(false);
  const canvas = useThree(state => state.gl.domElement);
  useEffect(() => {
    const reset = () => { usedHandle.current = false; };
    canvas.addEventListener("pointerdown", reset, true);
    return () => canvas.removeEventListener("pointerdown", reset, true);
  }, [canvas]);

  const handleSceneClick = (event: ThreeEvent<MouseEvent>) => {
    if (walking || usedHandle.current || event.button !== 0 || event.delta > 2) return;
    const id = resolveSceneClick(event.object, event.intersections);
    if (id === undefined) return;
    event.stopPropagation();
    onSelectObject(id);
  };

  const commitTransform = () => {
    if (!selectedObject || !selectedObjectId) return false;
    const transform = {
      x: selectedObject.position.x,
      y: selectedObject.position.y,
      z: selectedObject.position.z,
      rotationY: selectedObject.rotation.y,
      scaleX: Math.max(0.01, selectedObject.scale.x),
      scaleY: Math.max(0.01, selectedObject.scale.y),
      scaleZ: Math.max(0.01, selectedObject.scale.z),
    };
    selectedObject.scale.set(1, 1, 1);
    return onTransformCommit(selectedObjectId, transform);
  };

  const captureSelectedTransform = () => {
    if (!selectedObject || !selectedObjectId) return null;
    return {
      x: selectedObject.position.x,
      y: selectedObject.position.y,
      z: selectedObject.position.z,
      rotationY: selectedObject.rotation.y,
      scaleX: Math.max(0.01, selectedObject.scale.x),
      scaleY: Math.max(0.01, selectedObject.scale.y),
      scaleZ: Math.max(0.01, selectedObject.scale.z),
    };
  };

  const beginTransformDrag = () => {
    usedHandle.current = true;
    if (!selectedObject) return;
    const transform = captureSelectedTransform();
    const valid = Boolean(selectedObjectId && transform && onTransformPreviewValidate(selectedObjectId, transform));
    const tint = beginDragTint(selectedObject);
    dragSnapshotRef.current = {
      transform: {
        position: selectedObject.position.clone(),
        rotation: selectedObject.rotation.clone(),
        scale: selectedObject.scale.clone(),
      },
      tint,
      valid,
    };
    tintDragMaterials(tint, valid ? "#22C55E" : "#EF4444");
    if (selectedObjectId && transform) onTransformPreviewChange(selectedObjectId, transform);
  };

  const previewTransformDrag = () => {
    if (!selectedObjectId || !dragSnapshotRef.current.transform) return;
    if (!selectedObject || !selectedObject.parent) return;
    shadowsDirty.current = true;
    const parent = selectedObject.parent;
    selectedObject.position.copy(parent.worldToLocal(transformHandle.position.clone()));
    if (transformMode === "rotate" && !selectedOpening) selectedObject.rotation.set(0, -transformHandle.rotation.y, 0);
    if (transformMode === "scale") selectedObject.scale.copy(transformHandle.scale);
    const transform = captureSelectedTransform();
    if (!transform) return;
    const valid = onTransformPreviewValidate(selectedObjectId, transform);
    const drag = dragSnapshotRef.current;
    if (drag.valid !== valid) {
      drag.valid = valid;
      tintDragMaterials(drag.tint, valid ? "#22C55E" : "#EF4444");
    }
    onTransformPreviewChange(selectedObjectId, transform);
  };

  const finishTransformDrag = () => {
    const snapshot = dragSnapshotRef.current.transform;
    if (!snapshot || !selectedObject) return;
    if (!dragSnapshotRef.current.valid || !commitTransform()) {
      selectedObject.position.copy(snapshot.position);
      selectedObject.rotation.copy(snapshot.rotation);
      selectedObject.scale.copy(snapshot.scale);
    }
    shadowsDirty.current = true;
    endDragTint(dragSnapshotRef.current.tint);
    if (selectedObjectId) onTransformPreviewChange(selectedObjectId, null);
    dragSnapshotRef.current = { transform: null, tint: [], valid: true };
    syncHandle();
  };

  return (
    <>
      <color attach="background" args={[realSun ? (realSun.aboveHorizon ? "#DDEAF0" : "#131E2D") : lightingStyle.background]} />
      {/* No studio environment or virtual room lights: neither respects the building envelope. */}
      <group onClick={handleSceneClick}>
        <ambientLight color={lightingStyle.ambientColor} intensity={realSun ? (realSun.aboveHorizon ? .17 : .1) : lightingStyle.ambient} />
        <hemisphereLight args={[lightingStyle.sky, lightingStyle.hemisphereGround, realSun ? (realSun.aboveHorizon ? .34 : .12) : lightingStyle.hemisphere]} />
        {realSun ? <StudyDirectLight sun={realSun} center={[centerX, centerY, centerZ]} radius={studyRadius} /> : <>
        <directionalLight
          color={lightingStyle.sun}
          position={lightingStyle.sunPosition}
          intensity={lightingStyle.sunIntensity}
          castShadow
          shadow-mapSize-width={wallMode === "low" ? 1024 : 2048}
          shadow-mapSize-height={wallMode === "low" ? 1024 : 2048}
          shadow-bias={-0.0002}
        >
          <orthographicCamera
            attach="shadow-camera"
            args={[-lightRadius, lightRadius, lightRadius, -lightRadius, 0.1, lightRadius * 8]}
          />
          <object3D attach="target" position={[centerX, centerY, centerZ]} />
        </directionalLight>
        </>}
        {showGroundPlatform && (
          <GroundPlatform
            bounds={worldBounds}
            lighting={lighting}
            sunStudy={realSun ? (realSun.aboveHorizon ? "day" : "night") : null}
          />
        )}
        <group scale={PLAN_MESH_SCALE}>
          {building}
          {visibleFurniture.length > 0 && <FurnitureScene items={visibleFurniture} emitFixtureLights={!realSun} switchedLights={switchedLights} />}
          <ElectricalScene points={scene.electrical} switchedLights={switchedLights} switches={electricalSwitches}
            emit={!realSun} onToggle={onElectricalToggle} walking={walking} />
        </group>
        {showLabels && <RoomLabels scene={scene} />}
        <primitive object={transformHandle} />
        {selectedObject && <SelectionHighlight object={selectedObject} />}
        {!walking && selectedObject && !selectedFenceItem?.locked && !selectedExteriorItem?.locked && !scene.rooms.some((room) => room.id === selectedObjectId) && !scene.structuralSlabs.some((slab) => slab.id === selectedObjectId) && (
          <TransformControls
            object={transformHandle}
            mode={selectedOpening && transformMode === "rotate" ? "translate" : transformMode}
            space={transformMode === "scale" || selectedOpening ? "local" : "world"}
            size={0.8}
            showX={transformMode !== "rotate"}
            showY={transformMode !== "scale" || (!selectedStair && !selectedExterior)}
            showZ={transformMode !== "rotate" && !selectedOpening}
            onMouseDown={beginTransformDrag}
            onObjectChange={previewTransformDrag}
            onMouseUp={finishTransformDrag}
          />
        )}
      </group>
    </>
  );
}
