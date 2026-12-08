"use client";

import { useState } from "react";
import type { WallObject } from "@/types/objects";
import type { MeasurementUnit } from "@/types/project";
import { mmToUnit, unitToMm } from "@/lib/measurements/units";
import { createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { useHistoryStore } from "@/store/historyStore";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type WallDimension = "width" | "depth" | "height" | "elevationMm";

function SharedDimensionField({ walls, field, label, min, unit }: {
  walls: WallObject[];
  field: WallDimension;
  label: string;
  min: number;
  unit: MeasurementUnit;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commonValue = walls.every((wall) => wall[field] === walls[0][field])
    ? walls[0][field] : undefined;
  const displayValue = commonValue === undefined ? "" : String(Number(mmToUnit(commonValue, unit).toFixed(7)));
  const commit = () => {
    setDraft(null);
    if (draft === null || draft.trim() === "") return;
    const value = Math.round(unitToMm(Number(draft), unit) * 10000) / 10000;
    if (!Number.isFinite(value) || value < min || (field === "height" && value > 20_000)) return;
    const updates = walls.filter((wall) => wall[field] !== value).map((wall) => ({
      id: wall.id,
      before: { [field]: wall[field] },
      after: { [field]: value },
    }));
    if (updates.length) {
      useHistoryStore.getState().executeCommand(createUpdateObjectsCommand(updates, `Edit ${label.toLowerCase()} of ${walls.length} walls`));
    }
  };
  return <div className="space-y-1">
    <Label htmlFor={`bulk-wall-${field}`}>{label} ({unit})</Label>
    <Input id={`bulk-wall-${field}`} type="number" step="any"
      min={mmToUnit(min, unit)}
      max={field === "height" ? mmToUnit(20_000, unit) : undefined}
      value={draft ?? displayValue} placeholder="Mixed"
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          event.preventDefault();
          setDraft(null);
        }
      }}
      className="font-mono tabular-nums" />
  </div>;
}

export function BulkWallProperties({ walls, unit, lockedCount }: {
  walls: WallObject[];
  unit: MeasurementUnit;
  lockedCount: number;
}) {
  return <div className="space-y-3 border-t border-slate-100 pt-4">
    <h4 className="font-semibold text-slate-900">Wall dimensions</h4>
    <p className="text-2xs text-slate-500">
      Enter a value to apply it to all {walls.length} editable selected walls.
      {lockedCount > 0 && ` ${lockedCount} locked walls are excluded.`}
    </p>
    {walls.length > 0 && <div className="grid grid-cols-2 gap-2">
      <SharedDimensionField walls={walls} field="width" label="Length" min={50} unit={unit} />
      <SharedDimensionField walls={walls} field="depth" label="Thickness" min={30} unit={unit} />
      <SharedDimensionField walls={walls} field="height" label="Height" min={100} unit={unit} />
      <SharedDimensionField walls={walls} field="elevationMm" label="Base elevation" min={-1_000_000} unit={unit} />
    </div>}
    <p className="text-2xs text-slate-500">Floors above follow the tallest wall top on each level.</p>
  </div>;
}
