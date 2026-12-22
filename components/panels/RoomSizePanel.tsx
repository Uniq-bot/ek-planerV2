"use client";

import { useState } from "react";
import { resizeRoom } from "@/lib/commands/roomResizeCommand";
import { roomSizeGoal, type RoomFrame, type RoomResize, type RoomTarget } from "@/lib/geometry/roomResize";
import { polylineLengthMm } from "@/lib/geometry/math";
import { defaultPlotAreaUnit } from "@/lib/measurements/referenceScale";
import { formatWallDimension } from "@/lib/measurements/wallDimensions";
import { mmToUnit, unitToMm } from "@/lib/measurements/units";
import { useRoomSize } from "@/lib/interactions/useRoomSize";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MeasurementUnit } from "@/types/project";

export function RoomSizePanel({ target }: { target: RoomTarget }) {
  const { context, unit } = useRoomSize(target);
  if (!context) return <p className="text-xs text-slate-500">Select an enclosed room to adjust its area.</p>;
  const { frame, loop } = context;
  return <SizeForm key={["roomId" in target ? target.roomId : target.loopId, frame.width, frame.depth, frame.areaMm2, unit].join(":")}
    target={target} frame={frame} unit={unit} enclosed={Boolean(loop)} />;
}

function SizeForm({ frame, unit, target, enclosed }: {
  frame: RoomFrame; unit: MeasurementUnit; target: RoomTarget; enclosed: boolean;
}) {
  const [draft, setDraft] = useState<{ width?: string; depth?: string; area?: string }>({});
  const [adjust, setAdjust] = useState<RoomResize["adjust"]>("both");
  const [anchor, setAnchor] = useState("top-left");
  const [error, setError] = useState<string | null>(null);
  const dirty = Object.keys(draft).length > 0;
  const areaUnit = defaultPlotAreaUnit(unit);
  const areaFactor = unitToMm(1, areaUnit === "ft²" ? "ft" : "m") ** 2;
  const change = draft.area !== undefined ? { areaMm2: Number(draft.area) * areaFactor, adjust } : {
    width: draft.width === undefined ? frame.width : unitToMm(Number(draft.width), unit),
    depth: draft.depth === undefined ? frame.depth : unitToMm(Number(draft.depth), unit),
  };
  const goal = roomSizeGoal(frame, change);
  const area = frame.areaMm2 * goal.width / frame.width * goal.depth / frame.depth;
  const perimeter = polylineLengthMm(frame.points.map(point => ({
    x: (point.x - frame.left) * goal.width / frame.width,
    y: (point.y - frame.top) * goal.depth / frame.depth,
  })), true);
  const reset = () => { setDraft({}); setError(null); };
  const field = (name: "width" | "depth" | "area", label: string, value: number) => (
    <label className="block min-w-0 space-y-1">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <Input type="number" min="0" step="any" inputMode="decimal" aria-label={label}
        value={draft[name] ?? (Number.isFinite(value) ? Number(value.toFixed(name === "area" ? 4 : 5)) : "")}
        className="font-mono tabular-nums"
        onFocus={event => event.target.select()}
        onChange={event => {
          const text = event.target.value;
          setError(null);
          setDraft(name === "area" ? { area: text } : { ...draft, area: undefined, [name]: text });
        }}
        onKeyDown={event => { if (event.key === "Escape") { reset(); event.currentTarget.blur(); } }}
      />
    </label>
  );

  return (
    <form className="space-y-2.5" noValidate onSubmit={event => {
      event.preventDefault();
      if (!dirty) return;
      const message = resizeRoom(target, {
        ...change, fromLeft: anchor.endsWith("right"), fromTop: anchor.startsWith("bottom"),
      });
      if (message) setError(message);
      else reset();
    }}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-900">Room size</h4>
        <span className="text-2xs text-slate-500">{enclosed ? "Inside walls" : "Draft outline"}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {field("width", `Width (${unit})`, mmToUnit(goal.width, unit))}
        {field("depth", `Depth (${unit})`, mmToUnit(goal.depth, unit))}
      </div>
      {field("area", `Area (${areaUnit})`, area / areaFactor)}
      <div className="flex justify-between text-xs text-slate-600">
        <span>{dirty ? "Preview perimeter" : "Perimeter"}</span>
        <output className="font-mono">{Number.isFinite(perimeter) ? formatWallDimension(perimeter, unit) : "—"}</output>
      </div>
      <div className="space-y-1">
        <p className="text-2xs text-slate-500">When changing area, adjust</p>
        <div role="group" aria-label="Dimensions to adjust" className="flex rounded-md bg-slate-100 p-0.5">
          {(["both", "width", "depth"] as const).map(mode => (
            <button key={mode} type="button" aria-pressed={adjust === mode}
              className="flex-1 rounded py-1.5 text-xs capitalize text-slate-600 aria-pressed:bg-white aria-pressed:font-medium aria-pressed:text-blue-700 aria-pressed:shadow-xs"
              onClick={() => { setAdjust(mode); setError(null); }}>{mode}</button>
          ))}
        </div>
      </div>
      <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
        Fixed corner
        <select className="rounded-md border border-slate-200 bg-white px-2 py-1.5 font-normal" value={anchor}
          onChange={event => { setAnchor(event.target.value); setError(null); }}>
          <option value="top-left">Top left</option>
          <option value="top-right">Top right</option>
          <option value="bottom-left">Bottom left</option>
          <option value="bottom-right">Bottom right</option>
        </select>
      </label>
      <p className="text-2xs leading-4 text-slate-500">
        Use Select to drag handles on the plan.
        {enclosed && " Moving a shared wall also resizes neighboring rooms."}
      </p>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <div className="flex gap-1.5">
        {dirty && <Button type="button" variant="outline" size="sm" onClick={reset}>Reset</Button>}
        <Button type="submit" size="sm" className="flex-1" disabled={!dirty}>Apply size</Button>
      </div>
    </form>
  );
}
