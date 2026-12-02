"use client";

import { useEffect, useState } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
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
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  const width = Math.max(0.8, label.length * 0.115 + 0.32);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) return;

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
    setTexture(nextTexture);
    return () => nextTexture.dispose();
  }, [label]);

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
      {scene.rooms.map((room, index) => (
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

export function SceneRoot({
  scene,
  showCeilings,
  showFurniture,
  showLabels,
  doorsOpen,
  lighting,
  wallMode,
}: {
  scene: SceneModel;
  showCeilings: boolean;
  showFurniture: boolean;
  showLabels: boolean;
  doorsOpen: boolean;
  lighting: LightingPreset;
  wallMode: WallViewMode;
}) {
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
        ...scene.rooms.map((room) => ({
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

  return (
    <>
      <color attach="background" args={[lightingStyle.background]} />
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

      <GroundPlane bounds={scene.bounds} />
      <RoomFloors rooms={scene.rooms} openings={scene.floorOpenings} />
      <LoopFloors loops={scene.loopFloors} openings={scene.floorOpenings} />
      <StructuralSlabs slabs={scene.structuralSlabs} openings={scene.floorOpenings} />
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
    </>
  );
}
