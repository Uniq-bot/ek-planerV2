"use client";

import { useState } from "react";
import { nanoid } from "nanoid";
import { Copy, Eye, EyeOff, Lock, Scan, Trash2, Unlock } from "lucide-react";
import {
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
  type WallMaterial,
} from "@/types/objects";
import type { MeasurementUnit } from "@/types/project";
import { getUnitStepInput, mmToUnit, unitToMm } from "@/lib/measurements/units";
import { computeOpeningWorldPose } from "@/lib/geometry/wall";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import {
  createAddObjectsCommand,
  createDeleteObjectsCommand,
  createUpdateFloorCommand,
  createUpdateObjectsCommand,
} from "@/lib/commands/historyCommands";
import { Button } from "@/components/ui/button";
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
          <span className="text-[10px] font-mono text-slate-400">{suffix}</span>
        )}
      </div>
      <Input
        type="number"
        step={step}
        min={min}
        max={max}
        value={shownValue}
        onFocus={() => setEditingText(String(displayValue))}
        onChange={(e) => setEditingText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            commit();
            (e.target as HTMLInputElement).blur();
          } else if (e.key === "Escape") {
            setEditingText(null);
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="font-mono tabular-nums"
      />
    </div>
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
  const displayVal = Number(
    mmToUnit(valueMm, unit).toFixed(unit === "m" ? 3 : 1)
  );
  return (
    <CommittedNumberField
      label={label}
      suffix={unit}
      displayValue={displayVal}
      step={stepInput ?? getUnitStepInput(unit)}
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
        const roundedMm = Math.round(rawMm);
        if (rejectInvalid && (roundedMm < minMm || (maxMm !== undefined && roundedMm > maxMm))) {
          return;
        }
        const mm = maxMm === undefined
          ? Math.max(minMm, roundedMm)
          : Math.max(minMm, Math.min(maxMm, roundedMm));
        if (mm !== Math.round(valueMm)) {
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
  );
}

const MAX_OBJECT_HEIGHT_MM = 20_000;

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

  if (isFurnitureObject(obj)) return { minMm: 50, maxMm: 10_000 };
  if (isStructureObject(obj)) {
    return obj.type === "line" ? null : { minMm: 50, maxMm: MAX_OBJECT_HEIGHT_MM };
  }
  if (isLandscapeObject(obj)) {
    return obj.type === "path"
      ? { minMm: 5, maxMm: 1_000 }
      : { minMm: 50, maxMm: MAX_OBJECT_HEIGHT_MM };
  }
  return null;
}

function getHeightStep(unit: MeasurementUnit): number {
  if (unit === "mm") return 1;
  if (unit === "cm") return 0.1;
  return 0.001;
}

