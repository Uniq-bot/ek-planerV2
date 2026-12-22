"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";

/** Fixture shadows use a modest map for each cube face. The viewer caches
 * these maps and refreshes them when geometry or fixture state changes. */
export function FixturePointLight({position, color, intensity, distance}: {
  position: [number, number, number];
  color: string;
  intensity: number;
  distance: number;
}) {
  const invalidate = useThree(state => state.invalidate);
  const dirty = useRef(true);
  const [x,y,z] = position;
  useLayoutEffect(() => {
    dirty.current = true;
    invalidate();
  }, [invalidate, x, y, z, color, intensity, distance]);
  useFrame(({gl}) => {
    if (!dirty.current) return;
    gl.shadowMap.needsUpdate = true;
    dirty.current = false;
  });
  if (intensity <= 0) return null;
  return <pointLight
    position={position} color={color} intensity={intensity} distance={distance} decay={2}
    castShadow
    shadow-mapSize-width={256} shadow-mapSize-height={256}
    shadow-camera-near={0.025}
    shadow-bias={-0.0001} shadow-normalBias={0.002}
  />;
}
