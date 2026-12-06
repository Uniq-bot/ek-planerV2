"use client";

import { BufferGeometry, DoubleSide, Float32BufferAttribute } from "three";
import { buildTreeMesh, treeVariantFor } from "@/lib/3d/treeMesh";
import type { SceneLandscape } from "@/lib/3d/sceneModel";

// At most five model variants share geometry across all trees, including after
// transforms, floor filters, and changes between Orbit and Walkthrough.
const treeGeometries = new Map<number, { wood: BufferGeometry; leaves: BufferGeometry }>();
function getTreeGeometry(variant: number) {
  const cached = treeGeometries.get(variant);
  if (cached) return cached;
  const data = buildTreeMesh(variant);
  const geometry = ({ positions, colors, indices }: typeof data.wood) => {
    const result = new BufferGeometry();
    result.setAttribute("position", new Float32BufferAttribute(positions, 3));
    result.setAttribute("color", new Float32BufferAttribute(colors, 3));
    result.setIndex(indices);
    result.computeVertexNormals();
    result.computeBoundingSphere();
    return result;
  };
  const model = { wood: geometry(data.wood), leaves: geometry(data.leaves) };
  treeGeometries.set(variant, model);
  return model;
}

function LandscapeTree({ id, width, height, depth, color }: {
  id: string; width: number; height: number; depth: number; color: string;
}) {
  const geometry = getTreeGeometry(treeVariantFor(id));
  return (
    <group scale={[width, height, depth]}>
      <mesh castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.97} />
        <primitive object={geometry.wood} attach="geometry" dispose={null} />
      </mesh>
      <mesh castShadow receiveShadow>
        <meshStandardMaterial color={color} vertexColors side={DoubleSide} roughness={0.86} />
        <primitive object={geometry.leaves} attach="geometry" dispose={null} />
      </mesh>
    </group>
  );
}

function LandscapePath({ item }: { item: SceneLandscape }) {
  const points = item.points && item.points.length >= 2
    ? item.points
    : [{ x: -item.widthMm / 2, y: 0 }, { x: item.widthMm / 2, y: 0 }];
  const thickness = Math.max(0.025, item.heightMm / 1000);
  const pathWidth = 0.45;

  return (
    <group
      position={[item.xMm / 1000, (item.floorElevationMm + item.elevationMm) / 1000, -item.yMm / 1000]}
      rotation={[0, item.rotationRad, 0]}
      userData={{ planObjectId: item.id }}
    >
      {points.slice(1).map((point, index) => {
        const previous = points[index];
        const dx = point.x - previous.x;
        const dy = point.y - previous.y;
        const length = Math.hypot(dx, dy) / 1000;
        return (
          <mesh
            key={`segment-${index}`}
            position={[(point.x + previous.x) / 2000, thickness / 2, -(point.y + previous.y) / 2000]}
            rotation={[0, Math.atan2(dy, dx), 0]}
            receiveShadow
            castShadow
          >
            <boxGeometry args={[length + pathWidth * 0.5, thickness, pathWidth]} />
            <meshStandardMaterial color={item.color} roughness={0.9} />
          </mesh>
        );
      })}
      {points.map((point, index) => (
        <mesh key={`corner-${index}`} position={[point.x / 1000, thickness / 2, -point.y / 1000]} receiveShadow>
          <boxGeometry args={[pathWidth, thickness, pathWidth]} />
          <meshStandardMaterial color={item.color} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function LandscapeItem({ item }: { item: SceneLandscape }) {
  const width = Math.max(0.12, item.widthMm / 1000);
  const depth = Math.max(0.12, item.depthMm / 1000);
  const height = Math.max(0.12, item.heightMm / 1000);
  const baseY = (item.floorElevationMm + item.elevationMm) / 1000;

  if (item.type === "path") return <LandscapePath item={item} />;

  return (
    <group
      position={[item.xMm / 1000, baseY, -item.yMm / 1000]}
      rotation={[0, item.rotationRad, 0]}
      userData={{ planObjectId: item.id }}
    >
      {item.type === "tree" && <LandscapeTree id={item.id} width={width} height={height} depth={depth} color={item.color} />}

      {item.type === "plant" && (
        <>
          <mesh position={[0, height * 0.15, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[width * 0.26, width * 0.34, height * 0.3, 12]} />
            <meshStandardMaterial color="#A87958" roughness={0.9} />
          </mesh>
          <mesh position={[0, height * 0.62, 0]} castShadow scale={[width * 0.48, height * 0.4, depth * 0.48]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color={item.color} roughness={0.94} />
          </mesh>
        </>
      )}

      {item.type === "outdoor-furniture" && (
        <>
          <mesh position={[0, height * 0.78, 0]} castShadow receiveShadow>
            <boxGeometry args={[width, height * 0.12, depth * 0.64]} />
            <meshStandardMaterial color={item.color} roughness={0.72} />
          </mesh>
          {[-1, 1].map((x) =>
            [-1, 1].map((z) => (
              <mesh key={`${x}-${z}`} position={[x * width * 0.42, height * 0.38, z * depth * 0.24]} castShadow>
                <boxGeometry args={[0.055, height * 0.72, 0.055]} />
                <meshStandardMaterial color="#76604A" roughness={0.78} />
              </mesh>
            ))
          )}
        </>
      )}
    </group>
  );
}

export function LandscapeScene({ items }: { items: SceneLandscape[] }) {
  return (
    <group>
      {items.map((item) => (
        <LandscapeItem key={item.id} item={item} />
      ))}
    </group>
  );
}
