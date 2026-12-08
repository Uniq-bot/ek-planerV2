"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, PencilRuler } from "lucide-react";
import type { StairDesignValues } from "@/types/objects";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { STAIR_SHAPES, StairDesignerDialog } from "./StairDesignerDialog";

function StairShapePreview({ shape }: { shape: string }) {
  if (shape === "elevator") {
    return <div className="flex h-14 w-14 items-center justify-center rounded-md bg-slate-100"><div className="h-10 w-7 border-2 border-slate-500 bg-slate-300 shadow-[5px_3px_0_#94a3b8]" /></div>;
  }
  if (shape === "spiral" || shape === "helical") {
    return <div className="flex h-14 w-14 items-center justify-center rounded-md bg-slate-100"><div className="relative h-10 w-10 rounded-full border-2 border-slate-500"><span className="absolute left-1/2 top-0 h-1/2 w-px origin-bottom bg-slate-500" /><span className="absolute left-0 top-1/2 h-px w-full bg-slate-500" /><span className="absolute bottom-0 left-1/2 h-1/2 w-px origin-top bg-slate-500" /></div></div>;
  }
  return (
    <div className="flex h-14 w-14 items-center justify-center rounded-md bg-slate-100">
      <svg viewBox="0 0 60 48" className="h-12 w-12" aria-hidden="true">
        {shape === "l-shaped" ? <path d="M8 38 H34 V12" fill="none" stroke="#475569" strokeWidth="3" />
          : shape === "u-shaped" ? <path d="M8 12 V36 H50 V12" fill="none" stroke="#475569" strokeWidth="3" />
            : shape === "ladder" ? <><path d="M12 40 L34 8 M22 42 L44 10" stroke="#475569" strokeWidth="3" />{[0, 1, 2, 3, 4].map((item) => <line key={item} x1={15 + item * 4} y1={36 - item * 6} x2={25 + item * 4} y2={39 - item * 6} stroke="#475569" strokeWidth="2" />)}</>
              : <>{Array.from({ length: 6 }, (_, item) => <path key={item} d={`M${7 + item * 7} ${38 - item * 5} h8 v3 h-8 z`} fill="#94A3B8" stroke="#475569" strokeWidth="1" />)}{shape === "straight-landings" && <rect x="26" y="21" width="12" height="3" fill="#CBD5E1" stroke="#475569" />}</>}
        <path d="M7 42 H53" stroke="#CBD5E1" strokeWidth="2" />
      </svg>
    </div>
  );
}

