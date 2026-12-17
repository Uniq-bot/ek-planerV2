"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, Check, RotateCcw } from "lucide-react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Path, Shape } from "three";
import { signedPolygonArea } from "@/lib/geometry/floorOpening";
import { stairOpeningFootprintLocal, transformStairLocalPolygon } from "@/lib/floors/stairGeometry";
import type { ProjectFloor } from "@/types/project";
import type { StairDesignValues, StairShape } from "@/types/objects";
import type { SceneStructure } from "@/lib/3d/sceneModel";
import { StructureScene } from "@/components/viewer3d/StructureScene";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const STAIR_SHAPES: Array<{ id: StairShape; name: string; description: string }> = [
  { id: "straight", name: "Straight", description: "Single flight" },
  { id: "open-riser", name: "Open riser", description: "Light open treads" },
  { id: "l-shaped", name: "L-shaped", description: "Quarter-turn landing" },
  { id: "u-shaped", name: "U-shaped", description: "Half-turn landing" },
  { id: "spiral", name: "Spiral", description: "Compact winding flight" },
  { id: "helical", name: "Helical", description: "Curved flight without a center pole" },
  { id: "floating", name: "Floating", description: "Open treads with concealed support" },
  { id: "ladder", name: "Ladder", description: "Steep access ladder" },
  { id: "straight-landings", name: "Straight with landings", description: "Straight flights with rests" },
  { id: "elevator", name: "Elevator", description: "Vertical lift shaft" },
];

interface StairDesignerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  floors: ProjectFloor[];
  initialValues: StairDesignValues;
  onApply: (values: StairDesignValues) => void;
}

