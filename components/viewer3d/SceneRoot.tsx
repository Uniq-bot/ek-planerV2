"use client";

import { useEffect, useMemo, useRef } from "react";
import { TransformControls } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import type { Euler, Material, Mesh, Object3D } from "three";
import { CanvasTexture, SRGBColorSpace, Vector3 } from "three";
import {
  RoomCeilings,
  RoomFloors,
  LoopCeilings,
  LoopFloors,
  StructuralSlabs,
  GroundPlane,
} from "./FloorScene";
import { WallScene } from "./WallScene";
import { OpeningScene } from "./OpeningScene";
import { FurnitureScene } from "./FurnitureScene";
import { StructureScene } from "./StructureScene";
import { LandscapeScene } from "./LandscapeScene";
import type { SceneModel } from "@/lib/3d/sceneModel";
import type { LightingPreset, WallViewMode } from "./viewerTypes";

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
      {scene.rooms.filter((room) => !room.manualFloor).map((room, index) => (
        <RoomLabel
          key={`room-label:${room.id}`}
          label={`Room ${index + 1}`}
          position={[
            room.xMm / 1000,
            (room.floorElevationMm + room.elevationMm) / 1000 + 0.08,
            -room.yMm / 1000,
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
            -loop.centerYMm / 1000,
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
  tintDragMaterials(entries, "#22C55E");
  return entries;
}

function endDragTint(entries: DragTintEntry[]) {
  entries.forEach(({ mesh, original, tinted }) => {
    mesh.material = original;
    tinted.forEach((material) => material.dispose());
  });
}

export function SceneRoot({
  scene,
  showCeilings,
  showFloorSurfaces,
  showFurniture,
  showLabels,
  doorsOpen,
  lighting,
  wallMode,
  selectedObjectId,
  transformMode,
  onSelectObject,
  onTransformCommit,
  onTransformPreviewValidate,
  onTransformPreviewChange,
}: {
  scene: SceneModel;
  showCeilings: boolean;
  showFloorSurfaces: boolean;
  showFurniture: boolean;
  showLabels: boolean;
  doorsOpen: boolean;
  lighting: LightingPreset;
  wallMode: WallViewMode;
  selectedObjectId: string | null;
  transformMode: "translate" | "rotate" | "scale";
  onSelectObject: (id: string | null) => void;
  onTransformCommit: (id: string, transform: {
    x: number;
    y: number;
    z: number;
    rotationY: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
  }) => void;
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
  const selectedObject = useMemo(() => {
    if (!selectedObjectId) return null;
    return findObjectByPlanId(threeScene, selectedObjectId);
  }, [selectedObjectId, threeScene]);
  const selectedStair = scene.structures.some((item) => item.id === selectedObjectId && item.type === "stairs");
  const selectedOpening = selectedObject?.userData.planObjectType === "opening";
  const dragSnapshotRef = useRef({
    transform: null as DragTransformSnapshot | null,
    tint: [] as DragTintEntry[],
    valid: true,
  });
  const centerX = (scene.bounds.minX + scene.bounds.maxX) / 2;
  const centerY = (scene.bounds.minY + scene.bounds.maxY) / 2;
  const centerZ = (scene.bounds.minZ + scene.bounds.maxZ) / 2;
  const lightRadius = Math.max(
    4,
    scene.bounds.maxX - scene.bounds.minX,
    scene.bounds.maxZ - scene.bounds.minZ
  );
  const lightingStyle = {
    day: {
      background: "#DCE8EF",
      ambientColor: "#FFFFFF",
      ambient: 0.82,
      sky: "#EAF4FF",
      hemisphereGround: "#76695C",
      hemisphere: 0.75,
      sun: "#FFF4DE",
      sunIntensity: 2.2,
      sunPosition: [centerX + lightRadius, scene.bounds.maxY + lightRadius, centerZ + lightRadius * 0.65] as [number, number, number],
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
      sunPosition: [centerX + lightRadius * 1.6, scene.bounds.minY + lightRadius * 0.45, centerZ + lightRadius * 1.45] as [number, number, number],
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
      sunPosition: [centerX - lightRadius, scene.bounds.maxY + lightRadius * 0.65, centerZ - lightRadius] as [number, number, number],
    },
  }[lighting];
  const roomLights = lighting === "night"
    ? [
        ...scene.rooms.filter((room) => !room.manualFloor).map((room) => ({
          id: room.id,
          x: room.xMm / 1000,
          y: (room.floorElevationMm + room.elevationMm) / 1000 + 2.25,
          z: -room.yMm / 1000,
          distance: Math.max(room.widthMm, room.depthMm) / 1000 * 1.8,
        })),
        ...scene.loopFloors.map((loop) => {
          const width = Math.max(...loop.points.map((point) => point.x)) - Math.min(...loop.points.map((point) => point.x));
          const depth = Math.max(...loop.points.map((point) => point.y)) - Math.min(...loop.points.map((point) => point.y));
          return {
            id: loop.id,
            x: loop.centerXMm / 1000,
            y: loop.floorElevationMm / 1000 + 2.25,
            z: -loop.centerYMm / 1000,
            distance: Math.max(width, depth) / 1000 * 1.8,
          };
        }),
      ]
    : [];

  const handleSceneClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    let current: Object3D | null = event.object;
    while (current && current !== threeScene) {
      const id = current.userData.planObjectId;
      if (typeof id === "string") {
        onSelectObject(id);
        return;
      }
      current = current.parent;
    }
  };

  const commitTransform = () => {
    if (!selectedObject || !selectedObjectId) return;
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
    onTransformCommit(selectedObjectId, transform);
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
    if (!selectedObject) return;
    dragSnapshotRef.current.transform = {
      position: selectedObject.position.clone(),
      rotation: selectedObject.rotation.clone(),
      scale: selectedObject.scale.clone(),
    };
    const initialTransform = captureSelectedTransform();
    dragSnapshotRef.current.valid = Boolean(
      selectedObjectId && initialTransform && onTransformPreviewValidate(selectedObjectId, initialTransform)
    );
    dragSnapshotRef.current.tint = beginDragTint(selectedObject);
    tintDragMaterials(dragSnapshotRef.current.tint, dragSnapshotRef.current.valid ? "#22C55E" : "#EF4444");
    const transform = captureSelectedTransform();
    if (selectedObjectId && transform) onTransformPreviewChange(selectedObjectId, transform);
  };

  const previewTransformDrag = () => {
    if (!selectedObjectId || !dragSnapshotRef.current.transform) return;
    const transform = captureSelectedTransform();
    if (!transform) return;
    dragSnapshotRef.current.valid = onTransformPreviewValidate(selectedObjectId, transform);
    tintDragMaterials(dragSnapshotRef.current.tint, dragSnapshotRef.current.valid ? "#22C55E" : "#EF4444");
    onTransformPreviewChange(selectedObjectId, transform);
  };

  const finishTransformDrag = () => {
    const snapshot = dragSnapshotRef.current.transform;
    if (!snapshot || !selectedObject) return;
    if (dragSnapshotRef.current.valid) {
      commitTransform();
    } else {
      selectedObject.position.copy(snapshot.position);
      selectedObject.rotation.copy(snapshot.rotation);
      selectedObject.scale.copy(snapshot.scale);
    }
    endDragTint(dragSnapshotRef.current.tint);
    if (selectedObjectId) onTransformPreviewChange(selectedObjectId, null);
    dragSnapshotRef.current.transform = null;
    dragSnapshotRef.current.tint = [];
  };

  return (
    <>
      <color attach="background" args={[lightingStyle.background]} />
      <group onClick={handleSceneClick}>
        <ambientLight color={lightingStyle.ambientColor} intensity={lightingStyle.ambient} />
        <hemisphereLight args={[lightingStyle.sky, lightingStyle.hemisphereGround, lightingStyle.hemisphere]} />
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
        {roomLights.map((light) => (
          <pointLight
            key={`room-light:${light.id}`}
            position={[light.x, light.y, light.z]}
            color="#FFD6A1"
            intensity={8}
            distance={Math.max(2, light.distance)}
            decay={2}
          />
        ))}

        {showFloorSurfaces && (
          <>
            <GroundPlane bounds={scene.bounds} />
            <RoomFloors rooms={scene.rooms} openings={scene.floorOpenings} />
            <LoopFloors loops={scene.loopFloors} openings={scene.floorOpenings} rooms={scene.rooms} />
            <StructuralSlabs slabs={scene.structuralSlabs} openings={scene.floorOpenings} />
          </>
        )}
        {showCeilings && (
          <>
            <RoomCeilings rooms={scene.rooms} openings={scene.floorOpenings} />
            <LoopCeilings loops={scene.loopFloors} openings={scene.floorOpenings} />
          </>
        )}
        <WallScene walls={scene.walls} mode={wallMode} target={{ x: centerX, z: centerZ }} />
        <OpeningScene
          walls={scene.walls}
          mode={wallMode}
          target={{ x: centerX, z: centerZ }}
          doorsOpen={doorsOpen}
        />
        {showFurniture && <FurnitureScene items={scene.furniture} />}
        <StructureScene items={scene.structures} />
        <LandscapeScene items={scene.landscape} />
        {showLabels && <RoomLabels scene={scene} />}
        {selectedObject && (
          <TransformControls
            object={selectedObject}
            mode={selectedOpening && transformMode === "rotate" ? "translate" : transformMode}
            space={transformMode === "scale" || selectedOpening ? "local" : "world"}
            size={0.8}
            showX={transformMode !== "rotate"}
            showY={transformMode !== "scale" || !selectedStair}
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