export function StairStyleCatalog({ onPlace }: { onPlace?: () => void } = {}) {
  const [designerOpen, setDesignerOpen] = useState(false);
  const project = useProjectStore((state) => state.project);
  const setActiveFloor = useProjectStore((state) => state.setActiveFloor);
  const activeTool = useEditorStore((state) => state.activeTool);
  const config = useEditorStore((state) => state.stairPlacementConfig);
  const setConfig = useEditorStore((state) => state.setStairPlacementConfig);
  const setActiveTool = useEditorStore((state) => state.setActiveTool);
  const activeFloor = project.floors.find((floor) => floor.id === project.activeFloorId) ?? project.floors[0];
  const nextFloor = useMemo(
    () => project.floors.filter((floor) => floor.elevationMm > (activeFloor?.elevationMm ?? 0)).sort((a, b) => a.elevationMm - b.elevationMm)[0],
    [project.floors, activeFloor?.elevationMm]
  );
  const initialValues = {
    stairShape: config.stairShape,
    stepCount: config.stepCount,
    stepDepthMm: config.stepDepthMm,
    landingCount: config.landingCount,
    widthMm: config.widthMm,
    depthMm: config.depthMm,
    spiralOuterRadiusMm: config.spiralOuterRadiusMm,
    spiralInnerRadiusMm: config.spiralInnerRadiusMm,
    spiralTurns: config.spiralTurns,
    clockwise: config.clockwise,
    treadThicknessMm: config.treadThicknessMm,
    centralPoleEnabled: config.centralPoleEnabled,
    centralPoleRadiusMm: config.centralPoleRadiusMm,
    centralPoleMaterial: config.centralPoleMaterial,
    outerRailingEnabled: config.outerRailingEnabled,
    leftRailingEnabled: config.leftRailingEnabled,
    rightRailingEnabled: config.rightRailingEnabled,
    innerRailingEnabled: config.innerRailingEnabled,
    railingStyle: config.railingStyle,
    railingMaterial: config.railingMaterial,
    railingColor: config.railingColor,
    glassOpacity: config.glassOpacity,
    railingHeightMm: config.railingHeightMm,
    balusterSpacingMm: config.balusterSpacingMm,
    handrailThicknessMm: config.handrailThicknessMm,
    openingAuto: config.openingAuto,
    openingClearanceMm: config.openingClearanceMm,
    stairOpeningShape: config.stairOpeningShape ?? "circle",
    wallAlignmentAuto: config.wallAlignmentAuto,
    manualPositionOverride: config.manualPositionOverride,
    wallAlignmentMode: config.wallAlignmentMode,
    wallSnapDistanceMm: config.wallSnapDistanceMm,
    wallClearanceMm: config.wallClearanceMm,
    headroomClearanceMm: config.headroomClearanceMm,
    openingOffsetXmm: config.openingOffsetXmm,
    openingOffsetYmm: config.openingOffsetYmm,
    openingRotationDeg: config.openingRotationDeg,
    rotationDeg: config.rotationDeg,
    fromFloorId: activeFloor?.id ?? config.fromFloorId,
    toFloorId: config.toFloorId && config.toFloorId !== activeFloor?.id
      ? config.toFloorId
      : nextFloor?.id ?? "",
  };

  const chooseShape = (shape: typeof STAIR_SHAPES[number]["id"]) => {
    const spiralDefaults = shape === "spiral"
      ? { widthMm: 2400, depthMm: 2400, spiralOuterRadiusMm: 1100, centralPoleEnabled: true }
      : shape === "helical"
        ? { widthMm: 2400, depthMm: 2400, spiralOuterRadiusMm: 1100, centralPoleEnabled: false, innerRailingEnabled: true }
        : {};
    setConfig({ ...config, ...spiralDefaults, stairShape: shape, fromFloorId: project.activeFloorId, toFloorId: nextFloor?.id ?? "", configuredPlacement: false });
    setActiveTool("stairs");
    onPlace?.();
  };

  const applyDesign = (values: StairDesignValues) => {
    setConfig({ ...values, configuredPlacement: true });
    if (project.activeFloorId !== values.fromFloorId) setActiveFloor(values.fromFloorId);
    setActiveTool("stairs");
    onPlace?.();
    setDesignerOpen(false);
  };

  return (
    <>
      <section className="border-b border-slate-100 py-2" aria-label="Stair styles">
        <div className="flex items-center justify-between px-3">
          <h3 className="text-xs font-semibold text-slate-800">Stair Styles</h3>
          <span className="text-2xs text-slate-400">{STAIR_SHAPES.length} shapes</span>
        </div>
        <Button type="button" variant="outline" size="sm" className="mx-2 mt-2 w-[calc(100%-1rem)] justify-start" onClick={() => setDesignerOpen(true)}>
          <PencilRuler className="h-4 w-4" /> Design a stair
          <ArrowUpRight className="ml-auto h-3.5 w-3.5" />
        </Button>
        <div className="grid grid-cols-2 gap-1.5 px-2 pt-2">
          {STAIR_SHAPES.map((shape) => (
            <button key={shape.id} type="button" aria-pressed={config.stairShape === shape.id && activeTool === "stairs"} onClick={() => chooseShape(shape.id)} className={cn("flex min-h-[72px] items-center gap-2 rounded-md border p-1.5 text-left cursor-pointer", config.stairShape === shape.id && activeTool === "stairs" ? "border-blue-400 bg-blue-50" : "border-slate-200 hover:bg-slate-50")}>
              <StairShapePreview shape={shape.id} />
              <span className="min-w-0"><span className="block text-2xs font-semibold leading-tight text-slate-800">{shape.name}</span><span className="mt-0.5 block text-[9px] leading-tight text-slate-500">{shape.description}</span></span>
            </button>
          ))}
        </div>
        <p className="px-3 pt-2 text-2xs text-slate-400">Draw a footprint, or design exact sizes and click once to place.</p>
      </section>
      {designerOpen && (
        <StairDesignerDialog
          open={designerOpen}
          onOpenChange={setDesignerOpen}
          floors={project.floors}
          initialValues={initialValues}
          onApply={applyDesign}
        />
      )}
    </>
  );
}