function StairPreview({ values, riseMm }: { values: StairDesignValues; riseMm: number }) {
  const width = values.widthMm / 1000;
  const depth = values.depthMm / 1000;
  const rise = riseMm / 1000;
  const cameraDistance = Math.max(4, Math.max(width, depth, rise) * 1.8);
  const previewFloorShape = useMemo(() => {
    const shape = new Shape();
    const halfWidth = width / 2 + 0.35;
    const halfDepth = depth / 2 + 0.35;
    shape.moveTo(-halfWidth, -halfDepth);
    shape.lineTo(halfWidth, -halfDepth);
    shape.lineTo(halfWidth, halfDepth);
    shape.lineTo(-halfWidth, halfDepth);
    shape.closePath();
    if (values.openingAuto !== false) {
      const clearance = Math.max(0, values.openingClearanceMm ?? 100);
      const localOpening = stairOpeningFootprintLocal({
        width: values.widthMm,
        depth: values.depthMm,
        stairShape: values.stairShape,
        stepCount: values.stepCount,
        stepDepthMm: values.stepDepthMm,
        landingCount: values.landingCount,
        spiralOuterRadiusMm: values.spiralOuterRadiusMm,
        centralPoleEnabled: values.centralPoleEnabled,
        centralPoleRadiusMm: values.centralPoleRadiusMm,
        stairOpeningShape: values.stairOpeningShape,
      }, clearance);
      const stairRotation = values.rotationDeg ?? 0;
      const rotationRad = stairRotation * Math.PI / 180;
      const openingCenter = {
        x: (values.openingOffsetXmm ?? 0) * Math.cos(rotationRad) - (values.openingOffsetYmm ?? 0) * Math.sin(rotationRad),
        y: (values.openingOffsetXmm ?? 0) * Math.sin(rotationRad) + (values.openingOffsetYmm ?? 0) * Math.cos(rotationRad),
      };
      const openingPoints = transformStairLocalPolygon(
        localOpening,
        openingCenter.x,
        openingCenter.y,
        stairRotation + (values.openingRotationDeg ?? 0)
      );
      const orderedPoints = signedPolygonArea(openingPoints) < 0 ? openingPoints : [...openingPoints].reverse();
      const opening = new Path();
      orderedPoints.forEach((point, index) => {
        const x = point.x / 1000;
        const y = point.y / 1000;
        if (index === 0) opening.moveTo(x, y);
        else opening.lineTo(x, y);
      });
      opening.closePath();
      shape.holes.push(opening);
    }
    return shape;
  }, [width, depth, values.stairShape, values.openingAuto, values.spiralOuterRadiusMm, values.centralPoleEnabled, values.centralPoleRadiusMm, values.stairOpeningShape, values.openingClearanceMm, values.widthMm, values.depthMm, values.stepCount, values.stepDepthMm, values.landingCount, values.openingOffsetXmm, values.openingOffsetYmm, values.openingRotationDeg, values.rotationDeg]);
  const previewStair: SceneStructure = {
    id: "stair-design-preview",
    floorId: "preview",
    type: "stairs",
    material: "concrete",
    xMm: 0,
    yMm: 0,
    floorElevationMm: 0,
    elevationMm: 0,
    widthMm: values.widthMm,
    depthMm: values.depthMm,
    heightMm: riseMm,
    rotationRad: (values.rotationDeg ?? 0) * Math.PI / 180,
    stepCount: values.stepCount,
    stairDirection: "up",
    stairShape: values.stairShape,
    stepDepthMm: values.stepDepthMm,
    landingCount: values.landingCount,
    spiralOuterRadiusMm: values.spiralOuterRadiusMm,
    spiralInnerRadiusMm: values.spiralInnerRadiusMm,
    spiralTurns: values.spiralTurns,
    clockwise: values.clockwise,
    treadThicknessMm: values.treadThicknessMm,
    centralPoleEnabled: values.centralPoleEnabled,
    centralPoleRadiusMm: values.centralPoleRadiusMm,
    centralPoleMaterial: values.centralPoleMaterial,
    outerRailingEnabled: values.outerRailingEnabled,
    leftRailingEnabled: values.leftRailingEnabled,
    rightRailingEnabled: values.rightRailingEnabled,
    innerRailingEnabled: values.innerRailingEnabled,
    railingStyle: values.railingStyle,
    railingMaterial: values.railingMaterial,
    railingColor: values.railingColor,
    glassOpacity: values.glassOpacity,
    railingHeightMm: values.railingHeightMm,
    balusterSpacingMm: values.balusterSpacingMm,
    handrailThicknessMm: values.handrailThicknessMm,
    openingAuto: values.openingAuto,
    openingClearanceMm: values.openingClearanceMm,
    stairOpeningShape: values.stairOpeningShape,
  };

  return (
    <Canvas
      key={`${values.widthMm}:${values.depthMm}:${riseMm}`}
      frameloop="demand"
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [cameraDistance, cameraDistance * 0.8, cameraDistance], fov: 42, near: 0.05, far: 100 }}
      gl={{ antialias: true, powerPreference: "low-power" }}
      aria-label={`${values.stairShape} stair 3D preview`}
    >
      <color attach="background" args={["#FFFFFF"]} />
      <ambientLight intensity={1.05} />
      <directionalLight position={[5, 8, 5]} intensity={2.1} castShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
        <shapeGeometry args={[previewFloorShape]} />
        <meshStandardMaterial color="#F1F3F5" roughness={0.9} />
      </mesh>
      <StructureScene items={[previewStair]} />
      <OrbitControls makeDefault enableDamping enableZoom enableRotate enablePan={false} target={[0, rise / 2, 0]} minDistance={0.5} maxDistance={25} minPolarAngle={0.05} maxPolarAngle={Math.PI} />
    </Canvas>
  );
}

