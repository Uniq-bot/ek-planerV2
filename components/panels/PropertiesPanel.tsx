"use client";

import { WindowFrameColor } from "@/components/panels/WindowFrameColor";

import { useRef, useState } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { Copy, Eye, EyeOff, Lock, PencilRuler, Scan, Trash2, Unlock } from "lucide-react";
import {
  isExteriorObject,
  isElectricalObject,
  isFurnitureObject,
  isLandscapeObject,
  isMeasurementObject,
  isOpeningObject,
  isRoomObject,
  isStructureObject,
  isTextObject,
  isWallObject,
  type DoorSwingDirection,
  type FurnitureShape,
  type PlanObject,
  type StairDesignValues,
  type WallMaterial,
  type WallMaterialAssignment,
  type WallMaterialType,
} from "@/types/objects";
import { usesAutomaticFloors, type MeasurementUnit } from "@/types/project";
import { getElectricalCatalogItem } from "@/lib/electrical/catalog";
import { resolveCeilingMountHeight } from "@/lib/electrical/mountHeight";
import { formatLength, mmToUnit, unitToMm } from "@/lib/measurements/units";
import { formatLandArea, landAreaMm2 } from "@/lib/measurements/referenceScale";
import { formatPrecisionInput } from "@/lib/geometry/precision";
import { getWallArcLength } from "@/lib/geometry/wallArc";
import { computeOpeningWorldPose } from "@/lib/geometry/wall";
import { getFloorSlabFootprints, resolveExistingStairPlacement, resolveStairPlacement } from "@/lib/floors/stairPlacement";
import { doorStyles, getOpeningStyleById, windowStyles } from "@/lib/openings/styles";
import { getLegacyWallMaterial, makeWallMaterialAssignment } from "@/lib/wallTextures/assignment";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import {
  createAddObjectsCommand,
  createDeleteObjectsCommand,
  createUpdateFloorCommand,
  createUpdateObjectsCommand,
} from "@/lib/commands/historyCommands";
import { splitExistingWallAtJunctions } from "@/lib/commands/wallJunctionCommand";
import { Button } from "@/components/ui/button";
import { BulkWallProperties } from "@/components/panels/BulkWallProperties";
import { RoomSizePanel } from "./RoomSizePanel";
import { PlotSizePanel } from "./PlotSizePanel";
import { WallMaterialPicker } from "@/components/panels/WallMaterialPicker";
import { ExteriorProperties } from "./ExteriorProperties";
import { SwitchLinks } from "./SwitchLinks";
import { BoardCircuits } from "./BoardCircuits";
import { isDistributionBoard } from "@/lib/electrical/boardCircuits";
import { FenceProperties } from "./FenceProperties";
import { FloorTexturePicker } from "@/components/panels/FloorTexturePicker";
import { StairDesignerDialog } from "@/components/tools/StairDesignerDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STAIR_OPENING_GEOMETRY_KEYS = new Set([
  "x", "y", "width", "depth", "height", "elevationMm", "rotation", "floorId",
  "stairShape", "stepCount", "stepDepthMm", "landingCount", "spiralOuterRadiusMm",
  "centralPoleEnabled", "centralPoleRadiusMm", "fromFloorId", "toFloorId",
  "openingAuto", "openingClearanceMm", "stairOpeningShape", "openingOffsetXmm", "openingOffsetYmm",
  "openingRotationDeg",
]);

