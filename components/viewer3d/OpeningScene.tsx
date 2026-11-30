"use client";

import { DoubleSide } from "three";
import type { SceneWall } from "@/lib/3d/sceneModel";

const FRAME_WIDTH = 0.055;

function OpeningFrame({
  wall,
  opening,
}: {
  wall: SceneWall;
  opening: SceneWall["openings"][number];
}) {
  const width = opening.widthMm / 1000;
  const height = opening.heightMm / 1000;
  const wallDepth = opening.wallDepthMm / 1000 + 0.025;
  const centerS = opening.offsetFromWallCenterMm / 1000;
  const sillY = opening.sillFromWallBaseMm / 1000;
  const hingeRight = opening.doorSwing === "right-in" || opening.doorSwing === "right-out";
  const swingOut = opening.doorSwing === "left-out" || opening.doorSwing === "right-out";
  const leafRotation = (hingeRight ? -1 : 1) * (swingOut ? -1 : 1) * Math.PI / 2;

  return (
    <group
      position={[
        wall.xMm / 1000,
        (wall.floorElevationMm + wall.elevationMm) / 1000,
        -wall.yMm / 1000,
      ]}
      rotation={[0, wall.rotationRad, 0]}
    >
      <group position={[centerS, sillY, 0]}>
        {opening.type !== "opening" && (
          <>
            <mesh position={[-width / 2 + FRAME_WIDTH / 2, height / 2, 0]} castShadow>
              <boxGeometry args={[FRAME_WIDTH, height, wallDepth]} />
              <meshStandardMaterial color="#8B6847" roughness={0.62} />
            </mesh>
            <mesh position={[width / 2 - FRAME_WIDTH / 2, height / 2, 0]} castShadow>
              <boxGeometry args={[FRAME_WIDTH, height, wallDepth]} />
              <meshStandardMaterial color="#8B6847" roughness={0.62} />
            </mesh>
            <mesh position={[0, height - FRAME_WIDTH / 2, 0]} castShadow>
              <boxGeometry args={[width, FRAME_WIDTH, wallDepth]} />
              <meshStandardMaterial color="#8B6847" roughness={0.62} />
            </mesh>
          </>
        )}

        {opening.type === "window" && (
          <>
            <mesh position={[0, FRAME_WIDTH / 2, 0]} castShadow>
              <boxGeometry args={[width, FRAME_WIDTH, wallDepth]} />
              <meshStandardMaterial color="#8B6847" roughness={0.62} />
            </mesh>
            <mesh position={[0, height / 2, 0]}>
              <boxGeometry args={[Math.max(0.04, width - FRAME_WIDTH * 2), Math.max(0.04, height - FRAME_WIDTH * 2), 0.018]} />
              <meshStandardMaterial
                color="#A9DCEB"
                roughness={0.12}
                metalness={0.04}
                transparent
                opacity={0.34}
                depthWrite={false}
                side={DoubleSide}
              />
            </mesh>
          </>
        )}

        {opening.type === "door" && (
          <group
            position={[hingeRight ? width / 2 : -width / 2, 0, 0]}
            rotation={[0, leafRotation, 0]}
          >
            <mesh
              position={[hingeRight ? -width / 2 : width / 2, height / 2, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[width, height, 0.045]} />
              <meshStandardMaterial color="#A9835D" roughness={0.72} />
            </mesh>
          </group>
        )}

        {opening.type === "sliding-door" && (
          <>
            <mesh position={[-width * 0.23, height / 2, 0]} castShadow>
              <boxGeometry args={[width * 0.54, height - FRAME_WIDTH, 0.025]} />
              <meshStandardMaterial color="#A9DCEB" roughness={0.18} transparent opacity={0.48} />
            </mesh>
            <mesh position={[width * 0.23, height / 2, -0.025]} castShadow>
              <boxGeometry args={[width * 0.54, height - FRAME_WIDTH, 0.025]} />
              <meshStandardMaterial color="#A9DCEB" roughness={0.18} transparent opacity={0.48} />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}

export function OpeningScene({ walls }: { walls: SceneWall[] }) {
  return (
    <group>
      {walls.flatMap((wall) =>
        wall.openings.map((opening) => (
          <OpeningFrame key={opening.id} wall={wall} opening={opening} />
        ))
      )}
    </group>
  );
}
