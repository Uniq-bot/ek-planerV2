"use client";

import { RoomFloors, LoopFloors, GroundPlane } from "./FloorScene";
import { WallScene } from "./WallScene";
import { OpeningScene } from "./OpeningScene";
import { FurnitureScene } from "./FurnitureScene";
import { StructureScene } from "./StructureScene";
import { LandscapeScene } from "./LandscapeScene";
import type { SceneModel } from "@/lib/3d/sceneModel";

export function SceneRoot({ scene }: { scene: SceneModel }) {
  const centerX = (scene.bounds.minX + scene.bounds.maxX) / 2;
  const centerY = (scene.bounds.minY + scene.bounds.maxY) / 2;
  const centerZ = (scene.bounds.minZ + scene.bounds.maxZ) / 2;
  const lightRadius = Math.max(
    4,
    scene.bounds.maxX - scene.bounds.minX,
    scene.bounds.maxZ - scene.bounds.minZ
  );

  return (
    <>
      <color attach="background" args={["#F4F6F8"]} />
      <ambientLight intensity={1.25} />
      <hemisphereLight args={["#FFFFFF", "#D6D3D1", 0.8]} />
      <directionalLight
        position={[centerX + lightRadius, scene.bounds.maxY + lightRadius, centerZ + lightRadius * 0.65]}
        intensity={2.1}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0002}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-lightRadius, lightRadius, lightRadius, -lightRadius, 0.1, lightRadius * 8]}
        />
        <object3D attach="target" position={[centerX, centerY, centerZ]} />
      </directionalLight>

      <GroundPlane bounds={scene.bounds} />
      <RoomFloors rooms={scene.rooms} />
      <LoopFloors loops={scene.loopFloors} />
      <WallScene walls={scene.walls} />
      <OpeningScene walls={scene.walls} />
      <FurnitureScene items={scene.furniture} />
      <StructureScene items={scene.structures} />
      <LandscapeScene items={scene.landscape} />
    </>
  );
}