function CommittedNumberField({
  label,
  suffix,
  displayValue,
  step,
  min,
  max,
  onCommitValue,
}: {
  label: string;
  suffix?: string;
  displayValue: number;
  step: number;
  min?: number;
  max?: number;
  onCommitValue: (parsed: number) => void;
}) {
  const [editingText, setEditingText] = useState<string | null>(null);
  const initialValueRef = useRef(displayValue);
  const shownValue = editingText !== null ? editingText : String(displayValue);

  const commit = () => {
    if (editingText === null) return;
    const num = Number(editingText);
    setEditingText(null);
    if (!Number.isNaN(num)) {
      onCommitValue(num);
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        {suffix && (
          <span className="text-2xs font-mono text-slate-400">{suffix}</span>
        )}
      </div>
      <Input
        type="number"
        step={step}
        min={min}
        max={max}
        value={shownValue}
        onFocus={() => {
          initialValueRef.current = displayValue;
          setEditingText(String(displayValue));
        }}
        onChange={(e) => {
          const next = e.target.value;
          setEditingText(next);
          if (next.trim() !== "" && Number.isFinite(Number(next))) {
            onCommitValue(Number(next));
          }
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            commit();
            (e.target as HTMLInputElement).blur();
          } else if (e.key === "Escape") {
            if (editingText !== null && Number.isFinite(Number(editingText))) {
              onCommitValue(initialValueRef.current);
            }
            setEditingText(null);
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="font-mono tabular-nums"
      />
    </div>
  );
}

function LiveTextField({
  value,
  onChangeValue,
}: {
  value: string;
  onChangeValue: (value: string) => void;
}) {
  const [draft, setDraft] = useState<{ baseValue: string; text: string } | null>(null);
  const text = draft?.baseValue === value ? draft.text : value;
  return (
    <Input
      value={text}
      onChange={(event) => {
        const next = event.target.value;
        setDraft({ baseValue: value, text: next });
        if (next.trim() !== "" && next !== value) onChangeValue(next);
      }}
      onBlur={() => {
        const trimmed = text.trim();
        if (trimmed && trimmed !== value) onChangeValue(trimmed);
        else if (!trimmed) setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") (event.target as HTMLInputElement).blur();
      }}
    />
  );
}

function DimensionField({
  label,
  valueMm,
  unit,
  minMm = 1,
  maxMm,
  rejectInvalid = false,
  stepInput,
  onCommitMm,
}: {
  label: string;
  valueMm: number;
  unit: MeasurementUnit;
  minMm?: number;
  maxMm?: number;
  rejectInvalid?: boolean;
  stepInput?: number;
  onCommitMm: (mm: number) => void;
}) {
  const displayVal = Number(formatPrecisionInput(valueMm, unit));
  return (
    <CommittedNumberField
      label={label}
      suffix={unit}
      displayValue={displayVal}
      step={stepInput ?? (unit === "mm" ? 0.0001 : unit === "cm" ? 0.00001 : 0.0000001)}
      min={mmToUnit(minMm, unit)}
      max={maxMm === undefined ? undefined : mmToUnit(maxMm, unit)}
      onCommitValue={(num) => {
        const rawMm = unitToMm(num, unit);
        if (
          rejectInvalid &&
          (!Number.isFinite(rawMm) || rawMm < minMm || (maxMm !== undefined && rawMm > maxMm))
        ) {
          return;
        }
        const roundedMm = Math.round(rawMm * 10000) / 10000;
        if (rejectInvalid && (roundedMm < minMm || (maxMm !== undefined && roundedMm > maxMm))) {
          return;
        }
        const mm = maxMm === undefined
          ? Math.max(minMm, roundedMm)
          : Math.max(minMm, Math.min(maxMm, roundedMm));
        if (mm !== valueMm) {
          onCommitMm(mm);
        }
      }}
    />
  );
}

function RawNumberField({
  label,
  suffix,
  value,
  step = 1,
  allowNegative = true,
  onCommit,
}: {
  label: string;
  suffix?: string;
  value: number;
  step?: number;
  allowNegative?: boolean;
  onCommit: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
    <CommittedNumberField
      label={label}
      suffix={suffix}
      displayValue={value}
      step={step}
      onCommitValue={(num) => {
        const clean = allowNegative ? num : Math.max(1, num);
        if (clean !== value) {
          onCommit(clean);
        }
      }}
    />
    {label === "Rotation" && (
      <input
        aria-label="Rotation slider"
        type="range"
        min={0}
        max={360}
        step={0.01}
        value={((value % 360) + 360) % 360}
        onChange={(event) => onCommit(Number(event.target.value))}
        className="h-4 w-full accent-blue-600"
      />
    )}
    </div>
  );
}

const MAX_OBJECT_HEIGHT_MM = 20_000;

function wallMaterialTypeForLegacyMaterial(material: WallMaterial): WallMaterialType {
  if (material === "drywall") return "paint";
  if (material === "glass") return "other";
  return material;
}

function wallMaterialForEditor(wall: Extract<PlanObject, { type: "wall" }>): WallMaterialAssignment {
  if (wall.wallMaterial) return wall.wallMaterial;
  return makeWallMaterialAssignment(
    `legacy-${wall.id}`,
    null,
    wallMaterialTypeForLegacyMaterial(wall.material),
    { scaleX: 2, scaleY: 2, roughness: wall.material === "glass" ? 0.18 : 0.9 }
  );
}

function stairFinishForEditor(stair: { id: string; stairFinish?: WallMaterialAssignment }): WallMaterialAssignment {
  return stair.stairFinish ?? makeWallMaterialAssignment(
    `stair-${stair.id}`,
    null,
    "wood",
    { scaleX: 0.5, scaleY: 0.5, roughness: 0.74 }
  );
}

function getHeightLimits(
  obj: PlanObject,
  objects: PlanObject[]
): { minMm: number; maxMm: number } | null {
  if (isWallObject(obj)) return { minMm: 100, maxMm: MAX_OBJECT_HEIGHT_MM };

  if (isOpeningObject(obj)) {
    const host = obj.hostWallId
      ? objects.find((candidate) => candidate.id === obj.hostWallId)
      : undefined;
    const maxMm = host && isWallObject(host)
      ? Math.max(1, Math.min(MAX_OBJECT_HEIGHT_MM, host.height - Math.max(0, obj.sillHeight - host.elevationMm)))
      : 10_000;
    return { minMm: Math.min(100, maxMm), maxMm };
  }

  if (isFurnitureObject(obj)) return { minMm: 60, maxMm: 10_000 };
  if (isStructureObject(obj)) {
    return obj.type === "line" ? null : { minMm: 50, maxMm: obj.siteContext ? 100_000 : MAX_OBJECT_HEIGHT_MM };
  }
  if (isLandscapeObject(obj)) {
    return obj.type === "path"
      ? { minMm: 25, maxMm: 1_000 }
      : { minMm: 120, maxMm: MAX_OBJECT_HEIGHT_MM };
  }
  return null;
}

function getHeightStep(unit: MeasurementUnit): number {
  if (unit === "mm") return 0.0001;
  if (unit === "cm") return 0.00001;
  return 0.0000001;
}

function AutoWallLoopFloors({ floorId }: { floorId: string }) {
  const floor = useProjectStore((s) => s.project.floors.find((item) => item.id === floorId));
  if (!floor) return null;
  return (
    <div className="space-y-1">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <Label htmlFor="auto-wall-loop-floors">Auto floor from walls</Label>
        <Switch
          id="auto-wall-loop-floors"
          checked={usesAutomaticFloors(floor)}
          onCheckedChange={(autoWallLoopFloors) => useHistoryStore.getState().executeCommand(
            createUpdateFloorCommand(floor.id, { autoWallLoopFloors: floor.autoWallLoopFloors },
              { autoWallLoopFloors }, "Change automatic wall floors")
          )}
        />
      </div>
      <p className="text-2xs text-slate-500">
        {usesAutomaticFloors(floor)
          ? `Enclosed walls on ${floor.name} generate floors in 2D and 3D. Turn off to draw only manual floors.`
          : `Walls on ${floor.name} guide Floor Box and Floor Pen without adding a floor.`}
      </p>
    </div>
  );
}

function CanvasSettingsPanel() {
  const project = useProjectStore((s) => s.project);
  const updateSettings = useProjectStore((s) => s.updateSettings);
  const { settings } = project;

  return (
    <div className="space-y-5 p-4 text-xs">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">
          Canvas settings
        </h3>
        <p className="mt-1 text-2xs leading-relaxed text-slate-500">
          Select an object on the canvas to edit its properties.
        </p>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-4">
        <div className="space-y-1">
          <Label>Measurement Units</Label>
          <Select
            value={settings.unit}
            onValueChange={(val) =>
              updateSettings({ unit: val as MeasurementUnit })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="m">Meters (m)</SelectItem>
              <SelectItem value="cm">Centimeters (cm)</SelectItem>
              <SelectItem value="mm">Millimeters (mm)</SelectItem>
              <SelectItem value="ft">Feet (ft)</SelectItem>
              <SelectItem value="in">Inches (in)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <DimensionField
          label="Grid Spacing"
          valueMm={settings.gridSizeMm}
          unit={settings.unit}
          minMm={1}
          stepInput={mmToUnit(1, settings.unit)}
          onCommitMm={(mm) => updateSettings({ gridSizeMm: mm })}
        />

        <div className="flex min-h-7 items-center justify-between gap-2 pt-1">
          <Label htmlFor="show-grid">Show Grid</Label>
          <Switch id="show-grid"
            checked={settings.showGrid}
            onCheckedChange={(v) => updateSettings({ showGrid: v })}
          />
        </div>

        <div className="flex min-h-7 items-center justify-between gap-2">
          <Label htmlFor="show-rulers">Show Rulers</Label>
          <Switch id="show-rulers"
            checked={settings.showRulers}
            onCheckedChange={(v) => updateSettings({ showRulers: v })}
          />
        </div>

        <div className="flex min-h-7 items-center justify-between gap-2">
          <Label htmlFor="show-room-names">Room Names</Label>
          <Switch id="show-room-names"
            checked={settings.showRoomNames === true}
            onCheckedChange={(showRoomNames) => updateSettings({ showRoomNames })}
          />
        </div>

        <div className="flex min-h-7 items-center justify-between gap-2">
          <Label htmlFor="show-room-areas">Room Areas</Label>
          <Switch id="show-room-areas"
            checked={settings.showRoomAreas === true}
            onCheckedChange={(showRoomAreas) => updateSettings({ showRoomAreas })}
          />
        </div>

        <div className="flex min-h-7 items-center justify-between gap-2">
          <Label htmlFor="show-floor-textures">2D floor textures</Label>
          <Switch id="show-floor-textures"
            checked={settings.showFloorTextures === true}
            onCheckedChange={(showFloorTextures) => updateSettings({ showFloorTextures })}
          />
        </div>

        <div className="flex min-h-7 items-center justify-between gap-2">
          <Label htmlFor="show-wall-lengths">Wall Lengths</Label>
          <Switch id="show-wall-lengths"
            checked={settings.showWallDimensions}
            onCheckedChange={(v) => updateSettings({ showWallDimensions: v })}
          />
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-4">
        <div className="flex min-h-7 items-center justify-between gap-2">
          <Label className="font-semibold text-slate-700">Snapping</Label>
          <Switch
            checked={settings.snapEnabled}
            onCheckedChange={(v) => updateSettings({ snapEnabled: v })}
          />
        </div>

        <div className="space-y-1">
          <div className="flex min-h-7 items-center justify-between gap-2">
            <Label>Snap to Grid</Label>
            <Switch
              disabled={!settings.snapEnabled}
              checked={settings.snapGrid}
              onCheckedChange={(v) => updateSettings({ snapGrid: v })}
            />
          </div>
          <div className="flex min-h-7 items-center justify-between gap-2">
            <Label htmlFor="snap-to-endpoints">Snap to Endpoints</Label>
            <Switch
              id="snap-to-endpoints"
              disabled={!settings.snapEnabled}
              checked={settings.snapEndpoint}
              onCheckedChange={(v) => updateSettings({ snapEndpoint: v })}
            />
          </div>
          <div className="flex min-h-7 items-center justify-between gap-2">
            <Label>Snap to Walls</Label>
            <Switch
              disabled={!settings.snapEnabled}
              checked={settings.snapWall}
              onCheckedChange={(v) => updateSettings({ snapWall: v })}
            />
          </div>
          <div className="flex min-h-7 items-center justify-between gap-2">
            <Label>Alignment Guides</Label>
            <Switch
              disabled={!settings.snapEnabled}
              checked={settings.snapAlignment}
              onCheckedChange={(v) => updateSettings({ snapAlignment: v })}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-4">
        <h4 className="text-sm font-semibold text-slate-800">
          Wall defaults
        </h4>
        <AutoWallLoopFloors floorId={project.activeFloorId} />
        <div className="grid grid-cols-1 gap-2">
          <DimensionField
            label="Wall thickness"
            valueMm={settings.defaultWallThicknessMm}
            unit={settings.unit}
            minMm={40}
            onCommitMm={(mm) => updateSettings({ defaultWallThicknessMm: mm })}
          />
        </div>
        <WallMaterialPicker
          heading="Default wall finish"
          assignment={settings.defaultWallMaterial}
          onChange={(defaultWallMaterial) => updateSettings({ defaultWallMaterial })}
        />
        <p className="-mt-1 text-2xs text-slate-400">
          Used for walls created from now on.
        </p>

        <div className="space-y-1">
          <Label>Canvas Tone</Label>
          <div className="flex items-center gap-2 pt-0.5">
            {[
              { color: "#F7F7F5", label: "Warm Paper" },
              { color: "#F4F6F9", label: "Cool Slate" },
              { color: "#FFFFFF", label: "Pure White" },
            ].map((preset) => (
              <button
                key={preset.color}
                type="button"
                title={preset.label}
                onClick={() => updateSettings({ canvasBackground: preset.color })}
                className={`h-6 flex-1 rounded border text-2xs cursor-pointer ${
                  settings.canvasBackground === preset.color
                    ? "border-blue-600 ring-1 ring-blue-500"
                    : "border-slate-200"
                }`}
                style={{ backgroundColor: preset.color }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PropertiesPanel() {
  const [stairDesignerOpen, setStairDesignerOpen] = useState(false);
  const project = useProjectStore((s) => s.project);
  const setActiveFloor = useProjectStore((s) => s.setActiveFloor);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const region = useEditorStore((s) => s.selectedRegion);
  const setSelectedIds = useEditorStore((s) => s.setSelectedIds);
  const zoomToSelected = useEditorStore((s) => s.zoomToSelected);
  const executeCommand = useHistoryStore((s) => s.executeCommand);

  const selectedObjects = project.objects.filter((o) =>
    selectedIds.includes(o.id)
  );

  if (selectedObjects.length === 0) {
    if (region?.kind === "reference" && project.referenceImage?.visible) {
      const { widthMm, aspectRatio, plot } = project.referenceImage;
      const areaMm2 = plot && landAreaMm2(plot.area);
      const { unit } = project.settings;
      return <div className="space-y-2 p-4">
        <h3 className="text-sm font-semibold text-slate-900">Plan reference image</h3>
        {project.referenceImage.estimated && <p className="text-xs text-amber-800">
          Estimated size. Set a known distance or land area in File → Scale and Adjust Reference Image.
        </p>}
        <p className="text-xs tabular-nums text-slate-700">{formatLength(widthMm, unit)} × {formatLength(widthMm / aspectRatio, unit)}</p>
        {plot && areaMm2 && <div className="space-y-1 rounded-md bg-blue-50 p-2 text-xs tabular-nums text-blue-900">
          <h4 className="font-semibold">Total plot area</h4>
          {(!plot.areaUnit || plot.areaUnit === "aana") && <p>{Object.entries(plot.area).filter(([, value]) => value > 0)
            .map(([name, value]) => `${value} ${name}`).join(" · ")}</p>}
          <p>{formatLandArea(areaMm2, unit, plot.areaUnit)}</p>
        </div>}
        <p className="text-xs leading-5 text-slate-500">Drag the image to move it. Press Delete or Backspace to remove it. Hold Shift and drag to select objects over the image.</p>
      </div>;
    }
    if (region?.kind === "enclosure") {
      return <div className="space-y-4 p-4">
        <h3 className="text-sm font-semibold text-slate-900">Enclosed room</h3>
        <RoomSizePanel target={{ loopId: region.loopId }} />
      </div>;
    }
    return <CanvasSettingsPanel />;
  }

  const handleDuplicate = () => {
    const clones: PlanObject[] = selectedObjects.map((o) => ({
      ...o,
      id: nanoid(10),
      name: `${o.name} Copy`,
      x: o.x + 250,
      y: o.y + 250,
      ...(isWallObject(o) && o.wallMaterial
        ? { wallMaterial: { ...o.wallMaterial, materialId: nanoid(10) } }
        : {}),
      ...(isOpeningObject(o) ? { hostWallId: null } : {}),
    })) as PlanObject[];
    executeCommand(createAddObjectsCommand(clones, "Duplicate objects"));
    setSelectedIds(clones.map((c) => c.id));
  };

  const handleDelete = () => {
    executeCommand(createDeleteObjectsCommand(selectedObjects, "Delete objects"));
  };

  // Multi-selection view
  if (selectedObjects.length > 1) {
    const selectedWalls = selectedObjects.filter(isWallObject);
    const editableWalls = selectedWalls.filter((wall) =>
      !wall.locked && !project.layers.find((layer) => layer.id === wall.layerId)?.locked
    );
    return (
      <div className="space-y-5 p-4 text-xs">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-slate-900">
              {selectedObjects.length} Objects Selected
            </h3>
            <p className="text-2xs text-slate-400">
              Bulk actions apply to all selected items
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={handleDuplicate}>
            <Copy className="h-3.5 w-3.5" />
            Duplicate
          </Button>
          <Button variant="outline" size="sm" onClick={zoomToSelected}>
            <Scan className="h-3.5 w-3.5" />
            Focus
          </Button>
        </div>

        {selectedWalls.length > 0 && <BulkWallProperties
          key={editableWalls.map((wall) => wall.id).sort().join(",") + project.settings.unit}
          walls={editableWalls}
          unit={project.settings.unit}
          lockedCount={selectedWalls.length - editableWalls.length}
        />}

        <div className="space-y-1">
          <Label>Move all to Layer</Label>
          <Select
            onValueChange={(layerId) => {
              executeCommand(
                createUpdateObjectsCommand(
                  selectedObjects.map((o) => ({
                    id: o.id,
                    before: { layerId: o.layerId },
                    after: { layerId },
                  })),
                  "Change layer"
                )
              );
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Choose layer..." />
            </SelectTrigger>
            <SelectContent>
              {project.layers.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          variant="destructive"
          size="sm"
          className="w-full"
          onClick={handleDelete}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete {selectedObjects.length} objects
        </Button>
      </div>
    );
  }

  const obj = selectedObjects[0];
  if (obj.type === "fence") return <FenceProperties key={obj.id} object={obj} />;
  if (isExteriorObject(obj)) return <ExteriorProperties key={obj.id} object={obj} />;
  const { unit } = project.settings;
  const openingStyles = isOpeningObject(obj)
    ? obj.type === "window" ? windowStyles : doorStyles
    : [];
  const heightLimits = getHeightLimits(obj, project.objects);
  const roomFloor = isRoomObject(obj)
    ? project.floors.find((floor) => floor.id === obj.floorId) ??
      project.floors.find((floor) => floor.id === project.activeFloorId) ??
      project.floors[0]
    : undefined;

  const commitPatch = (patch: Partial<PlanObject>, label = `Edit ${obj.name}`): boolean => {
    if (
      obj.type === "stairs" &&
      Object.keys(patch).some((key) => STAIR_OPENING_GEOMETRY_KEYS.has(key))
    ) {
      const candidate = { ...obj, ...patch } as typeof obj;
      if (candidate.openingAuto !== false) {
        const placement = resolveExistingStairPlacement(
          candidate,
          project.objects,
          project.floors,
          project.activeFloorId,
          project.layers
        );
        if (!placement.openingWithinSlab) {
          const warning = placement.warnings.find((message) => message.includes("Opening extends beyond")) ??
            "The stair opening does not fit inside the connected floor slab.";
          if (!useEditorStore.getState().freePlacement) {
            toast.error(warning, { description: "Free Placement allows this as a design choice." });
            return false;
          }
          toast.warning(warning);
        }
      }
    }
    const before: Partial<PlanObject> = {};
    for (const key of Object.keys(patch) as Array<keyof PlanObject>) {
      (before as Record<string, unknown>)[key] = obj[key];
    }
    executeCommand(
      createUpdateObjectsCommand([{ id: obj.id, before, after: patch }], label)
    );
    return true;
  };

  return (
    <div className="space-y-5 p-4 text-xs">
      {/* Header & Quick Toggles */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="min-w-0">
          <span className="inline-block rounded bg-blue-50 px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-wide text-blue-700">
            {obj.type}
          </span>
          <h3 className="mt-1 truncate font-semibold text-slate-900">
            {obj.name}
          </h3>
          <div className="mt-0.5 truncate font-mono text-[9px] text-slate-400">ID · {obj.id}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            title={obj.locked ? "Unlock" : "Lock"}
            onClick={() => commitPatch({ locked: !obj.locked })}
          >
            {obj.locked ? (
              <Lock className="h-3.5 w-3.5 text-amber-600" />
            ) : (
              <Unlock className="h-3.5 w-3.5" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title={obj.visible ? "Hide" : "Show"}
            onClick={() => commitPatch({ visible: !obj.visible })}
          >
            {obj.visible ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-slate-400" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Duplicate (Ctrl+D)"
            onClick={handleDuplicate}
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Delete (Del)"
            onClick={handleDelete}
            className="hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {obj.type === "plot" && <PlotSizePanel key={`${obj.id}:${unit}`} plot={obj} unit={unit}
        initialAreaUnit={project.referenceImage?.plot && (project.referenceImage.plot.areaUnit ?? "aana")}
        disabled={obj.locked || project.layers.some(layer => layer.id === obj.layerId && layer.locked)} />}

      {/* Common Name & Layer */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <Label>Name</Label>
          <LiveTextField value={obj.name} onChangeValue={(name) => commitPatch({ name })} />
        </div>

        <div className="space-y-1">
          <Label>Layer</Label>
          <Select
            value={obj.layerId}
            onValueChange={(layerId) => commitPatch({ layerId })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {project.layers.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Wall Properties */}
      {isWallObject(obj) && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <AutoWallLoopFloors floorId={obj.floorId ?? project.activeFloorId} />
          <Button type="button" variant="outline" size="sm" className="w-full"
            disabled={obj.locked || project.layers.some((layer) => layer.id === obj.layerId && layer.locked)}
            onClick={() => {
              const command = splitExistingWallAtJunctions(obj.id);
              if (command) useHistoryStore.getState().executeCommand(command);
              else toast.info("No editable intersections to split here. Locked walls and openings are protected.");
            }}>
            Split at intersections
          </Button>
          <div className="flex min-h-7 items-center justify-between gap-2">
            <Label htmlFor="preserve-wall-ends">Keep exact endpoints</Label>
            <Switch id="preserve-wall-ends" disabled={obj.locked} checked={obj.preciseWallEnds === true}
              onCheckedChange={(preciseWallEnds) => commitPatch({ preciseWallEnds })} />
          </div>
          {obj.arcSagittaMm ? (
            <p className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-xs text-slate-700">
              <span>Length along curve</span>
              <span className="font-mono">{Number(mmToUnit(Math.round(getWallArcLength(obj)), unit).toFixed(3))} {unit}</span>
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label={obj.arcSagittaMm ? "Chord length" : "Length"}
              valueMm={obj.width}
              unit={unit}
              minMm={50}
              onCommitMm={(width) => commitPatch({ width })}
            />
            <DimensionField
              label="Thickness"
              valueMm={obj.depth}
              unit={unit}
              minMm={30}
              onCommitMm={(depth) => commitPatch({ depth })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RawNumberField
              label="Rotation"
              suffix="deg"
              value={obj.rotation}
              step={5}
              onCommit={(rotation) => commitPatch({ rotation })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Position X"
              valueMm={obj.x}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(x) => commitPatch({ x })}
            />
            <DimensionField
              label="Position Y"
              valueMm={obj.y}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(y) => commitPatch({ y })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label>Material</Label>
              <Select
                value={obj.material}
                onValueChange={(material) =>
                  commitPatch({ material: material as WallMaterial })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="concrete">Concrete</SelectItem>
                  <SelectItem value="brick">Brick</SelectItem>
                  <SelectItem value="drywall">Drywall</SelectItem>
                  <SelectItem value="wood">Timber / Wood</SelectItem>
                  <SelectItem value="stone">Stone</SelectItem>
                  <SelectItem value="glass">Glass Partition</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <WallMaterialPicker
            assignment={wallMaterialForEditor(obj)}
            onChange={(wallMaterial) => commitPatch({
              wallMaterial,
              material: wallMaterial.textureAssetId
                ? getLegacyWallMaterial(wallMaterial.materialType)
                : obj.material,
            }, "Change wall finish")}
          />
        </div>
      )}

      {/* Opening Properties (Door, Window, Sliding Door, Opening) */}
      {isOpeningObject(obj) && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="space-y-1">
            <Label>Style</Label>
            <Select
              value={obj.styleId ?? "custom"}
              onValueChange={(styleId) => {
                const style = getOpeningStyleById(styleId);
                if (!style) return;
                const patch: Partial<PlanObject> = {
                  styleId,
                  type: style.objectType,
                  name: style.name,
                  width: style.widthMm,
                  height: style.heightMm,
                  sillHeight: style.sillMm,
                  elevationMm: style.sillMm,
                };
                if (obj.hostWallId) {
                  const host = project.objects.find((candidate) => candidate.id === obj.hostWallId);
                  if (host && isWallObject(host)) {
                    const pose = computeOpeningWorldPose(host, obj.offsetFromWallCenter, style.widthMm);
                    patch.x = pose.x;
                    patch.y = pose.y;
                    patch.rotation = pose.rotation;
                    patch.offsetFromWallCenter = pose.clampedOffset;
                    patch.depth = host.depth;
                  }
                }
                commitPatch(patch, "Change opening style");
              }}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">Custom dimensions</SelectItem>
                {openingStyles.map((style) => <SelectItem key={style.id} value={style.id}>{style.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {obj.type === "window" && <WindowFrameColor opening={obj} />}
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Width"
              valueMm={obj.width}
              unit={unit}
              minMm={200}
              onCommitMm={(width) => {
                if (obj.hostWallId) {
                  const host = project.objects.find((o) => o.id === obj.hostWallId);
                  if (host && isWallObject(host)) {
                    const pose = computeOpeningWorldPose(
                      host,
                      obj.offsetFromWallCenter,
                      width
                    );
                    commitPatch({
                      width,
                      x: pose.x,
                      y: pose.y,
                      rotation: pose.rotation,
                      offsetFromWallCenter: pose.clampedOffset,
                    });
                    return;
                  }
                }
                commitPatch({ width });
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Position X"
              valueMm={obj.x}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(x) => commitPatch({ x, hostWallId: null })}
            />
            <DimensionField
              label="Position Y"
              valueMm={obj.y}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(y) => commitPatch({ y, hostWallId: null })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <RawNumberField
              label="Rotation"
              suffix="deg"
              value={obj.rotation}
              step={15}
              onCommit={(rotation) => commitPatch({ rotation })}
            />
            <DimensionField
              label="Sill Height"
              valueMm={obj.sillHeight}
              unit={unit}
              minMm={0}
              onCommitMm={(sillHeight) =>
                commitPatch({ sillHeight, elevationMm: sillHeight })
              }
            />
          </div>

          {obj.type === "door" && (
            <div className="space-y-1">
              <Label>Door Swing Direction</Label>
              <Select
                value={obj.doorSwing}
                onValueChange={(doorSwing) =>
                  commitPatch({ doorSwing: doorSwing as DoorSwingDirection })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left-in">Left — Inward</SelectItem>
                  <SelectItem value="left-out">Left — Outward</SelectItem>
                  <SelectItem value="right-in">Right — Inward</SelectItem>
                  <SelectItem value="right-out">Right — Outward</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {obj.hostWallId && (
            <p className="rounded bg-slate-50 px-2 py-1 text-2xs text-slate-500">
              Hosted on wall · moves automatically with host wall
            </p>
          )}
        </div>
      )}

      {/* Furniture Properties */}
      {isFurnitureObject(obj) && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Width"
              valueMm={obj.width}
              unit={unit}
              minMm={100}
              onCommitMm={(width) => commitPatch({ width })}
            />
            <DimensionField
              label="Depth"
              valueMm={obj.depth}
              unit={unit}
              minMm={100}
              onCommitMm={(depth) => commitPatch({ depth })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Position X"
              valueMm={obj.x}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(x) => commitPatch({ x })}
            />
            <DimensionField
              label="Position Y"
              valueMm={obj.y}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(y) => commitPatch({ y })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RawNumberField
              label="Rotation"
              suffix="deg"
              value={obj.rotation}
              step={15}
              onCommit={(rotation) => commitPatch({ rotation })}
            />
            <div className="space-y-1">
              <Label>Shape</Label>
              <Select
                value={obj.shape}
                onValueChange={(shape) =>
                  commitPatch({ shape: shape as FurnitureShape })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rectangle">Rectangle</SelectItem>
                  <SelectItem value="rounded">Rounded</SelectItem>
                  <SelectItem value="circle">Circle</SelectItem>
                  <SelectItem value="l-shape">L-Shape</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      )}

      {/* Room Properties */}
      {isRoomObject(obj) && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          {obj.floorRegionParentId && (
            <p className="rounded-md bg-blue-50 px-2 py-1.5 text-2xs leading-4 text-blue-700">
              Finish region cut from its parent floor. Changing this texture affects only this shape; deleting it restores the parent surface.
            </p>
          )}
          {!obj.manualFloor ? (
            <RoomSizePanel target={{ roomId: obj.id }} />
          ) : obj.polygonPoints ? (
            <p className="rounded-md bg-slate-50 px-2 py-1.5 text-2xs leading-4 text-slate-500">Freeform floor outline · {obj.polygonPoints.length} points</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <DimensionField
                label="Width"
                valueMm={obj.width}
                unit={unit}
                minMm={200}
                onCommitMm={(width) => commitPatch({ width })}
              />
              <DimensionField
                label="Depth"
                valueMm={obj.depth}
                unit={unit}
                minMm={200}
                onCommitMm={(depth) => commitPatch({ depth })}
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Position X"
              valueMm={obj.x}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(x) => commitPatch({ x })}
            />
            <DimensionField
              label="Position Y"
              valueMm={obj.y}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(y) => commitPatch({ y })}
            />
          </div>
          {roomFloor && !obj.manualFloor && (
            <DimensionField
              label="Ceiling Height"
              valueMm={roomFloor.defaultCeilingHeightMm}
              unit={unit}
              minMm={1000}
              maxMm={10000}
              rejectInvalid
              stepInput={getHeightStep(unit)}
              onCommitMm={(defaultCeilingHeightMm) =>
                executeCommand(
                  createUpdateFloorCommand(
                    roomFloor.id,
                    { defaultCeilingHeightMm: roomFloor.defaultCeilingHeightMm },
                    { defaultCeilingHeightMm },
                    `Set ${roomFloor.name} ceiling height`
                  )
                )
              }
            />
          )}
          <div className="flex items-center justify-between pt-1">
            <Label>Show Area (m²)</Label>
            <Switch
              checked={obj.showArea}
              onCheckedChange={(showArea) => commitPatch({ showArea })}
            />
          </div>
          {!obj.manualFloor && (
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
              <div>
                <Label>Add 3D floor surface</Label>
                <p className="mt-0.5 text-2xs leading-4 text-slate-400">Room outlines have no slab until enabled.</p>
              </div>
              <Switch
                checked={obj.floorSurfaceEnabled ?? false}
                onCheckedChange={(floorSurfaceEnabled) => commitPatch({ floorSurfaceEnabled })}
              />
            </div>
          )}
          <div className="border-t border-slate-100 pt-2">
            <FloorTexturePicker
              textureId={obj.floorTextureId}
              onChange={(floorTextureId) => commitPatch({ floorTextureId }, "Change floor texture")}
            />
          </div>
        </div>
      )}

      {heightLimits && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Height"
              valueMm={obj.height}
              unit={unit}
              minMm={heightLimits.minMm}
              maxMm={heightLimits.maxMm}
              rejectInvalid
              stepInput={getHeightStep(unit)}
              onCommitMm={(height) => commitPatch({ height }, `Set ${obj.name} height`)}
            />
          </div>
        </div>
      )}

      {/* Text / Label Properties */}
      {isTextObject(obj) && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="space-y-1">
            <Label>Label Text</Label>
            <LiveTextField value={obj.text} onChangeValue={(text) => commitPatch({ text })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Font Size"
              valueMm={obj.fontSizeMm}
              unit={unit}
              minMm={60}
              onCommitMm={(fontSizeMm) => commitPatch({ fontSizeMm })}
            />
            <div className="space-y-1">
              <Label>Text Color</Label>
              <Input
                type="color"
                value={obj.color}
                onChange={(e) => commitPatch({ color: e.target.value })}
                className="h-8 p-1 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {isElectricalObject(obj) && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <DimensionField label="Height above floor" valueMm={obj.elevationMm} unit={unit} minMm={0}
            onCommitMm={(elevationMm) => {
              if (!obj.locked && !project.layers.find((layer) => layer.id === obj.layerId)?.locked) commitPatch({ elevationMm });
            }} />
          {getElectricalCatalogItem(obj.variant)?.mount === "ceiling" && (
            <button type="button" className="w-full rounded border border-slate-200 px-2 py-2 text-xs font-medium hover:bg-slate-50"
              disabled={obj.locked || project.layers.find(layer => layer.id === obj.layerId)?.locked}
              onClick={() => commitPatch({ elevationMm: resolveCeilingMountHeight(project, obj.floorId ?? project.activeFloorId, obj) })}>
              Match overhead surface
            </button>
          )}
          {obj.type === "switch" && <SwitchLinks control={obj} project={project} />}
          {isDistributionBoard(obj) && <BoardCircuits key={obj.id} board={obj} project={project} />}
        </div>
      )}
      {/* Generic fallback dimensions for Structure, Measurement, Landscape, Electrical, Text */}
      {(isStructureObject(obj) ||
        isMeasurementObject(obj) ||
        isElectricalObject(obj) ||
        isTextObject(obj) ||
        (obj.type !== "plot" &&
          !isWallObject(obj) &&
          !isOpeningObject(obj) &&
          !isFurnitureObject(obj) &&
          !isRoomObject(obj))) && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Width"
              valueMm={obj.width}
              unit={unit}
              minMm={20}
              onCommitMm={(width) => commitPatch({
                width,
                ...(obj.type === "stairs" && obj.stairShape === "spiral"
                  ? { spiralOuterRadiusMm: Math.min(width, obj.depth) / 2 }
                  : {}),
              })}
            />
            <DimensionField
              label="Depth"
              valueMm={obj.depth}
              unit={unit}
              minMm={10}
              onCommitMm={(depth) => commitPatch({
                depth,
                ...(obj.type === "stairs" && obj.stairShape === "spiral"
                  ? { spiralOuterRadiusMm: Math.min(obj.width, depth) / 2 }
                  : {}),
              })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Position X"
              valueMm={obj.x}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(x) => commitPatch({ x })}
            />
            <DimensionField
              label="Position Y"
              valueMm={obj.y}
              unit={unit}
              minMm={-1_000_000}
              onCommitMm={(y) => commitPatch({ y })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RawNumberField
              label="Rotation"
              suffix="deg"
              value={obj.rotation}
              step={15}
              onCommit={(rotation) => commitPatch({ rotation })}
            />
            {isMeasurementObject(obj) && (
              <DimensionField
                label="Dim Offset"
                valueMm={obj.offsetMm}
                unit={unit}
                minMm={-10000}
                onCommitMm={(offsetMm) => commitPatch({ offsetMm })}
              />
            )}
          </div>
          {isStructureObject(obj) && obj.type === "column" && (
            <>
              <div className="space-y-1">
                <Label htmlFor="column-shape">Pillar shape</Label>
                <Select value={obj.columnShape ?? "square"}
                  onValueChange={(columnShape: "square" | "round") => commitPatch({ columnShape }, "Change pillar shape")}>
                  <SelectTrigger id="column-shape" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="square">Rectangular</SelectItem>
                    <SelectItem value="round">Round</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <WallMaterialPicker key={obj.id} heading="Column texture" surfaceLabel="Pillar finish"
                assignment={obj.columnFinish ?? makeWallMaterialAssignment(
                  `column-${obj.id}`, null, "concrete", { roughness: 0.82, colorTint: obj.fillColor }
                )}
                onChange={(columnFinish) => commitPatch({ columnFinish }, "Change column texture")}
              />
            </>
          )}
          {isStructureObject(obj) && obj.type === "stairs" && (() => {
            const fromFloorId = obj.fromFloorId ?? obj.floorId ?? project.activeFloorId;
            const fromFloor = project.floors.find((floor) => floor.id === fromFloorId) ?? project.floors[0];
            const nextFloor = project.floors.filter((floor) => floor.id !== fromFloor?.id).sort((a, b) =>
              Math.abs(a.elevationMm - (fromFloor?.elevationMm ?? 0)) - Math.abs(b.elevationMm - (fromFloor?.elevationMm ?? 0))
            )[0];
            const toFloor = project.floors.find((floor) => floor.id === obj.toFloorId) ?? nextFloor;
            const stairRiseMm = fromFloor && toFloor
              ? Math.abs(toFloor.elevationMm - fromFloor.elevationMm)
              : fromFloor?.floorToFloorHeightMm ?? obj.height;
            const values: StairDesignValues = {
              stairShape: obj.stairShape ?? "straight",
              stepCount: obj.stepCount ?? 15,
              stepDepthMm: obj.stepDepthMm ?? 240,
              landingCount: obj.landingCount ?? 1,
              widthMm: obj.width,
              depthMm: obj.depth,
              fromFloorId,
              toFloorId: obj.toFloorId ?? nextFloor?.id ?? "",
              spiralOuterRadiusMm: obj.spiralOuterRadiusMm ?? Math.min(obj.width, obj.depth) / 2 - 100,
              spiralInnerRadiusMm: obj.spiralInnerRadiusMm ?? (obj.centralPoleRadiusMm ?? 80) + 35,
              spiralTurns: obj.spiralTurns ?? 1,
              clockwise: obj.clockwise ?? true,
              treadThicknessMm: obj.treadThicknessMm ?? 50,
              centralPoleEnabled: obj.centralPoleEnabled ?? true,
              centralPoleRadiusMm: obj.centralPoleRadiusMm ?? 80,
              centralPoleMaterial: obj.centralPoleMaterial ?? "steel",
              outerRailingEnabled: obj.outerRailingEnabled ?? true,
              leftRailingEnabled: obj.leftRailingEnabled ?? true,
              rightRailingEnabled: obj.rightRailingEnabled ?? true,
              innerRailingEnabled: obj.innerRailingEnabled ?? false,
              railingStyle: obj.railingStyle ?? "vertical-metal",
              railingMaterial: obj.railingMaterial ?? "stainless",
              railingColor: obj.railingColor ?? "#475569",
              glassOpacity: obj.glassOpacity ?? 0.34,
              railingHeightMm: obj.railingHeightMm ?? 900,
              balusterSpacingMm: obj.balusterSpacingMm ?? 110,
              handrailThicknessMm: obj.handrailThicknessMm ?? 45,
              openingAuto: obj.openingAuto ?? true,
              openingClearanceMm: obj.openingClearanceMm ?? 100,
              stairOpeningShape: obj.stairOpeningShape ?? "circle",
              wallAlignmentAuto: obj.wallAlignmentAuto ?? true,
              manualPositionOverride: obj.manualPositionOverride ?? false,
              wallAlignmentMode: obj.wallAlignmentMode ?? "auto",
              wallSnapDistanceMm: obj.wallSnapDistanceMm ?? 700,
              wallClearanceMm: obj.wallClearanceMm ?? 80,
              headroomClearanceMm: obj.headroomClearanceMm ?? 2100,
              openingOffsetXmm: obj.openingOffsetXmm ?? 0,
              openingOffsetYmm: obj.openingOffsetYmm ?? 0,
              openingRotationDeg: obj.openingRotationDeg ?? 0,
              rotationDeg: obj.rotation,
            };
            const applyStair = (next: StairDesignValues) => {
              const from = project.floors.find((floor) => floor.id === next.fromFloorId);
              const to = project.floors.find((floor) => floor.id === next.toFloorId);
              if (!from) return;
              const baseFloor = to && to.elevationMm < from.elevationMm ? to : from;
              const riseMm = to ? Math.abs(to.elevationMm - from.elevationMm) : from.floorToFloorHeightMm;
              const slabFootprints = getFloorSlabFootprints(project.objects, project.floors, project.activeFloorId);
              const placement = resolveStairPlacement(
                { x: obj.x, y: obj.y },
                { ...next, rotationDeg: next.rotationDeg ?? obj.rotation },
                project.objects.filter(isWallObject),
                project.objects.filter((candidate) => candidate.id !== obj.id),
                project.floors,
                project.activeFloorId,
                slabFootprints
              );
              const useWallSnap = placement.wallSnap && placement.valid && next.wallAlignmentAuto !== false && !next.manualPositionOverride;
              const committed = commitPatch({
                stairShape: next.stairShape,
                stepCount: next.stepCount,
                stepDepthMm: next.stepDepthMm,
                landingCount: next.landingCount,
                width: next.widthMm,
                depth: next.depthMm,
                fromFloorId: next.fromFloorId,
                toFloorId: next.toFloorId,
                spiralOuterRadiusMm: next.spiralOuterRadiusMm,
                spiralInnerRadiusMm: next.spiralInnerRadiusMm,
                spiralTurns: next.spiralTurns,
                clockwise: next.clockwise,
                treadThicknessMm: next.treadThicknessMm,
                centralPoleEnabled: next.centralPoleEnabled,
                centralPoleRadiusMm: next.centralPoleRadiusMm,
                centralPoleMaterial: next.centralPoleMaterial,
                outerRailingEnabled: next.outerRailingEnabled,
                leftRailingEnabled: next.leftRailingEnabled,
                rightRailingEnabled: next.rightRailingEnabled,
                innerRailingEnabled: next.innerRailingEnabled,
                railingStyle: next.railingStyle,
                railingMaterial: next.railingMaterial,
                railingColor: next.railingColor,
                glassOpacity: next.glassOpacity,
                railingHeightMm: next.railingHeightMm,
                balusterSpacingMm: next.balusterSpacingMm,
                handrailThicknessMm: next.handrailThicknessMm,
                openingAuto: next.openingAuto,
                openingClearanceMm: next.openingClearanceMm,
                stairOpeningShape: next.stairOpeningShape,
                wallAlignmentAuto: next.wallAlignmentAuto,
                manualPositionOverride: next.manualPositionOverride,
                wallAlignmentMode: next.wallAlignmentMode,
                wallSnapDistanceMm: next.wallSnapDistanceMm,
                wallClearanceMm: next.wallClearanceMm,
                headroomClearanceMm: next.headroomClearanceMm,
                openingOffsetXmm: next.openingOffsetXmm,
                openingOffsetYmm: next.openingOffsetYmm,
                openingRotationDeg: next.openingRotationDeg,
                x: useWallSnap ? placement.x : obj.x,
                y: useWallSnap ? placement.y : obj.y,
                rotation: useWallSnap ? placement.rotation : next.rotationDeg ?? obj.rotation,
                wallAlignmentWallId: useWallSnap ? placement.wallSnap?.wallId : undefined,
                wallAlignmentWallName: useWallSnap ? placement.wallSnap?.wallName : undefined,
                wallAlignmentSide: useWallSnap ? placement.wallSnap?.side : undefined,
                floorId: baseFloor.id,
                height: Math.max(1, riseMm),
                elevationMm: 0,
                stairDirection: to && to.elevationMm < from.elevationMm ? "down" : "up",
              }, "Design stair");
              if (!committed) return;
              if (project.activeFloorId !== baseFloor.id) setActiveFloor(baseFloor.id);
              setStairDesignerOpen(false);
            };

            return (
              <div className="space-y-2">
                <div className="rounded-md bg-slate-50 px-2 py-1.5 text-2xs text-slate-600">
                  <span className="font-medium">{fromFloor?.name ?? "Start level"}</span>
                  <span className="px-1">→</span>
                  <span className="font-medium">{toFloor?.name ?? "Default story height"}</span>
                  <span className="float-right">{Math.round(stairRiseMm)} mm rise</span>
                </div>
                <div className="rounded-md border border-slate-100 px-2 py-1.5 text-2xs text-slate-600">
                  <span className="font-medium">Detected wall</span>
                  <span className="float-right">{obj.wallAlignmentWallId && project.objects.some((candidate) => candidate.id === obj.wallAlignmentWallId) ? obj.wallAlignmentWallName ?? "Aligned wall" : "No wall snap"}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <RawNumberField label="Risers" value={obj.stepCount ?? 15} step={1} allowNegative={false} onCommit={(stepCount) => commitPatch({ stepCount: Math.max(1, Math.round(stepCount)) })} />
                  <DimensionField label="Going" valueMm={obj.stepDepthMm ?? 240} unit={unit} minMm={50} maxMm={1000} onCommitMm={(stepDepthMm) => commitPatch({ stepDepthMm })} />
                </div>
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setStairDesignerOpen(true)}>
                  <PencilRuler className="h-3.5 w-3.5" /> Edit stair design
                </Button>
                {stairDesignerOpen && <StairDesignerDialog key={obj.id} open={stairDesignerOpen} onOpenChange={setStairDesignerOpen} floors={project.floors} initialValues={values} onApply={applyStair} />}
                <WallMaterialPicker
                  heading="Stair texture"
                  surfaceLabel="Tread finish"
                  assignment={stairFinishForEditor(obj)}
                  onChange={(stairFinish) => commitPatch({
                    stairFinish,
                    material: stairFinish.textureAssetId ? getLegacyWallMaterial(stairFinish.materialType) : obj.material,
                  }, "Change stair texture")}
                />
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
