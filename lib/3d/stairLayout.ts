import type { SceneStructure } from "./sceneModel";

export interface StairTreadLayout {
  x: number;
  z: number;
  run: number;
  spacing: number;
  flightWidth: number;
  top: number;
  rotation: number;
  flight: number;
}

export function stairTreads(item: SceneStructure, width: number, depth: number, height: number): StairTreadLayout[] {
  const count = Math.max(1, item.stepCount ?? 12);
  const shape = item.stairShape ?? "straight";
  const down = item.stairDirection === "down";
  const going = item.stepDepthMm && item.stepDepthMm > 0 ? item.stepDepthMm / 1000 : Infinity;
  const riseAt = (index: number) => height * (down ? count - index : index + 1) / count;
  if (shape === "straight-landings" && (item.landingCount ?? 1) > 0) {
    const landingCount = Math.min(8, Math.max(0, item.landingCount ?? 1), count - 1);
    const flightCount = landingCount + 1;
    const landingWidth = Math.min(width / (landingCount + 2), depth * 0.75);
    const flightRun = (width - landingWidth * landingCount) / flightCount;
    const baseSteps = Math.floor(count / flightCount);
    const remainder = count % flightCount;
    let globalStep = 0;
    return Array.from({ length: flightCount }, (_, flight) => {
      const flightSteps = baseSteps + (flight < remainder ? 1 : 0);
      const stride = flightRun / flightSteps;
      const startX = -width / 2 + flight * (flightRun + landingWidth);
      const flightTreads = Array.from({ length: flightSteps }, (_, stepIndex) => {
        const tread = {
          x: startX + stride * (stepIndex + 0.5),
          z: 0,
          run: Math.min(stride, going),
          spacing: stride,
          flightWidth: depth,
          top: riseAt(globalStep + stepIndex),
          rotation: 0,
          flight,
        };
        return tread;
      });
      globalStep += flightSteps;
      return flightTreads;
    }).flat();
  }
  if (shape === "l-shaped") {
    const firstCount = Math.ceil(count / 2);
    const secondCount = count - firstCount;
    const turn = Math.min(width, depth) / 2;
    const runOne = (width - turn) / firstCount;
    const runTwo = secondCount > 0 ? (depth - turn) / secondCount : 0;
    return [
      ...Array.from({ length: firstCount }, (_, index) => ({
        x: -width / 2 + runOne * (index + 0.5),
        z: -depth / 2 + turn / 2,
        run: Math.min(runOne, going),
        spacing: runOne,
        flightWidth: turn,
        top: riseAt(index),
        rotation: 0,
        flight: 0,
      })),
      ...Array.from({ length: secondCount }, (_, index) => ({
        x: width / 2 - turn / 2,
        z: -depth / 2 + turn + runTwo * (index + 0.5),
        run: Math.min(runTwo, going),
        spacing: runTwo,
        flightWidth: turn,
        top: riseAt(firstCount + index),
        // The second flight runs toward positive local Z. Three.js rotates the
        // tread's local X axis toward positive Z with a negative Y rotation.
        rotation: -Math.PI / 2,
        flight: 1,
      })),
    ];
  }
  if (shape === "u-shaped") {
    const firstCount = Math.ceil(count / 2);
    const secondCount = count - firstCount;
    const turn = Math.min(width, depth) / 2;
    const runOne = (width - turn) / firstCount;
    const runTwo = secondCount > 0 ? (width - turn) / secondCount : runOne;
    const centralGap = Math.min(0.2, depth * 0.2);
    const flightWidth = Math.max(0.05, (depth - centralGap) / 2);
    const flightOffset = centralGap / 2 + flightWidth / 2;
    return [
      ...Array.from({ length: firstCount }, (_, index) => ({
        x: -width / 2 + runOne * (index + 0.5),
        z: -flightOffset,
        run: Math.min(runOne, going),
        spacing: runOne,
        flightWidth,
        top: riseAt(index),
        rotation: 0,
        flight: 0,
      })),
      ...Array.from({ length: secondCount }, (_, index) => ({
        x: width / 2 - turn - runTwo * (index + 0.5),
        z: flightOffset,
        run: Math.min(runTwo, going),
        spacing: runTwo,
        flightWidth,
        top: riseAt(firstCount + index),
        rotation: 0,
        flight: 1,
      })),
    ];
  }
  if (shape === "spiral") {
    const radius = Math.min(width, depth) * 0.32;
    const angleSpan = Math.PI * 1.6;
    return Array.from({ length: count }, (_, index) => {
      const angle = -angleSpan / 2 + angleSpan * (index + 0.5) / count;
      return {
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        run: Math.min(going, Math.max(0.16, radius * angleSpan / count)),
        spacing: Math.max(0.16, 2 * radius * Math.sin(angleSpan / count / 2)),
        flightWidth: Math.min(width, depth) * 0.42,
        top: riseAt(index),
        rotation: -angle,
        flight: 0,
      };
    });
  }
  const stride = width / count;
  const run = Math.min(stride, going);
  return Array.from({ length: count }, (_, index) => ({
    x: -width / 2 + stride * (index + 0.5),
    z: 0,
    run,
    spacing: stride,
    flightWidth: depth,
    top: riseAt(index),
    rotation: 0,
    flight: 0,
  }));
}

export interface StairLandingLayout {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
}

export function stairLandings(
  item: SceneStructure,
  treads: StairTreadLayout[],
  width: number,
  depth: number
): StairLandingLayout[] {
  const flights = new Map<number, StairTreadLayout[]>();
  for (const tread of treads) flights.set(tread.flight, [...(flights.get(tread.flight) ?? []), tread]);
  const orderedFlights = [...flights.values()];
  if (item.stairShape === "l-shaped" && orderedFlights[0]?.length) {
    const turn = Math.min(width, depth) / 2;
    return [{ x: width / 2 - turn / 2, y: orderedFlights[0][orderedFlights[0].length - 1].top - 0.04, z: -depth / 2 + turn / 2, width: turn, depth: turn }];
  }
  if (item.stairShape === "u-shaped" && orderedFlights[0]?.length) {
    const turn = Math.min(width, depth) / 2;
    return [{ x: width / 2 - turn / 2, y: orderedFlights[0][orderedFlights[0].length - 1].top - 0.04, z: 0, width: turn, depth }];
  }
  if (item.stairShape !== "straight-landings") return [];

  return orderedFlights.slice(0, -1).flatMap((flight, index) => {
    const nextFlight = orderedFlights[index + 1];
    const last = flight[flight.length - 1];
    const next = nextFlight?.[0];
    if (!last || !next) return [];
    const startX = last.x + last.spacing / 2;
    const endX = next.x - next.spacing / 2;
    const landingWidth = Math.max(0.08, endX - startX);
    return [{
      x: (startX + endX) / 2,
      y: last.top - 0.04,
      z: 0,
      width: landingWidth,
      depth,
    }];
  });
}

