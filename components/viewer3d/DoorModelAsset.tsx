"use client";

import { Canvas } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Suspense, useMemo } from "react";
import { Box3, Group, Mesh, Vector3 } from "three";
import type { OpeningStyleDefinition } from "@/lib/openings/styles";

interface DoorModelObjectProps {
  modelPath: string;
  modelUpAxis?: "y" | "z";
  modelRotationDeg?: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  liftMm?: number;
}

export function DoorModelObject({
  modelPath,
  modelUpAxis = "y",
  modelRotationDeg = 0,
  widthMm,
  heightMm,
  depthMm,
  liftMm = 0,
}: DoorModelObjectProps) {
  const { scene } = useGLTF(modelPath, "/draco/", true);
  const fittedModel = useMemo(() => {
    const orientedModel = new Group();
    orientedModel.rotation.y = modelRotationDeg * Math.PI / 180;
    const upAxisModel = new Group();
    upAxisModel.rotation.x = modelUpAxis === "z" ? -Math.PI / 2 : 0;
    upAxisModel.add(scene.clone(true));
    orientedModel.add(upAxisModel);
    orientedModel.updateMatrixWorld(true);

    const bounds = new Box3().setFromObject(orientedModel, true);
    if (bounds.isEmpty()) return new Group();

    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const targetWidth = Math.max(1, widthMm) / 1000;
    const targetHeight = Math.max(1, heightMm) / 1000;
    const targetDepth = Math.max(1, depthMm) / 1000;
    const safeSize = {
      x: Math.max(size.x, 0.001),
      y: Math.max(size.y, 0.001),
      z: Math.max(size.z, 0.001),
    };
    const scale = {
      x: targetWidth / safeSize.x,
      y: targetHeight / safeSize.y,
      z: targetDepth / safeSize.z,
    };
    const fitted = new Group();
    fitted.scale.set(scale.x, scale.y, scale.z);
    fitted.position.set(
      -center.x * scale.x,
      liftMm / 1000 - bounds.min.y * scale.y,
      -center.z * scale.z
    );
    orientedModel.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    fitted.add(orientedModel);
    return fitted;
  }, [depthMm, heightMm, liftMm, modelRotationDeg, modelUpAxis, scene, widthMm]);

  return <primitive object={fittedModel} dispose={null} />;
}

function PreviewFallback({ widthMm, heightMm }: { widthMm: number; heightMm: number }) {
  return (
    <mesh position={[0, Math.max(0.2, heightMm / 2000), 0]}>
      <boxGeometry args={[Math.max(0.2, widthMm / 1000), Math.max(0.2, heightMm / 1000), 0.08]} />
      <meshStandardMaterial color="#CBD5E1" roughness={0.8} />
    </mesh>
  );
}

export function DoorStyleModelPreview({ style }: { style: OpeningStyleDefinition }) {
  if (!style.modelPath) return null;

  const height = style.heightMm / 1000;
  const width = style.widthMm / 1000;
  const cameraDistance = Math.max(height, width) * 2.05;

  return (
    <Canvas
      dpr={1}
      frameloop="demand"
      camera={{ position: [0, height * 0.5, cameraDistance], fov: 34, near: 0.1, far: 100 }}
      gl={{ alpha: true, antialias: false, powerPreference: "low-power" }}
      onCreated={({ camera }) => camera.lookAt(0, height * 0.5, 0)}
      aria-hidden="true"
    >
      <ambientLight intensity={1.5} />
      <directionalLight position={[2, 4, 4]} intensity={2.1} />
      <Suspense fallback={<PreviewFallback widthMm={style.widthMm} heightMm={style.heightMm} />}>
        <DoorModelObject
          modelPath={style.modelPath}
          modelUpAxis={style.modelUpAxis}
          modelRotationDeg={style.modelRotationDeg}
          widthMm={style.widthMm}
          heightMm={style.heightMm}
          depthMm={140}
        />
      </Suspense>
    </Canvas>
  );
}