export function StairDesignerDialog({
  open,
  onOpenChange,
  floors,
  initialValues,
  onApply,
}: StairDesignerDialogProps) {
  const [values, setValues] = useState(initialValues);
  const sortedFloors = useMemo(() => [...floors].sort((a, b) => a.elevationMm - b.elevationMm), [floors]);
  const fromFloor = floors.find((floor) => floor.id === values.fromFloorId);
  const toFloor = floors.find((floor) => floor.id === values.toFloorId);
  const riseMm = fromFloor && toFloor
    ? Math.abs(toFloor.elevationMm - fromFloor.elevationMm)
    : fromFloor?.floorToFloorHeightMm ?? 3000;
  const riserMm = riseMm / Math.max(1, values.stepCount);
  const ratio = 2 * riserMm + values.stepDepthMm;
  const checks = [
    { name: "Riser height", good: riserMm >= 150 && riserMm <= 200, detail: `${Math.round(riserMm)} mm · target 150–200` },
    { name: "Going depth", good: values.stepDepthMm >= 220 && values.stepDepthMm <= 320, detail: `${values.stepDepthMm} mm · target 220–320` },
    { name: "Step proportion", good: ratio >= 600 && ratio <= 650, detail: `2R + G = ${Math.round(ratio)} mm` },
    { name: "Stair width", good: Math.min(values.widthMm, values.depthMm) >= 800, detail: `${Math.min(values.widthMm, values.depthMm)} mm · target ≥800` },
    { name: "Floor rise", good: riseMm > 0, detail: `${Math.round(riseMm)} mm total rise` },
    { name: "Floor connection", good: values.fromFloorId !== values.toFloorId, detail: values.toFloorId ? "Two different levels" : "Uses default story height" },
  ];
  const passing = checks.filter((check) => check.good).length;
  const floorConnectionValid = !values.toFloorId || values.fromFloorId !== values.toFloorId;

  const setNumber = (key: "stepCount" | "stepDepthMm" | "landingCount" | "widthMm" | "depthMm" | "spiralOuterRadiusMm" | "spiralInnerRadiusMm" | "spiralTurns" | "treadThicknessMm" | "centralPoleRadiusMm" | "railingHeightMm" | "balusterSpacingMm" | "handrailThicknessMm" | "openingClearanceMm" | "headroomClearanceMm" | "wallSnapDistanceMm" | "wallClearanceMm" | "openingOffsetXmm" | "openingOffsetYmm" | "openingRotationDeg" | "rotationDeg", value: number) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const reset = () => setValues(initialValues);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-6xl overflow-y-auto p-0">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 pr-12">
          <div>
            <DialogTitle>Stair configurator</DialogTitle>
            <DialogDescription>Set the connected levels, shape, rise and footprint.</DialogDescription>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        </div>

        <div className="grid gap-4 p-4 md:grid-cols-[minmax(300px,1fr)_minmax(340px,1.15fr)]">
          <div className="space-y-4">
            <section className="space-y-2 rounded-lg border border-slate-200 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Stair connects</h3>
              <div className="space-y-1">
                <Label htmlFor="stair-from-floor">From level</Label>
                <select id="stair-from-floor" value={values.fromFloorId} onChange={(event) => setValues((v) => ({ ...v, fromFloorId: event.target.value }))} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs">
                  {sortedFloors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name} · {Math.round(floor.elevationMm / 10)} cm</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between"><Label htmlFor="stair-to-floor">To level</Label><button type="button" className="text-2xs text-blue-700 hover:underline" onClick={() => setValues((v) => {
                  if (v.toFloorId) return { ...v, fromFloorId: v.toFloorId, toFloorId: v.fromFloorId };
                  const next = sortedFloors.find((floor) => floor.id !== v.fromFloorId);
                  return next ? { ...v, fromFloorId: next.id, toFloorId: v.fromFloorId } : v;
                })}><ArrowDownUp className="mr-1 inline h-3 w-3" />Swap</button></div>
                <select id="stair-to-floor" value={values.toFloorId} onChange={(event) => setValues((v) => ({ ...v, toFloorId: event.target.value }))} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs">
                  <option value="">Default story height</option>
                  {sortedFloors.filter((floor) => floor.id !== values.fromFloorId).map((floor) => <option key={floor.id} value={floor.id}>{floor.name} · {Math.round(floor.elevationMm / 10)} cm</option>)}
                </select>
              </div>
              <div className="rounded-md bg-slate-50 px-2.5 py-2 text-xs text-slate-600">Total rise <strong className="float-right text-slate-900">{Math.round(riseMm)} mm</strong></div>
            </section>

            <section className="space-y-2 rounded-lg border border-slate-200 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Shape</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {STAIR_SHAPES.map((shape) => (
                  <button key={shape.id} type="button" aria-pressed={values.stairShape === shape.id} onClick={() => setValues((v) => ({ ...v, stairShape: shape.id, ...(shape.id === "helical" ? { centralPoleEnabled: false, innerRailingEnabled: true } : shape.id === "spiral" ? { centralPoleEnabled: true } : {}) }))} className={cn("rounded-md border px-2 py-2 text-left text-2xs cursor-pointer", values.stairShape === shape.id ? "border-blue-400 bg-blue-50 text-blue-800" : "border-slate-200 hover:bg-slate-50")}>
                    <span className="block font-semibold">{shape.name}</span><span className="text-slate-500">{shape.description}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2 rounded-lg border border-slate-200 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Wall alignment</h3>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={values.wallAlignmentAuto !== false} onChange={(event) => setValues((current) => ({ ...current, wallAlignmentAuto: event.target.checked }))} /> Align to nearby wall automatically</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(values.manualPositionOverride)} onChange={(event) => setValues((current) => ({ ...current, manualPositionOverride: event.target.checked }))} /> Manual positioning override</label>
              <div className="space-y-1"><Label htmlFor="stair-wall-side">Alignment side</Label><select id="stair-wall-side" value={values.wallAlignmentMode ?? "auto"} onChange={(event) => setValues((current) => ({ ...current, wallAlignmentMode: event.target.value as NonNullable<StairDesignValues["wallAlignmentMode"]> }))} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs"><option value="auto">Nearest side</option><option value="left">Left wall</option><option value="right">Right wall</option><option value="center">Center / free placement</option></select></div>
              {values.wallAlignmentAuto !== false && values.wallAlignmentMode !== "center" && <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label htmlFor="stair-wall-snap">Snap distance (mm)</Label><Input id="stair-wall-snap" type="number" min={0} max={5000} step={50} value={values.wallSnapDistanceMm ?? 700} onChange={(event) => setNumber("wallSnapDistanceMm", Math.max(0, Number(event.target.value) || 0))} /></div><div className="space-y-1"><Label htmlFor="stair-wall-clearance">Wall clearance (mm)</Label><Input id="stair-wall-clearance" type="number" min={0} max={1000} step={10} value={values.wallClearanceMm ?? 80} onChange={(event) => setNumber("wallClearanceMm", Math.max(0, Number(event.target.value) || 0))} /></div></div>}
              <p className="text-2xs text-slate-500">If no wall is within range, the stair stays at the chosen position.</p>
            </section>

            <section className="space-y-2 rounded-lg border border-slate-200 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Size and exact values</h3>
              <div role="group" aria-label="Stair direction" className="grid grid-cols-4 gap-1">
                {["→", "↓", "←", "↑"].map((arrow, index) => {
                  const angle = index * 90;
                  return (
                    <button key={angle} type="button"
                      aria-pressed={(((values.rotationDeg ?? 0) % 360) + 360) % 360 === angle}
                      className="rounded border py-1 text-xs aria-pressed:border-blue-600 aria-pressed:bg-blue-50"
                      onClick={() => setNumber("rotationDeg", angle)}>
                      {arrow} {angle}°
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label htmlFor="stair-step-count">Risers</Label><Input id="stair-step-count" type="number" min={1} max={80} value={values.stepCount} onChange={(event) => setNumber("stepCount", Math.max(1, Number(event.target.value) || 1))} /></div>
                <div className="space-y-1"><Label htmlFor="stair-going">Going (mm)</Label><Input id="stair-going" type="number" min={50} step={10} value={values.stepDepthMm} onChange={(event) => setNumber("stepDepthMm", Math.max(50, Number(event.target.value) || 50))} /></div>
                <div className="space-y-1"><Label htmlFor="stair-width">Footprint X (mm)</Label><Input id="stair-width" type="number" min={300} step={50} value={values.widthMm} onChange={(event) => setNumber("widthMm", Math.max(300, Number(event.target.value) || 300))} /></div>
                <div className="space-y-1"><Label htmlFor="stair-depth">Footprint Y (mm)</Label><Input id="stair-depth" type="number" min={300} step={50} value={values.depthMm} onChange={(event) => setNumber("depthMm", Math.max(300, Number(event.target.value) || 300))} /></div>
                <div className="space-y-1"><Label htmlFor="stair-landings">Landings</Label><Input id="stair-landings" type="number" min={0} max={8} value={values.landingCount} onChange={(event) => setNumber("landingCount", Math.max(0, Math.min(8, Number(event.target.value) || 0)))} /></div>
                <div className="space-y-1"><Label htmlFor="stair-rotation">Rotation (deg)</Label><Input id="stair-rotation" type="number" step={5} value={values.rotationDeg ?? 0} onChange={(event) => setNumber("rotationDeg", Number(event.target.value) || 0)} /></div>
                <div className="space-y-1"><Label>Riser height</Label><Input readOnly value={`${Math.round(riserMm)} mm`} /></div>
              </div>
            </section>
            {(values.stairShape === "spiral" || values.stairShape === "helical") && (
              <section className="space-y-3 rounded-lg border border-slate-200 p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Spiral structure</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1"><Label htmlFor="spiral-radius">Outer radius (mm)</Label><Input id="spiral-radius" type="number" min={500} max={2500} step={10} value={values.spiralOuterRadiusMm ?? 1100} onChange={(event) => {
                    const radius = Math.max(500, Number(event.target.value) || 500);
                    setValues((current) => ({ ...current, spiralOuterRadiusMm: radius, widthMm: radius * 2, depthMm: radius * 2 }));
                  }} /></div>
                  <div className="space-y-1"><Label htmlFor="spiral-inner-radius">Inner radius (mm)</Label><Input id="spiral-inner-radius" type="number" min={40} max={600} step={5} value={values.spiralInnerRadiusMm ?? 115} onChange={(event) => setNumber("spiralInnerRadiusMm", Math.max(40, Number(event.target.value) || 40))} /></div>
                  <div className="space-y-1"><Label htmlFor="spiral-turns">Turns</Label><Input id="spiral-turns" type="number" min={0.25} max={2} step={0.05} value={values.spiralTurns ?? 1} onChange={(event) => setNumber("spiralTurns", Math.max(0.25, Math.min(2, Number(event.target.value) || 0.25)))} /></div>
                  <div className="space-y-1"><Label htmlFor="spiral-tread-thickness">Tread thickness (mm)</Label><Input id="spiral-tread-thickness" type="number" min={20} max={120} step={5} value={values.treadThicknessMm ?? 50} onChange={(event) => setNumber("treadThicknessMm", Math.max(20, Number(event.target.value) || 20))} /></div>
                </div>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={values.clockwise !== false} onChange={(event) => setValues((current) => ({ ...current, clockwise: event.target.checked }))} /> Clockwise rotation</label>
                {values.stairShape === "spiral" && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={values.centralPoleEnabled !== false} onChange={(event) => setValues((current) => ({ ...current, centralPoleEnabled: event.target.checked }))} /> Central support pole</label>}
                {values.stairShape === "spiral" && values.centralPoleEnabled !== false && <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label htmlFor="spiral-pole-radius">Pole radius (mm)</Label><Input id="spiral-pole-radius" type="number" min={20} max={250} step={5} value={values.centralPoleRadiusMm ?? 80} onChange={(event) => setNumber("centralPoleRadiusMm", Math.max(20, Number(event.target.value) || 20))} /></div><div className="space-y-1"><Label htmlFor="spiral-pole-material">Pole material</Label><select id="spiral-pole-material" value={values.centralPoleMaterial ?? "steel"} onChange={(event) => setValues((current) => ({ ...current, centralPoleMaterial: event.target.value as "steel" | "concrete" | "wood" }))} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs"><option value="steel">Steel</option><option value="concrete">Concrete</option><option value="wood">Wood</option></select></div></div>}
              </section>
            )}
            <section className="space-y-3 rounded-lg border border-slate-200 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Railings & safety</h3>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={values.outerRailingEnabled !== false} onChange={(event) => setValues((current) => ({ ...current, outerRailingEnabled: event.target.checked }))} /> Enable railings</label>
              {values.stairShape !== "spiral" && values.stairShape !== "helical" && <div className="grid grid-cols-2 gap-2"><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={values.leftRailingEnabled !== false} onChange={(event) => setValues((current) => ({ ...current, leftRailingEnabled: event.target.checked }))} /> Left railing</label><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={values.rightRailingEnabled !== false} onChange={(event) => setValues((current) => ({ ...current, rightRailingEnabled: event.target.checked }))} /> Right railing</label></div>}
              {(values.stairShape === "spiral" || values.stairShape === "helical") && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(values.innerRailingEnabled)} onChange={(event) => setValues((current) => ({ ...current, innerRailingEnabled: event.target.checked }))} /> Inner handrail</label>}
              {values.outerRailingEnabled !== false && <>
                <div className="space-y-1"><Label htmlFor="stair-railing-style">Railing style</Label><select id="stair-railing-style" value={values.railingStyle ?? "vertical-metal"} onChange={(event) => setValues((current) => ({ ...current, railingStyle: event.target.value as StairDesignValues["railingStyle"] }))} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs"><option value="vertical-metal">Vertical metal balusters</option><option value="wood-balusters">Wooden balusters</option><option value="glass">Glass panels</option><option value="horizontal-bars">Horizontal bars</option><option value="cable">Cable rail</option><option value="solid">Solid panel</option></select></div>
                <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label htmlFor="stair-railing-height">Railing height (mm)</Label><Input id="stair-railing-height" type="number" min={700} max={1200} step={10} value={values.railingHeightMm ?? 900} onChange={(event) => setNumber("railingHeightMm", Math.max(700, Math.min(1200, Number(event.target.value) || 700)))} /></div><div className="space-y-1"><Label htmlFor="stair-baluster-spacing">Post spacing (mm)</Label><Input id="stair-baluster-spacing" type="number" min={40} max={300} step={5} value={values.balusterSpacingMm ?? 110} onChange={(event) => setNumber("balusterSpacingMm", Math.max(40, Math.min(300, Number(event.target.value) || 40)))} /></div></div>
                <details className="rounded-md bg-slate-50 p-2"><summary className="cursor-pointer text-xs font-medium">Advanced materials</summary><div className="mt-2 grid grid-cols-2 gap-2"><div className="space-y-1"><Label htmlFor="stair-railing-material">Railing material</Label><select id="stair-railing-material" value={values.railingMaterial ?? "stainless"} onChange={(event) => setValues((current) => ({ ...current, railingMaterial: event.target.value as StairDesignValues["railingMaterial"] }))} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs"><option value="stainless">Stainless steel</option><option value="black-steel">Black steel</option><option value="wood">Wood</option><option value="glass">Glass</option><option value="concrete">Concrete</option></select></div><div className="space-y-1"><Label htmlFor="stair-railing-color">Color / glass tint</Label><Input id="stair-railing-color" type="color" value={values.railingColor ?? "#475569"} onChange={(event) => setValues((current) => ({ ...current, railingColor: event.target.value }))} /></div>{values.railingStyle === "glass" && <div className="space-y-1"><Label htmlFor="stair-glass-opacity">Glass transparency</Label><Input id="stair-glass-opacity" type="range" min={0.1} max={0.8} step={0.01} value={values.glassOpacity ?? 0.34} onChange={(event) => setValues((current) => ({ ...current, glassOpacity: Number(event.target.value) }))} /></div>}<div className="space-y-1"><Label htmlFor="stair-handrail-thickness">Handrail thickness (mm)</Label><Input id="stair-handrail-thickness" type="number" min={25} max={100} step={5} value={values.handrailThicknessMm ?? 45} onChange={(event) => setNumber("handrailThicknessMm", Math.max(25, Number(event.target.value) || 25))} /></div></div></details>
              </>}
            </section>
            <section className="space-y-2 rounded-lg border border-slate-200 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Floor opening</h3>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={values.openingAuto !== false} onChange={(event) => setValues((current) => ({ ...current, openingAuto: event.target.checked }))} /> Cut a matching opening automatically</label>
              {values.openingAuto !== false && <>
                {(values.stairShape === "spiral" || values.stairShape === "helical") && <div className="space-y-1"><Label htmlFor="stair-opening-shape">Spiral opening shape</Label><select id="stair-opening-shape" value={values.stairOpeningShape ?? "circle"} onChange={(event) => setValues((current) => ({ ...current, stairOpeningShape: event.target.value as NonNullable<StairDesignValues["stairOpeningShape"]> }))} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs"><option value="circle">Circle</option><option value="square">Square</option></select><p className="text-2xs text-slate-500">A top exit landing reaches the edge of this opening, so the stair meets the upper floor.</p></div>}
                <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label htmlFor="stair-opening-clearance">Plan clearance (mm)</Label><Input id="stair-opening-clearance" type="number" min={0} max={500} step={10} value={values.openingClearanceMm ?? 100} onChange={(event) => setNumber("openingClearanceMm", Math.max(0, Math.min(500, Number(event.target.value) || 0)))} /></div><div className="space-y-1"><Label htmlFor="stair-headroom">Headroom (mm)</Label><Input id="stair-headroom" type="number" min={0} max={5000} step={50} value={values.headroomClearanceMm ?? 2100} onChange={(event) => setNumber("headroomClearanceMm", Math.max(0, Number(event.target.value) || 0))} /></div></div>
                <details className="rounded-md bg-slate-50 p-2"><summary className="cursor-pointer text-xs font-medium">Manual opening adjustment</summary><div className="mt-2 grid grid-cols-3 gap-2"><div className="space-y-1"><Label htmlFor="opening-offset-x">Offset X</Label><Input id="opening-offset-x" type="number" step={10} value={values.openingOffsetXmm ?? 0} onChange={(event) => setNumber("openingOffsetXmm", Number(event.target.value) || 0)} /></div><div className="space-y-1"><Label htmlFor="opening-offset-y">Offset Y</Label><Input id="opening-offset-y" type="number" step={10} value={values.openingOffsetYmm ?? 0} onChange={(event) => setNumber("openingOffsetYmm", Number(event.target.value) || 0)} /></div><div className="space-y-1"><Label htmlFor="opening-rotation">Rotation</Label><Input id="opening-rotation" type="number" step={5} value={values.openingRotationDeg ?? 0} onChange={(event) => setNumber("openingRotationDeg", Number(event.target.value) || 0)} /></div></div></details>
                <p className="text-2xs text-slate-500">The polygon follows the flights and landings. Its boundary updates with the stair.</p>
              </>}
            </section>
          </div>

          <div className="space-y-4">
            <section className="rounded-lg border border-slate-200 bg-slate-50 p-3 md:sticky md:top-0 md:z-10 md:self-start md:shadow-sm">
              <div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">3D preview</h3><span className="rounded-full bg-white px-2 py-1 text-2xs text-slate-500">{values.stepCount} risers · {Math.round(riserMm)} mm each</span></div>
              <div className="h-[360px] rounded-md bg-white xl:h-[400px]"><StairPreview values={values} riseMm={riseMm} /></div>
            </section>

            <section className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between"><h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Design checks</h3><span className={cn("rounded-full px-2 py-1 text-2xs font-semibold", passing >= 5 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>{passing} of 6 good</span></div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {checks.map((check) => <div key={check.name} className="flex items-start gap-2 rounded-md bg-slate-50 p-2"><Check className={cn("mt-0.5 h-3.5 w-3.5", check.good ? "text-emerald-600" : "text-slate-300")} /><div><p className="text-2xs font-medium text-slate-800">{check.name}</p><p className="text-[9px] text-slate-500">{check.detail}</p></div></div>)}
              </div>
            </section>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" disabled={!floorConnectionValid} onClick={() => onApply(values)}>Apply</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
