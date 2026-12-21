"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group, MeshBasicMaterial } from "three";
import { DoubleSide, Shape, SRGBColorSpace, TextureLoader } from "three";
import { doorLayout, slidingDoorPanels } from "@/lib/3d/doorLayout";
import { wallWithEmbeddedSlabEdges } from "@/lib/3d/wallMesh";
import { getDefaultOpeningStyle, getOpeningStyleById, windowFrameColor } from "@/lib/openings/styles";
import { raycastCutaway } from "@/lib/3d/selection";
import { isWallHiddenByCutaway } from "@/lib/3d/wallVisibility";
import type { SceneWall } from "@/lib/3d/sceneModel";
import type { WallViewMode } from "./viewerTypes";
import { DoorModelObject } from "./DoorModelAsset";

const FRAME_WIDTH = 0.055;

function openingPaneShape(width: number, height: number, cutShape: "round" | "arch" | "triangle") {
  const shape = new Shape();
  if (cutShape === "round") {
    shape.moveTo(width / 2, height / 2);
    shape.absellipse(0, height / 2, width / 2, height / 2, 0, Math.PI * 2, false, 0);
  } else if (cutShape === "triangle") {
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(0, height);
    shape.closePath();
  } else {
    const spring = height * 0.58;
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(width / 2, spring);
    shape.absellipse(0, spring, width / 2, height - spring, 0, Math.PI, false, 0);
    shape.closePath();
  }
  return shape;
}

function OpeningTrim({
  width,
  height,
  depth,
  cutShape,
  color,
  frameWidth = FRAME_WIDTH,
}: {
  width: number;
  height: number;
  depth: number;
  cutShape?: "round" | "arch" | "triangle";
  color: string;
  frameWidth?: number;
}) {
  if (cutShape === "round") {
    return <mesh position={[0, height / 2, 0]}><torusGeometry args={[Math.min(width, height) / 2 - frameWidth / 2, frameWidth / 2, 8, 40]} /><meshStandardMaterial color={color} roughness={0.62} /></mesh>;
  }
  const spring = cutShape === "arch" ? height * 0.58 : height;
  const jambHeight = cutShape === undefined ? height - frameWidth : spring;
  const topAt = (x: number) => cutShape === "triangle"
    ? height * (1 - Math.abs(x) / Math.max(width / 2, 0.001))
    : cutShape === "arch"
      ? spring + (height - spring) * Math.sqrt(Math.max(0, 1 - (x / Math.max(width / 2, 0.001)) ** 2))
      : height;
  const curveBars = cutShape === "arch" || cutShape === "triangle"
    ? Array.from({ length: 24 }, (_, index) => {
      const x0 = -width / 2 + width * index / 24;
      const x1 = -width / 2 + width * (index + 1) / 24;
      const y0 = topAt(x0);
      const y1 = topAt(x1);
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, length: Math.hypot(x1 - x0, y1 - y0), rotation: Math.atan2(y1 - y0, x1 - x0) };
    })
    : [];
  return (
    <>
      {cutShape !== "triangle" && <>
        <mesh position={[-width / 2 + frameWidth / 2, jambHeight / 2, 0]} castShadow><boxGeometry args={[frameWidth, jambHeight, depth]} /><meshStandardMaterial color={color} roughness={0.62} /></mesh>
        <mesh position={[width / 2 - frameWidth / 2, jambHeight / 2, 0]} castShadow><boxGeometry args={[frameWidth, jambHeight, depth]} /><meshStandardMaterial color={color} roughness={0.62} /></mesh>
      </>}
      {cutShape === undefined ? (
        <mesh position={[0, height - frameWidth / 2, 0]} castShadow><boxGeometry args={[width, frameWidth, depth]} /><meshStandardMaterial color={color} roughness={0.62} /></mesh>
      ) : curveBars.map((bar, index) => (
        <mesh key={index} position={[bar.x, bar.y, 0]} rotation={[0, 0, bar.rotation]} castShadow><boxGeometry args={[bar.length + FRAME_WIDTH * 0.2, FRAME_WIDTH, depth]} /><meshStandardMaterial color={color} roughness={0.62} /></mesh>
      ))}
    </>
  );
}

// Keep the interior view clear and leave the ordinary glass visible if decoding fails.
function PaneReflection({ url }: { url: string }) {
  const material = useRef<MeshBasicMaterial>(null);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const target = material.current;
    if (!target) return;
    let active = true;
    const texture = new TextureLoader().load(url, (map) => {
      if (!active) return;
      map.colorSpace = SRGBColorSpace;
      target.map = map;
      target.opacity = 0.89;
      target.needsUpdate = true;
      invalidate();
    });
    return () => {
      active = false;
      target.opacity = 0;
      target.map = null;
      texture.dispose();
    };
  }, [url, invalidate]);
  return <meshBasicMaterial ref={material} transparent opacity={0} depthWrite={false} toneMapped={false} />;
}

