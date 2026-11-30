"use client";

import type { SceneStructure } from "@/lib/3d/sceneModel";

function StructureItem({ item }: { item: SceneStructure }) {
  const width = Math.max(0.04, item.widthMm / 1000);
  const depth = Math.max(0.04, item.depthMm / 1000);
  const height = Math.max(0.04, item.heightMm / 1000);
  const baseY = (item.floorElevationMm + item.elevationMm) / 1000;
  const color = item.fillColor ?? (item.material === "steel" ? "#85929B" : "#A9A69F");
  const metalness = item.material === "steel" ? 0.65 : 0.04;
  const roughness = item.material === "steel" ? 0.36 : 0.82;

  return (
    <group
      position={[item.xMm / 1000, baseY, -item.yMm / 1000]}
      rotation={[0, item.rotationRad, 0]}
      userData={{ planObjectId: item.id }}
    >
      {item.type === "column" && item.columnShape === "round" ? (
        <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.min(width, depth) / 2, Math.min(width, depth) / 2, height, 24]} />
          <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
        </mesh>
      ) : item.type === "stairs" ? (
        <group>
          {Array.from({ length: Math.max(4, item.stepCount ?? 12) }, (_, index) => {
            const count = Math.max(4, item.stepCount ?? 12);
            const treadWidth = width / count;
            const stepHeight = height / count;
            const stepIndex = item.stairDirection === "down" ? count - index - 1 : index;
            const blockHeight = stepHeight * (stepIndex + 1);
            return (
              <mesh
                key={index}
                position={[
                  -width / 2 + treadWidth * (index + 0.5),
                  blockHeight / 2,
                  0,
                ]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[treadWidth, blockHeight, depth]} />
                <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
              </mesh>
            );
          })}
        </group>
      ) : (
        <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[width, height, depth]} />
          <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
        </mesh>
      )}
    </group>
  );
}

export function StructureScene({ items }: { items: SceneStructure[] }) {
  return (
    <group>
      {items.map((item) => (
        <StructureItem key={item.id} item={item} />
      ))}
    </group>
  );
}
