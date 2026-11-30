"use client";

import { useEffect, useRef } from "react";
import type { BufferGeometry } from "three";

/** Disposes replaced geometry; R3F owns disposal of the geometry still attached at unmount. */
export function useOwnedGeometry(geometry: BufferGeometry) {
  const currentGeometry = useRef(geometry);

  useEffect(() => {
    currentGeometry.current = geometry;
    return () => {
      queueMicrotask(() => {
        // R3F disposes the currently attached geometry when its owning mesh unmounts.
        // This hook only handles geometry replaced while that mesh stays mounted.
        if (currentGeometry.current !== geometry) {
          geometry.dispose();
        }
      });
    };
  }, [geometry]);
}