function OpeningFrame({
  wall,
  opening,
  mode,
  target,
  doorsOpen,
}: {
  wall: SceneWall;
  opening: SceneWall["openings"][number];
  mode: WallViewMode;
  target: { x: number; z: number };
  doorsOpen: boolean;
}) {
  const groupRef = useRef<Group>(null);
  const renderWall = wallWithEmbeddedSlabEdges(wall);
  const modelWidthMm = opening.arc?.frameWidthMm ?? opening.widthMm;
  const width = modelWidthMm / 1000;
  const height = opening.heightMm / 1000;
  const wallDepth = opening.wallDepthMm / 1000 + 0.025;
  const centerS = opening.offsetFromWallCenterMm / 1000;
  const style = getOpeningStyleById(opening.styleId) ?? getDefaultOpeningStyle(opening.type);
  const frameColor = opening.type === "window"
    ? windowFrameColor(opening.frameColor, style)
    : opening.frameColor ?? style?.frameColor ?? "#8B6847";
  const visual = style?.visual ?? (opening.type === "window" ? "mullions" : "flush");
  const twoLeaves = visual === "double-leaf" || visual === "glazed-double";
  const hasDoorModel = opening.type !== "window" && Boolean(style?.modelPath);
  const renderDoorModel = hasDoorModel && !doorsOpen;
  const door = doorLayout(width, height, twoLeaves ? 2 : 1, visual === "transom");
  const framedAsset = Boolean(style?.modelHasFrame);
  const sliding = slidingDoorPanels(door, doorsOpen);
  const doorLeafDepth = Math.min(0.11, wallDepth);

  const paneCutShape = style?.cutShape === "rectangular" ? undefined : style?.cutShape;
  const paneWidth = Math.max(0.04, width - FRAME_WIDTH * 2);
  const paneHeight = Math.max(0.04, height - FRAME_WIDTH * 2);
  const paneShape = paneCutShape ? openingPaneShape(paneWidth, paneHeight, paneCutShape) : null;
  const sillY = (opening.sillFromWallBaseMm + (wall.elevationMm - renderWall.elevationMm)) / 1000;
  const hingeRight = opening.doorSwing === "right-in" || opening.doorSwing === "right-out";
  const swingOut = opening.doorSwing === "left-out" || opening.doorSwing === "right-out";
  const wallScale = mode === "low" ? 0.45 : 1;

  useFrame(({ camera, gl }) => {
    const group = groupRef.current;
    if (!group) return;
    const visible = mode !== "cutaway" || !isWallHiddenByCutaway(wall, camera.position, target);
    if (group.visible !== visible) {
      group.visible = visible;
      gl.shadowMap.needsUpdate = true;
    }
  });

  return (
    <group
      ref={groupRef}
      raycast={raycastCutaway}
      position={[
        wall.xMm / 1000,
        (wall.floorElevationMm + renderWall.elevationMm) / 1000,
        -wall.yMm / 1000,
      ]}
      rotation={[0, wall.rotationRad, 0]}
      scale={[1, wallScale, 1]}
    >
      <group
        position={[centerS, sillY, (opening.arc?.localZMm ?? 0) / 1000]}
        rotation={[0, opening.arc?.yawRad ?? 0, 0]}
        userData={{ planObjectId: opening.id, planObjectType: "opening" }}
      >
      <group position={[0, 0, (opening.arc?.frameInsetMm ?? 0) / 1000]}>
      {((opening.type !== "opening" && (!renderDoorModel || !style?.modelHasFrame)) ||
        (opening.type === "opening" && paneCutShape === "arch")) && (
        <OpeningTrim width={width} height={height} depth={wallDepth} cutShape={paneCutShape} color={frameColor}
          frameWidth={opening.type === "door" || opening.type === "sliding-door" ? door.jamb : undefined} />
      )}

        {renderDoorModel && style?.modelPath && (
            <DoorModelObject
              modelPath={style.modelPath}
              modelUpAxis={style.modelUpAxis}
              modelRotationDeg={style.modelRotationDeg}
              widthMm={framedAsset ? modelWidthMm : door.leafWidth * 1000}
              heightMm={framedAsset ? opening.heightMm : door.leafHeight * 1000}
              depthMm={Math.min(framedAsset ? 220 : doorLeafDepth * 1000, opening.wallDepthMm + 25)}
              liftMm={framedAsset ? 0 : door.bottom * 1000}
            />
        )}

        {opening.type === "window" && (
          <>
            {paneCutShape !== "round" && <mesh position={[0, FRAME_WIDTH / 2, 0]} castShadow>
              <boxGeometry args={[width, FRAME_WIDTH, wallDepth]} />
              <meshStandardMaterial color={frameColor} roughness={0.62} />
            </mesh>}
            {visual === "round" ? (
              <mesh position={[0, height / 2, wallDepth / 2]}>
                <circleGeometry args={[Math.min(width, height) * 0.44, 32]} />
                <meshStandardMaterial color="#A9DCEB" roughness={0.12} metalness={0.04} transparent opacity={0.4} depthWrite={false} side={DoubleSide} />
              </mesh>
            ) : paneShape ? (
              <mesh position={[0, FRAME_WIDTH, wallDepth / 2]}>
                <shapeGeometry args={[paneShape]} />
                <meshStandardMaterial color="#A9DCEB" roughness={0.12} metalness={0.04} transparent opacity={0.34} depthWrite={false} side={DoubleSide} />
              </mesh>
            ) : <mesh position={[0, height / 2, wallDepth / 2]}>
              <boxGeometry args={[paneWidth, paneHeight, 0.018]} />
              <meshStandardMaterial color="#A9DCEB" roughness={0.12} metalness={0.04} transparent opacity={0.34} depthWrite={false} side={DoubleSide} />
            </mesh>}
            {!paneCutShape && visual !== "round" && opening.reflectionDataUrl && (
              <mesh position={[0, height / 2, wallDepth / 2 + 0.011]} renderOrder={1}>
                <planeGeometry args={[paneWidth, paneHeight]} />
                <PaneReflection url={opening.reflectionDataUrl} />
              </mesh>
            )}
            {Array.from({ length: Math.max(0, (style?.gridColumns ?? (visual === "mullions" ? 2 : 1)) - 1) }, (_, index) => {
              const columns = style?.gridColumns ?? (visual === "mullions" ? 2 : 1);
              const mullionX = -width / 2 + width * ((index + 1) / columns);
              const normalizedX = mullionX / Math.max(width / 2, 0.001);
              const heightRatio = paneCutShape === "triangle"
                ? 1 - Math.abs(normalizedX)
                : paneCutShape === "round"
                  ? (1 + Math.sqrt(Math.max(0, 1 - normalizedX ** 2))) / 2
                  : paneCutShape === "arch"
                    ? 0.58 + 0.42 * Math.sqrt(Math.max(0, 1 - normalizedX ** 2))
                    : 1;
              const mullionHeight = Math.max(0, paneHeight * heightRatio);
              return <mesh key={`mullion-v-${index}`} position={[mullionX, FRAME_WIDTH + mullionHeight / 2, wallDepth / 2 + 0.01]}><boxGeometry args={[0.025, mullionHeight, 0.03]} /><meshStandardMaterial color={frameColor} roughness={0.6} /></mesh>;
            })}
            {Array.from({ length: Math.max(0, (style?.gridRows ?? (visual === "mullions" ? 2 : 1)) - 1) }, (_, index) => {
              const rows = style?.gridRows ?? (visual === "mullions" ? 2 : 1);
              const mullionY = height * ((index + 1) / rows);
              return <mesh key={`mullion-h-${index}`} position={[0, mullionY, wallDepth / 2 + 0.01]}><boxGeometry args={[width - FRAME_WIDTH * 2, 0.025, 0.03]} /><meshStandardMaterial color={frameColor} roughness={0.6} /></mesh>;
            })}
          </>
        )}

        {opening.type === "door" && !renderDoorModel && visual === "sectional-garage" && !doorsOpen && (
          <group>
            <mesh position={[0, door.leafCenterY, -0.035]} castShadow>
              <boxGeometry args={[door.leafWidth, door.leafHeight, .04]} />
              <meshStandardMaterial color="#444F55" roughness={.64} />
            </mesh>
            {Array.from({ length: 5 }, (_, i) => <mesh key={i} position={[0, door.bottom + door.leafHeight / 5 * (i + .5), 0]} castShadow>
              <boxGeometry args={[door.leafWidth, door.leafHeight / 5 * .985, .071]} />
              <meshStandardMaterial color={i===4?"#667C80":"#637078"} roughness={.57} />
            </mesh>)}
            {[-.25,0,.25].map(x => <mesh key={x} position={[width*x, height*.90, .057]}>
              <boxGeometry args={[.035, height*.18, .025]} /><meshStandardMaterial color="#30393D" />
            </mesh>)}
          </group>
        )}

        {opening.type === "door" && !renderDoorModel && visual !== "sectional-garage" && (
          <>
            {visual === "transom" && <>
              <mesh position={[0, door.leafTop + door.jamb / 2, 0]}>
                <boxGeometry args={[door.insideWidth, door.jamb, wallDepth]} />
                <meshStandardMaterial color={frameColor} roughness={0.62} />
              </mesh>
              <mesh position={[0, (door.leafTop + door.jamb + door.top) / 2, 0]}>
                <boxGeometry args={[door.leafWidth, Math.max(.001, door.top - door.leafTop - door.jamb), 0.018]} />
                <meshStandardMaterial color="#A9DCEB" roughness={0.16} transparent opacity={0.45} />
              </mesh>
            </>}
            {Array.from({ length: twoLeaves ? 2 : 1 }, (_, index) => {
              const { leafWidth, leafHeight } = door;
              const leafCenter = twoLeaves ? (index === 0 ? door.left + leafWidth / 2 : door.right - leafWidth / 2) : 0;
              const rightHinge = twoLeaves ? index === 1 : hingeRight;
              const hingeX = rightHinge ? door.right : door.left;
              const direction = (rightHinge ? -1 : 1) * (swingOut ? -1 : 1);
              return (
                <group key={`door-leaf-${index}`} position={[hingeX, door.bottom, 0]} rotation={[0, doorsOpen ? direction * Math.PI / 2 : 0, 0]}>
                  {visual === "glazed-double" ? <group position={[leafCenter - hingeX, 0, 0]}>
                    <mesh position={[0, leafHeight/2, 0]}><boxGeometry args={[Math.max(.01,leafWidth-.10), Math.max(.001,leafHeight-.11), .025]} />
                      <meshStandardMaterial color="#779394" roughness={.16} transparent opacity={.41} depthWrite={false} /></mesh>
                    {[-1,1].map(side => <mesh key={side} position={[side*(leafWidth/2-.031),leafHeight/2,0]} castShadow>
                      <boxGeometry args={[.054,leafHeight,.071]}/><meshStandardMaterial color="#292C29" /></mesh>)}
                    {[.036,leafHeight*.40,leafHeight*.70,leafHeight-.042].map(y=><mesh key={y} position={[0,y,0]} castShadow>
                      <boxGeometry args={[Math.max(.001,leafWidth-.012),.050,.071]} /><meshStandardMaterial color="#292C29" /></mesh>)}
                  </group> : <mesh position={[leafCenter - hingeX, leafHeight / 2, 0]} castShadow receiveShadow>
                    <boxGeometry args={[leafWidth, leafHeight, 0.045]} />
                    <meshStandardMaterial color="#A9835D" roughness={0.72} />
                  </mesh>}
                  {visual === "french" && <mesh position={[leafCenter - hingeX, leafHeight / 2, 0.025]}><boxGeometry args={[leafWidth * 0.64, leafHeight * 0.68, 0.012]} /><meshStandardMaterial color="#A9DCEB" roughness={0.15} transparent opacity={0.52} /></mesh>}
                  {visual.startsWith("panels-") && Array.from({ length: Number(visual.slice(-1)) / 2 }, (_, panelIndex) => {
                    const panelCount = Number(visual.slice(-1)) / 2;
                    const panelHeight = leafHeight * 0.58 / panelCount;
                    return <mesh key={`door-panel-${panelIndex}`} position={[leafCenter - hingeX, leafHeight * 0.56 - panelIndex * panelHeight, 0.026]}><boxGeometry args={[leafWidth * 0.68, panelHeight * 0.72, 0.012]} /><meshStandardMaterial color="#B99673" roughness={0.75} /></mesh>;
                  })}
                  {visual === "louver" && Array.from({ length: 7 }, (_, slat) => <mesh key={`door-slat-${slat}`} position={[leafCenter - hingeX, leafHeight * 0.32 + slat * leafHeight * 0.055, 0.027]}><boxGeometry args={[leafWidth * 0.68, 0.018, 0.025]} /><meshStandardMaterial color="#75563D" roughness={0.78} /></mesh>)}
                </group>
              );
            })}
          </>
        )}

        {opening.type === "sliding-door" && !renderDoorModel && (
          <>
            {[sliding.fixedX, sliding.movingX].map((x, index) => (
              <mesh key={index} position={[x, door.leafCenterY, index === 0 ? 0.018 : -0.018]} castShadow>
                <boxGeometry args={[sliding.width, door.leafHeight, 0.022]} />
                <meshStandardMaterial color="#A9DCEB" roughness={0.18} transparent opacity={0.48} />
              </mesh>
            ))}
          </>
        )}
      </group>
      </group>
    </group>
  );
}

export function OpeningScene({
  walls,
  mode,
  target,
  doorsOpen,
}: {
  walls: SceneWall[];
  mode: WallViewMode;
  target: { x: number; z: number };
  doorsOpen: boolean;
}) {
  return (
    <group>
      {walls.flatMap((wall) =>
        wall.openings.map((opening) => (
          <OpeningFrame
            key={opening.id}
            wall={wall}
            opening={opening}
            mode={mode}
            target={target}
            doorsOpen={doorsOpen}
          />
        ))
      )}
    </group>
  );
}
