"use client";

import { useState } from "react";
import { nanoid } from "nanoid";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FurnitureTools } from "@/components/tools/FurnitureTools";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { useHistoryStore } from "@/store/historyStore";
import { isRoomObject } from "@/types/objects";
import type { DesignBrief } from "@/types/project";
import type { ToolId } from "@/types/tools";
import { polygonAreaMm2 } from "@/lib/geometry/math";
import { roomFootprint } from "@/lib/geometry/floorOpening";

const stages = ["Brief", "Rooms", "Layout", "Interiors", "Review"];
const field = "w-full min-w-0 rounded-md border border-slate-200 bg-white p-2 text-sm font-normal focus:border-blue-500";
const empty: DesignBrief = { needs: "", site: "", interiors: "", rooms: [] };
const go = (designStep?: number) => useEditorStore.setState({ designStep });

export default function DesignPlanner({ step }: { step: number }) {
  const project = useProjectStore(s => s.project);
  const update = useProjectStore(s => s.updateSettings);
  const [lighting, setLighting] = useState(false);
  const brief = project.settings.designBrief ?? empty;
  const { rooms } = brief;
  const save = (patch: Partial<DesignBrief>) => update({ designBrief: { ...brief, ...patch } });
  const drawn = project.objects.filter(isRoomObject).filter(room => !room.manualFloor);
  const available = drawn.filter(r => !r.locked && !rooms.some(item => item.id === r.briefRoomId));
  const linkRoom = (objectId: string, briefRoomId?: string) => {
    const room = drawn.find(r => r.id === objectId);
    if (!room || room.locked) return;
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{
      id: room.id,
      before: { briefRoomId: room.briefRoomId },
      after: { briefRoomId },
    }], briefRoomId ? "Link room to brief" : "Unlink room from brief"));
  };
  const total = rooms.reduce((sum, room) => sum + room.area, 0);
  const draw = (tool: ToolId, id?: string) => {
    useEditorStore.getState().setActiveTool(tool);
    if (id) useEditorStore.setState({ pendingRoom: { projectId: project.id, id } });
    go();
  };
  const notes = (key: "needs" | "site" | "interiors", label: string, placeholder: string) => (
    <label className="block space-y-1 font-medium">{label}
      <textarea className={field} rows={3} value={brief[key]} placeholder={placeholder}
        onChange={event => save({ [key]: event.target.value })} />
    </label>
  );
  const tools = (items: [ToolId, string][]) => (
    <div className="flex flex-wrap gap-2">
      {items.map(([id, label]) => <Button key={id} variant="outline" onClick={() => draw(id)}>{label}</Button>)}
    </div>
  );

  return (
    <Dialog open onOpenChange={open => { if (!open) go(); }}>
      <DialogContent className="flex max-h-[90dvh] w-[96vw] max-w-2xl flex-col gap-3 overflow-hidden text-sm text-slate-800">
        <DialogTitle>Design brief</DialogTitle>
        <DialogDescription>Saved with your project. Reopen Design brief from the toolbar after drawing.</DialogDescription>
        <nav className="flex shrink-0 overflow-x-auto border-b border-slate-200">
          {stages.map((name, index) => (
            <button key={name} aria-current={index === step ? "step" : undefined} onClick={() => go(index)}
              className="flex-1 border-b-2 border-transparent px-1 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50 aria-current:border-blue-600 aria-current:text-blue-700">
              {name}
            </button>
          ))}
        </nav>
        <div key={step} className="min-h-0 space-y-4 overflow-y-auto px-1 py-2">
          {step === 0 && <>
            {notes("needs", "Who will use the space?", "Household, daily routines, accessibility, future changes and budget")}
            {notes("site", "What is fixed?", "Measured boundaries, street entrance, north, views, existing walls and plumbing")}
            <p>For a new building, trace the plot first. For an interior renovation, draw the existing walls and openings.</p>
            {tools([["plot", "Draw plot"], ["wall", "Draw existing walls"], ["linear-dimension", "Mark dimensions"]])}
          </>}
          {step === 1 && <>
            <p>List each space separately. Give it an area target and note which spaces should connect or stay apart.</p>
            {rooms.map((room, index) => {
              const patch = (change: Partial<typeof room>) => save({ rooms: rooms.map(r => r.id === room.id ? { ...r, ...change } : r) });
              return <div key={room.id} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2 rounded-lg bg-slate-50 p-3">
                <label className="min-w-0 text-xs">Room {index + 1}
                  <input className={field} value={room.name} onChange={e => patch({ name: e.target.value })} />
                </label>
                <label className="text-xs">Target m²
                  <input className={field} type="number" min="0" step="any" placeholder="—" value={room.area || ""}
                    onChange={e => patch({ area: Math.max(0, Number(e.target.value)) })} />
                </label>
                <Button variant="outline" aria-label={`Remove ${room.name} from brief`} onClick={() => save({ rooms: rooms.filter(r => r.id !== room.id) })}><Trash2 size={15}/></Button>
                <input className={field + " col-span-3"} aria-label={`Connections for room ${index + 1}`} placeholder="Near dining, away from bedrooms…" value={room.near} onChange={e => patch({ near: e.target.value })}/>
              </div>;
            })}
            <Button variant="outline" onClick={() => save({ rooms: [...rooms, { id: nanoid(), name: `Room ${rooms.length + 1}`, area: 0, near: "" }] })}><Plus size={15}/> Add room</Button>
            <p className="font-medium">{total.toFixed(1)} m² in room targets · Allow extra space for walls and circulation.</p>
          </>}
          {(step === 2 || step === 4) && <>
            <p>{step === 2 ? "Place shared spaces near the entrance and protect quiet areas from through traffic. Draw each room using opposite corners." : "Compare room outlines with your targets. Check clear interior areas in the Areas panel, then trace a route from the entry past furniture and door swings."}</p>
            {!rooms.length && <Button variant="outline" onClick={() => go(1)}>List rooms and targets</Button>}
            {rooms.map(room => {
              const match = drawn.find(r => r.briefRoomId === room.id);
              const floor = project.floors.find(f => f.id === match?.floorId);
              return <div key={room.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                <div className="min-w-0 break-words">
                  <strong>{room.name || "Unnamed room"}</strong>
                  <p className="text-xs text-slate-600">{room.area ? `Target ${room.area} m²` : "No target"} · {match ? `Outline ${(polygonAreaMm2(roomFootprint(match)) / 1e6).toFixed(1)} m² · ${floor?.name ?? ""}` : "Unplaced"}</p>
                  {room.near && <p className="mt-1">{room.near}</p>}
                  {match && <p className="text-xs text-slate-600">Linked to {match.name}</p>}
                  {!match && available.length > 0 && (
                    <select className={field + " mt-2"} aria-label={`Link existing room to ${room.name}`}
                      value="" onChange={event => linkRoom(event.target.value, room.id)}>
                      <option value="">Link existing room…</option>
                      {available.map(r => <option key={r.id} value={r.id}>
                        {r.name} · {project.floors.find(f => f.id === r.floorId)?.name}
                      </option>)}
                    </select>
                  )}
                </div>
                {match && !match.locked && <Button variant="outline" onClick={() => linkRoom(match.id)}>Unlink</Button>}
                {!match && <Button onClick={() => draw("room", room.id)}>Draw</Button>}
              </div>;
            })}
            {tools([["wall", "Walls"], ["door", "Doors"], ["window", "Windows"], ["linear-dimension", "Dimensions"]])}
          </>}
          {step === 3 && <>
            {notes("interiors", "How should the rooms feel and function?", "Keep the view open, add a reading light, use oak flooring…")}
            <p>Place the largest pieces first. Leave room to open doors and drawers, then position lights for each activity. Select a room or wall to edit its finish.</p>
            <div className="flex gap-2">
              {[false, true].map(value => <Button key={String(value)} variant={lighting === value ? "default" : "outline"} onClick={() => setLighting(value)}>{value ? "Lighting" : "Furniture"}</Button>)}
            </div>
            <FurnitureTools key={String(lighting)} mode={lighting ? "lighting" : "furnish"} onPlace={() => go()} />
          </>}
        </div>
        <div className="flex justify-between border-t border-slate-100 pt-3">
          <Button variant="outline" onClick={() => go()}>Return to plan</Button>
          {step < stages.length - 1 && <Button onClick={() => go(step + 1)}>{stages[step + 1]} <ArrowRight size={15}/></Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
