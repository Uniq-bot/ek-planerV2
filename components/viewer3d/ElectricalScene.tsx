"use client";

import { FixturePointLight } from "./FixturePointLight";
import type { SceneElectricalPoint } from "@/lib/3d/sceneModel";
import { planToModelPosition } from "@/lib/3d/planOrientation";

type Vec3 = [number, number, number];
const WHITE = "#f3f1eb";
const SILVER = "#aeb6bf";
const GRAPHITE = "#283039";
const GLASS = "#b9d4e5";
const DIFFUSER = "#fff4d9";
const LIGHT_COLOR = "#ffe4bf";

function Block({ size, position = [0, 0, 0], rotation, color, glow = 0 }: {
  size: Vec3; position?: Vec3; rotation?: Vec3; color: string; glow?: number;
}) {
  return <mesh position={position} rotation={rotation}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={0.68} emissive={color} emissiveIntensity={glow} />
  </mesh>;
}

function Round({ size, position = [0, 0, 0], rotation, color, glow = 0 }: {
  size: Vec3; position?: Vec3; rotation?: Vec3; color: string; glow?: number;
}) {
  return <mesh position={position} rotation={rotation}>
    <cylinderGeometry args={[...size, 16]} />
    <meshStandardMaterial color={color} roughness={0.64} emissive={color} emissiveIntensity={glow} />
  </mesh>;
}

const FRONT: Vec3 = [Math.PI / 2, 0, 0];
const BLADES: readonly number[] = [0, Math.PI * 2 / 3, Math.PI * 4 / 3];

/** The plan anchor is the mounting surface; ceiling models extend down, wall models outward. */
function Luminaire({ variant, on, emit }: { variant: string; on: boolean; emit: boolean }) {
  const glow = on && emit ? 0.72 : 0;
  const pendant = variant === "pendant-light";
  const recessed = variant === "recessed-light";
  const linear = variant === "linear-light";
  const wall = variant === "wall-sconce";
  return <>
    {pendant ? <>
      <Round size={[0.068, 0.068, 0.024]} position={[0, -0.012, 0]} color={GRAPHITE} />
      <Round size={[0.007, 0.007, 0.31]} position={[0, -0.17, 0]} color={GRAPHITE} />
      <Round size={[0.055, 0.185, 0.16]} position={[0, -0.395, 0]} color="#5a5551" />
      <Round size={[0.163, 0.163, 0.012]} position={[0, -0.474, 0]} color={DIFFUSER} glow={glow} />
    </> : recessed ? <>
      <Round size={[0.0675, 0.0675, 0.014]} position={[0, -0.007, 0]} color={WHITE} />
      <Round size={[0.050, 0.050, 0.006]} position={[0, -0.015, 0]} color={GRAPHITE} />
      <Round size={[0.041, 0.041, 0.004]} position={[0, -0.019, 0]} color={DIFFUSER} glow={glow} />
    </> : linear ? <>
      <Block size={[1.15, 0.045, 0.073]} position={[0, -0.025, 0]} color={SILVER} />
      <Block size={[1.07, 0.019, 0.061]} position={[0, -0.053, 0]} color={DIFFUSER} glow={glow} />
    </> : wall ? <>
      <Block size={[0.095, 0.16, 0.029]} position={[0, 0, -0.009]} color={GRAPHITE} />
      <Block size={[0.094, 0.07, 0.075]} position={[0, 0, -0.053]} color="#81654a" />
      <Round size={[0.081, 0.057, 0.176]} position={[0, 0.08, -0.1]} color={DIFFUSER} glow={glow * 0.8} />
    </> : <>
      <Round size={[0.15, 0.15, 0.036]} position={[0, -0.021, 0]} color={SILVER} />
      <Round size={[0.135, 0.125, 0.035]} position={[0, -0.052, 0]} color={DIFFUSER} glow={glow} />
    </>}
    {emit && <FixturePointLight
      position={pendant ? [0, -0.52, 0] : wall ? [0, 0.14, -0.20] : [0, -0.095, 0]}
      color={LIGHT_COLOR} intensity={on ? (recessed ? 8 : linear ? 19 : 15) : 0} distance={6}
    />}
  </>;
}

