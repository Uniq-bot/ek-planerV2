"use client";

import { useEffect, useRef } from "react";
import type { BufferGeometry } from "three";

/** Owns the lifecycle for geometry passed through a primitive with dispose={null}. */
export function useOwnedGeometry(geometry: BufferGeometry) {
  const currentGeometry = useRef(geometry);
  const isMounted = useRef(false);

  useEffect(() => {
    currentGeometry.current = geometry;
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      queueMicrotask(() => {
        // A replacement is disposed after the next effect installs its geometry.
        // Strict Mode replays effects before this microtask, so the active geometry
        // stays alive during the development-only cleanup/setup cycle.
        if (currentGeometry.current !== geometry || !isMounted.current) {
          geometry.dispose();
        }
      });
    };
  }, [geometry]);
}