function CanvasSettingsPanel() {
  const project = useProjectStore((s) => s.project);
  const updateSettings = useProjectStore((s) => s.updateSettings);
  const { settings } = project;

  return (
    <div className="space-y-4 p-3 text-xs">
      <div>
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Canvas Settings
        </h3>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Select an object on the canvas to edit its properties.
        </p>
      </div>

      <div className="space-y-2.5 border-t border-slate-100 pt-3">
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
            </SelectContent>
          </Select>
        </div>

        <DimensionField
          label="Grid Spacing"
          valueMm={settings.gridSizeMm}
          unit={settings.unit}
          minMm={50}
          onCommitMm={(mm) => updateSettings({ gridSizeMm: mm })}
        />

        <div className="flex items-center justify-between pt-1">
          <Label>Show Grid</Label>
          <Switch
            checked={settings.showGrid}
            onCheckedChange={(v) => updateSettings({ showGrid: v })}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label>Show Rulers</Label>
          <Switch
            checked={settings.showRulers}
            onCheckedChange={(v) => updateSettings({ showRulers: v })}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label>Wall Lengths</Label>
          <Switch
            checked={settings.showWallDimensions}
            onCheckedChange={(v) => updateSettings({ showWallDimensions: v })}
          />
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between">
          <Label className="font-semibold text-slate-700">Snapping</Label>
          <Switch
            checked={settings.snapEnabled}
            onCheckedChange={(v) => updateSettings({ snapEnabled: v })}
          />
        </div>

        <div className="space-y-1.5 pl-1 opacity-90">
          <div className="flex items-center justify-between">
            <Label>Snap to Grid</Label>
            <Switch
              disabled={!settings.snapEnabled}
              checked={settings.snapGrid}
              onCheckedChange={(v) => updateSettings({ snapGrid: v })}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label>Snap to Endpoints</Label>
            <Switch
              disabled={!settings.snapEnabled}
              checked={settings.snapEndpoint}
              onCheckedChange={(v) => updateSettings({ snapEndpoint: v })}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label>Snap to Walls</Label>
            <Switch
              disabled={!settings.snapEnabled}
              checked={settings.snapWall}
              onCheckedChange={(v) => updateSettings({ snapWall: v })}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label>Alignment Guides</Label>
            <Switch
              disabled={!settings.snapEnabled}
              checked={settings.snapAlignment}
              onCheckedChange={(v) => updateSettings({ snapAlignment: v })}
            />
          </div>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-slate-100 pt-3">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Wall Defaults
        </h4>
        <div className="grid grid-cols-1 gap-2">
          <DimensionField
            label="Wall Thick"
            valueMm={settings.defaultWallThicknessMm}
            unit={settings.unit}
            minMm={40}
            onCommitMm={(mm) => updateSettings({ defaultWallThicknessMm: mm })}
          />
        </div>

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
                className={`h-6 flex-1 rounded border text-[10px] cursor-pointer ${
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
  const project = useProjectStore((s) => s.project);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const setSelectedIds = useEditorStore((s) => s.setSelectedIds);
  const zoomToSelected = useEditorStore((s) => s.zoomToSelected);
  const executeCommand = useHistoryStore((s) => s.executeCommand);

  const selectedObjects = project.objects.filter((o) =>
    selectedIds.includes(o.id)
  );

  if (selectedObjects.length === 0) {
    return <CanvasSettingsPanel />;
  }

  const handleDuplicate = () => {
    const clones: PlanObject[] = selectedObjects.map((o) => ({
      ...o,
      id: nanoid(10),
      name: `${o.name} Copy`,
      x: o.x + 250,
      y: o.y + 250,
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
    return (
      <div className="space-y-4 p-3 text-xs">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-slate-900">
              {selectedObjects.length} Objects Selected
            </h3>
            <p className="text-[11px] text-slate-400">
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
  const { unit } = project.settings;
  const heightLimits = getHeightLimits(obj, project.objects);
  const roomFloor = isRoomObject(obj)
    ? project.floors.find((floor) => floor.id === obj.floorId) ??
      project.floors.find((floor) => floor.id === project.activeFloorId) ??
      project.floors[0]
    : undefined;

  const commitPatch = (patch: Partial<PlanObject>, label = `Edit ${obj.name}`) => {
    const before: Partial<PlanObject> = {};
    for (const key of Object.keys(patch) as Array<keyof PlanObject>) {
      (before as Record<string, unknown>)[key] = obj[key];
    }
    executeCommand(
      createUpdateObjectsCommand([{ id: obj.id, before, after: patch }], label)
    );
  };

  return (
    <div className="space-y-4 p-3 text-xs">
      {/* Header & Quick Toggles */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="min-w-0">
          <span className="inline-block rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
            {obj.type}
          </span>
          <h3 className="mt-1 truncate font-semibold text-slate-900">
            {obj.name}
          </h3>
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

      {/* Common Name & Layer */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <Label>Name</Label>
          <Input
            key={obj.id + obj.name}
            defaultValue={obj.name}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v && v !== obj.name) commitPatch({ name: v });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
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
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Length"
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
        </div>
      )}

      {/* Opening Properties (Door, Window, Sliding Door, Opening) */}
      {isOpeningObject(obj) && (
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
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
            <p className="rounded bg-slate-50 px-2 py-1 text-[10px] text-slate-500">
              Hosted on wall · moves automatically with host wall
            </p>
          )}
        </div>
      )}

      {/* Furniture Properties */}
      {isFurnitureObject(obj) && (
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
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
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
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
          {roomFloor && (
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
        </div>
      )}

      {heightLimits && (
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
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
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="space-y-1">
            <Label>Label Text</Label>
            <Input
              key={obj.id + obj.text}
              defaultValue={obj.text}
              onBlur={(e) => {
                const v = e.target.value;
                if (v !== obj.text) commitPatch({ text: v });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
            />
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

      {/* Generic fallback dimensions for Structure, Measurement, Landscape, Electrical, Text */}
      {(isStructureObject(obj) ||
        isMeasurementObject(obj) ||
        isElectricalObject(obj) ||
        isTextObject(obj) ||
        (!isWallObject(obj) &&
          !isOpeningObject(obj) &&
          !isFurnitureObject(obj) &&
          !isRoomObject(obj))) && (
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="grid grid-cols-2 gap-2">
            <DimensionField
              label="Width"
              valueMm={obj.width}
              unit={unit}
              minMm={20}
              onCommitMm={(width) => commitPatch({ width })}
            />
            <DimensionField
              label="Depth"
              valueMm={obj.depth}
              unit={unit}
              minMm={10}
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
          {isStructureObject(obj) && obj.type === "stairs" && (
            <RawNumberField
              label="Step Count"
              value={obj.stepCount ?? 12}
              step={1}
              allowNegative={false}
              onCommit={(stepCount) => commitPatch({ stepCount })}
            />
          )}
        </div>
      )}
    </div>
  );
}