function SwitchPlate({ variant, state }: { variant: string; state?: boolean }) {
  const dark = variant === "smart-switch";
  const controls = state === undefined ? "#82919a" : state ? "#3891bf" : "#27333b";
  return <>
    <Block size={[0.088, 0.111, 0.020]} color={dark ? GRAPHITE : WHITE} />
    {variant === "dimmer-switch" ? <>
      <Round size={[0.026, 0.026, 0.013]} rotation={FRONT} position={[0, 0, -0.016]} color={controls} />
      <Block size={[0.003, 0.018, 0.002]} position={[0, 0.012, -0.024]} color={WHITE} />
    </> : variant === "smart-switch" ? <>
      <Block size={[0.059, 0.072, 0.003]} position={[0, 0.004, -0.012]} color="#171c23" />
      <Block size={[0.027, 0.004, 0.002]} position={[0, 0.003, -0.015]} color={controls} glow={state ? 0.4 : 0} />
    </> : (variant === "double-switch" ? [-0.021, 0.021] : [0]).map((x) =>
      <Block key={x} size={[variant === "double-switch" ? 0.028 : 0.045, 0.057, 0.008]}
        position={[x, 0, -0.013]} rotation={[state ? -0.1 : 0.1, 0, 0]} color={controls} />)}
  </>;
}

function Receptacle({ variant }: { variant: string }) {
  const exterior = variant === "weatherproof-outlet";
  const usb = variant === "usb-outlet";
  return <>
    <Block size={[0.09, 0.123, exterior ? 0.033 : 0.017]} color={exterior ? SILVER : WHITE} />
    {exterior ? <>
      <Block size={[0.074, 0.103, 0.017]} position={[0, 0, -0.021]} color={GLASS} />
      <Block size={[0.077, 0.012, 0.022]} position={[0, 0.052, -0.02]} color={GRAPHITE} />
    </> : <>
      {(usb ? [0.023] : [0.027, -0.025]).map((y) => (
        <group key={y} position={[0, y, -0.009]}>
          <Round size={[0.025, 0.025, 0.003]} rotation={FRONT} color="#dbe0df" />
          {[-0.008, 0.008].map((x) =>
            <Block key={x} size={[0.003, 0.012, 0.002]} position={[x, 0.003, -0.002]} color={GRAPHITE} />)}
          <Round size={[0.003, 0.003, 0.002]} rotation={FRONT} position={[0, -0.009, -0.003]} color={GRAPHITE} />
        </group>
      ))}
      {usb && [-0.013, 0.013].map((x) =>
        <Block key={x} size={[0.017, 0.007, 0.003]} position={[x, -0.024, -0.01]} color={GRAPHITE} />)}
      {variant === "gfci-outlet" && <>
        <Block size={[0.016, 0.007, 0.004]} position={[-0.009, 0.002, -0.011]} color="#bc4b38" />
        <Block size={[0.016, 0.007, 0.004]} position={[0.009, 0.002, -0.011]} color={GRAPHITE} />
      </>}
    </>}
  </>;
}

