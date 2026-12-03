"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, InstancedMesh, Object3D } from "three";
import type { SceneFence } from "@/lib/3d/sceneModel";
import { buildFenceParts, type FencePart } from "@/lib/fences/geometry";
import { getFencePreset } from "@/lib/fences/catalog";

function FenceInstances({ parts, color, metal, glass = false }: { parts: FencePart[]; color: string; metal: boolean; glass?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const transform = new Object3D();
    parts.forEach((part, i) => {
      transform.position.set(...part.position);
      transform.scale.set(...part.size);
      transform.rotation.set(0, part.yaw, part.roll ?? 0, "YXZ");
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      mesh.setColorAt(i, new Color(part.color ?? color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [parts, color]);
  if (!parts.length) return null;
  return <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} castShadow={!glass} receiveShadow>
    <boxGeometry args={[1, 1, 1]}/>
    <meshStandardMaterial color={glass ? "#c4e6ee" : "#ffffff"} roughness={glass ? 0.15 : metal ? 0.48 : 0.85} metalness={metal && !glass ? 0.45 : 0} transparent={glass} opacity={glass ? 0.32 : 1} depthWrite={!glass}/>
  </instancedMesh>;
}
function FenceItem({ item }: { item: SceneFence }) {
  const { object } = item;
  const parts = useMemo(() => buildFenceParts(object), [object]);
  const solid = useMemo(() => parts.filter((p) => !p.glass), [parts]);
  const glass = useMemo(() => parts.filter((p) => p.glass), [parts]);
  return <group position={[object.x / 1000, (item.floorElevationMm + object.elevationMm) / 1000, -object.y / 1000]} rotation={[0, object.rotation * Math.PI / 180, 0]} userData={{ planObjectId: object.id }}>
    <FenceInstances parts={solid} color={object.color} metal={getFencePreset(object.fenceStyle).metal}/>
    <FenceInstances parts={glass} color="#ffffff" metal={false} glass/>
  </group>;
}
export function FenceScene({ items }: { items: SceneFence[] }) {
  return <group>{items.map((item) => <FenceItem key={item.object.id} item={item}/>)}</group>;
}