function Equipment({ variant }: { variant: string }) {
  switch (variant) {
    case "ceiling-fan":
      return <>
        <Round size={[0.084, 0.084, 0.04]} position={[0, -0.02, 0]} color={GRAPHITE} />
        <Round size={[0.016, 0.016, 0.16]} position={[0, -0.103, 0]} color={GRAPHITE} />
        <Round size={[0.127, 0.122, 0.083]} position={[0, -0.205, 0]} color={GRAPHITE} />
        <Round size={[0.090, 0.078, 0.015]} position={[0, -0.253, 0]} color={SILVER} />
        {BLADES.map((angle) => <group key={angle} rotation={[0, angle, 0]}>
          <Block size={[0.465, 0.024, 0.112]} position={[0.335, -0.204, 0.025]} rotation={[0, 0.12, 0]} color="#795a46" />
        </group>)}
      </>;
    case "exhaust-fan":
      return <>
        <Block size={[0.245, 0.245, 0.057]} position={[0, 0, -0.016]} color={WHITE} />
        <Round size={[0.096, 0.096, 0.008]} position={[0, 0, -0.047]} rotation={FRONT} color={GRAPHITE} />
        {[-0.057, -0.038, -0.019, 0, 0.019, 0.038, 0.057].map((y) =>
          <Block key={y} size={[0.18, 0.006, 0.006]} position={[0, y, -0.055]} color={SILVER} />)}
      </>;
    case "split-ac":
      return <>
        <Block size={[0.832, 0.245, 0.158]} position={[0, 0.015, -0.079]} color={WHITE} />
        <Block size={[0.78, 0.143, 0.036]} position={[0, 0.028, -0.164]} color="#fbfaf6" />
        <Block size={[0.738, 0.044, 0.027]} position={[0, -0.077, -0.169]} color={GRAPHITE} />
        <Block size={[0.72, 0.013, 0.04]} position={[0, -0.08, -0.18]} rotation={[-0.19, 0, 0]} color={SILVER} />
        <Block size={[0.044, 0.007, 0.004]} position={[0.331, 0.055, -0.184]} color="#638b86" />
      </>;
    case "smoke-alarm":
    case "co-alarm":
      return <>
        <Round size={[0.066, 0.066, 0.024]} position={[0, -0.013, 0]} color={WHITE} />
        <Round size={[0.053, 0.057, 0.016]} position={[0, -0.031, 0]} color="#e1e4e5" />
        {variant === "co-alarm" ? <>
          <Block size={[0.045, 0.003, 0.018]} position={[0, -0.04, -0.017]} color={GRAPHITE} />
          <Block size={[0.021, 0.004, 0.006]} position={[0, -0.043, -0.017]} color="#9bbb91" />
        </> : [-0.026, -0.013, 0, 0.013, 0.026].map((x) =>
          <Block key={x} size={[0.003, 0.006, 0.026]} position={[x, -0.04, -0.015]} color={SILVER} />)}
        <Round size={[0.004, 0.004, 0.004]} position={[0, -0.042, 0.03]} color={variant === "co-alarm" ? "#4f9477" : "#c95e42"} />
      </>;
    case "doorbell":
      return <>
        <Block size={[0.047, 0.127, 0.024]} color={GRAPHITE} />
        <Round size={[0.011, 0.011, 0.007]} rotation={FRONT} position={[0, 0.031, -0.015]} color="#131b20" />
        <Round size={[0.015, 0.015, 0.007]} rotation={FRONT} position={[0, -0.026, -0.015]} color={GLASS} />
      </>;
    case "security-camera":
      return <>
        <Round size={[0.042, 0.042, 0.018]} rotation={FRONT} color={SILVER} />
        <Block size={[0.026, 0.028, 0.095]} position={[0, -0.014, -0.048]} color={WHITE} />
        <group position={[0, -0.034, -0.113]} rotation={[-0.24, 0, 0]}>
          <Round size={[0.043, 0.043, 0.126]} rotation={FRONT} color={WHITE} />
          <Round size={[0.032, 0.032, 0.012]} rotation={FRONT} position={[0, 0, -0.069]} color={GRAPHITE} />
          <Round size={[0.016, 0.016, 0.006]} rotation={FRONT} position={[0, 0, -0.077]} color={GLASS} />
        </group>
      </>;
    case "data-jack":
      return <>
        <Block size={[0.082, 0.082, 0.017]} color={WHITE} />
        <Block size={[0.044, 0.035, 0.006]} position={[0, 0, -0.009]} color={SILVER} />
        <Block size={[0.024, 0.016, 0.006]} position={[0, 0, -0.014]} color={GRAPHITE} />
        <Block size={[0.011, 0.006, 0.005]} position={[0, -0.008, -0.013]} color={GRAPHITE} />
      </>;
    default:
      return <>
        <Block size={[0.34, 0.42, 0.069]} position={[0, 0, -0.019]} color={SILVER} />
        <Block size={[0.315, 0.392, 0.015]} position={[0, 0, -0.057]} color={WHITE} />
        <Block size={[0.234, 0.074, 0.006]} position={[0, 0.057, -0.065]} color="#556475" />
        <Block size={[0.018, 0.048, 0.011]} position={[0.119, -0.058, -0.068]} color={GRAPHITE} />
      </>;
  }
}

export function ElectricalScene({ points, switchedLights, switches, emit, walking, onToggle }: {
  points: SceneElectricalPoint[];
  switchedLights: ReadonlySet<string>;
  switches: ReadonlyMap<string, boolean>;
  emit: boolean;
  walking: boolean;
  onToggle: (id: string) => void;
}) {
  return <group>
    {points.map(({ object, floorElevationMm }) => {
      const state = switches.get(object.id);
      return <group key={object.id}
        position={planToModelPosition(object.x, object.elevationMm + floorElevationMm, object.y)}
        rotation={[0, object.rotation * Math.PI / 180, 0]}
        userData={object.type === "switch" ? { planObjectId: object.id } : undefined}
        onClick={!walking && state !== undefined ? (event) => { event.stopPropagation(); onToggle(object.id); } : undefined}>
        {object.type === "light" ? <Luminaire variant={object.variant} on={!switchedLights.has(object.id)} emit={emit} />
          : object.type === "switch" ? <SwitchPlate variant={object.variant} state={state} />
          : object.type === "outlet" ? <Receptacle variant={object.variant} />
          : <Equipment variant={object.variant} />}
      </group>;
    })}
  </group>;
}
