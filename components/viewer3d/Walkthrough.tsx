"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Footprints, Layers, Mouse, Trash2 } from "lucide-react";
import { useFrame, useThree } from "@react-three/fiber";
import { Euler, Raycaster, Vector2, Vector3 } from "three";
import { resolveWalkInputFrame, WALK_KEYS, type WalkInput } from "@/lib/3d/walkInput";
import { planYToWorldZ } from "@/lib/3d/planOrientation";
import { walkSelectionId } from "@/lib/3d/walkSelection";
import { WALK_EYE_HEIGHT_MM, moveWalkWorld, type WalkPosition, type WalkWorld } from "@/lib/3d/walkthrough";
import type { ProjectFloor } from "@/types/project";

export function WalkthroughCamera({ world, spawn, spawnKey, input, onFloorReached, onAim, onPick }: {
  world: WalkWorld;
  spawn: WalkPosition;
  spawnKey: object;
  input: WalkInput;
  onFloorReached: (floorId: string) => void;
  onAim: (id: string | null) => void;
  onPick: (id: string | null) => void;
}) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const orientation = useRef(new Euler(0, 0, 0, "YXZ"));
  const position = useRef(spawn);
  const lastSpawnKey = useRef<object | null>(null);
  const look = useRef(new Vector3());
  const ray = useRef(new Raycaster());
  const crosshair = useRef(new Vector2());
  const lastAim = useRef<string | null>(null);

  useLayoutEffect(() => {
    const saved = { position: camera.position.clone(), rotation: camera.quaternion.clone(), up: camera.up.clone() };
    camera.getWorldDirection(look.current);
    orientation.current.set(0, Math.atan2(-look.current.x, -look.current.z), 0, "YXZ");
    input.setWake(invalidate);
    return () => {
      input.setWake();
      lastSpawnKey.current = null;
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.rotation);
      camera.up.copy(saved.up);
      camera.updateMatrixWorld();
      invalidate();
    };
  }, [camera, input, invalidate]);

  useLayoutEffect(() => {
    // Object edits rebuild the walkable scene, not the starting camera pose.
    // Only entering Walkthrough or choosing a floor is a new spawn request.
    if (lastSpawnKey.current === spawnKey) return;
    lastSpawnKey.current = spawnKey;
    position.current = spawn;
    camera.up.set(0, 1, 0);
    camera.position.set(spawn.x / 1000, (spawn.elevationMm + WALK_EYE_HEIGHT_MM) / 1000, planYToWorldZ(spawn.y));
    camera.quaternion.setFromEuler(orientation.current);
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, invalidate, spawn, spawnKey]);

  useFrame(({ scene }, delta) => {
    const frame = input.read();
    const facing = orientation.current;
    const motion = resolveWalkInputFrame(frame, facing.y, facing.x, delta);
    if (frame.dx || frame.dy) {
      facing.set(motion.pitch, motion.yaw, 0);
      camera.quaternion.setFromEuler(facing);
    }
    if (motion.moving) {
      const lastFloor = position.current.floorId;
      position.current = moveWalkWorld(world, position.current, motion.xMm, motion.yMm);
      if (position.current.floorId !== lastFloor) onFloorReached(position.current.floorId);
      invalidate();
    }
    const feet = position.current;
    const eye = (feet.elevationMm + WALK_EYE_HEIGHT_MM) / 1000;
    const difference = eye - camera.position.y;
    const y = Math.abs(difference) < 0.003 ? eye : camera.position.y + difference * (1 - Math.exp(-Math.min(delta, 0.05) * 17));
    camera.position.set(feet.x / 1000, y, planYToWorldZ(feet.y));
    if (y !== eye) invalidate();
    camera.updateMatrixWorld();
    ray.current.setFromCamera(crosshair.current, camera);
    const aimed = walkSelectionId(ray.current.intersectObjects(scene.children));
    if (lastAim.current !== aimed) {
      lastAim.current = aimed;
      onAim(aimed);
    }
    if (frame.pick) onPick(aimed);
  });

  return null;
}

export function WalkthroughHud({ input, floors, floorId, onFloorChange, onExit, aimed, selected, onDelete }: {
  input: WalkInput;
  floors: ProjectFloor[];
  floorId: string;
  onFloorChange: (id: string) => void;
  onExit: () => void;
  aimed: { name: string; locked: boolean; switchOn?: boolean } | null;
  selected: { name: string; locked: boolean } | null;
  onDelete: () => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; distance: number } | null>(null);
  const lastPointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const [mouseLocked, setMouseLocked] = useState(false);
  const [lockUnavailable, setLockUnavailable] = useState(false);

  useEffect(() => {
    const target = surface.current;
    target?.focus({ preventScroll: true });
    const clear = () => { input.clear(); drag.current = null; lastPointer.current = null; };
    const down = (event: KeyboardEvent) => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && (focused.isContentEditable ||
        focused.closest("input, textarea, select, [role='textbox']"))) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const locked = document.pointerLockElement === target;
      if (event.code === "Escape") {
        event.preventDefault();
        if (locked) document.exitPointerLock();
        else onExit();
        return;
      }
      if ((!locked && focused !== target) || !WALK_KEYS.has(event.code)) return;
      event.preventDefault();
      input.press(event.code);
    };
    const up = (event: KeyboardEvent) => { input.release(event.code); };
    const move = (event: MouseEvent) => {
      if (document.pointerLockElement !== target) return;
      const { movementX, movementY } = event;
      if (drag.current) drag.current.distance += Math.abs(movementX) + Math.abs(movementY);
      input.look(movementX, movementY);
    };
    const lockChanged = () => {
      const locked = document.pointerLockElement === target;
      setMouseLocked(locked);
      lastPointer.current = null;
      if (locked) setLockUnavailable(false);
      else clear();
    };
    const lockFailed = () => setLockUnavailable(true);
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("pointerlockchange", lockChanged);
    document.addEventListener("pointerlockerror", lockFailed);
    document.addEventListener("mousemove", move);
    return () => {
      clear();
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("pointerlockchange", lockChanged);
      document.removeEventListener("pointerlockerror", lockFailed);
      document.removeEventListener("mousemove", move);
      if (document.pointerLockElement === target) document.exitPointerLock();
    };
  }, [input, onExit]);

  const lockMouse = async () => {
    const target = surface.current;
    if (!target) return;
    target.focus({ preventScroll: true });
    if (!target.requestPointerLock) return setLockUnavailable(true);
    try { await target.requestPointerLock(); } catch { setLockUnavailable(true); }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-40">
      <div ref={surface} tabIndex={0} role="region" aria-label="First-person walkthrough controls"
        className="pointer-events-auto absolute inset-0 cursor-grab touch-none outline-none active:cursor-grabbing"
        onBlur={() => { input.clear(); lastPointer.current = null; }}
        onPointerLeave={() => { if (!drag.current) lastPointer.current = null; }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.focus({ preventScroll: true });
          drag.current = { id: event.pointerId, distance: 0 };
          lastPointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          if (document.pointerLockElement !== event.currentTarget) {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerMove={(event) => {
          if (document.pointerLockElement === event.currentTarget) return;
          const previous = lastPointer.current;
          lastPointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          const press = drag.current;
          const dragging = press?.id === event.pointerId;
          if (!previous || previous.id !== event.pointerId) return;
          if (!dragging && (event.pointerType !== "mouse" || !input.isMoving())) return;
          const dx = event.clientX - previous.x;
          const dy = event.clientY - previous.y;
          if (dragging) press.distance += Math.abs(dx) + Math.abs(dy);
          input.look(dx, dy);
        }}
        onPointerUp={(event) => {
          const press = drag.current;
          if (press?.id !== event.pointerId || event.button !== 0) return;
          drag.current = null;
          if (press.distance <= 4) input.pick();
        }}
        onLostPointerCapture={() => { drag.current = null; lastPointer.current = null; }}
        onPointerCancel={() => { drag.current = null; lastPointer.current = null; }}
      />
      <span aria-hidden="true" className={`absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-slate-800/60 ${aimed ? "bg-sky-300" : "bg-white"}`} />
      {aimed && (
        <div className="absolute left-1/2 top-1/2 mt-4 max-w-[70%] -translate-x-1/2 truncate rounded-md bg-white/95 px-2 py-1 text-xs text-slate-800 shadow-sm">
          {aimed.name} · {aimed.switchOn !== undefined ? (aimed.switchOn ? "Click to turn off" : "Click to turn on") : aimed.locked ? "Locked" : "Click to select"}
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2 sm:inset-x-4 sm:top-4">
        <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-800 shadow-sm backdrop-blur">
          <Footprints aria-hidden="true" className="size-4 text-sky-700" /> Walkthrough
        </span>
        <button type="button" onClick={onExit} aria-label="Back to orbit"
          className="pointer-events-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 text-xs font-semibold text-slate-900 shadow-md transition-colors hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400">
          <ArrowLeft aria-hidden="true" className="size-3.5" /> Back to orbit
          <kbd className="ml-1 hidden rounded border border-slate-200 bg-slate-100 px-1 py-0.5 text-2xs text-slate-500 sm:inline">Esc</kbd>
        </button>
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-4 sm:left-4">
        <div role="group" aria-label="Walkthrough settings"
          className="pointer-events-auto flex w-fit max-w-full flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white/95 p-2.5 text-xs text-slate-800 shadow-sm backdrop-blur">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="ml-1 text-2xs font-medium text-slate-600">Floor</span>
              <span className="relative flex min-w-32 items-center">
                <Layers aria-hidden="true" className="pointer-events-none absolute left-2 size-3.5 text-slate-600" />
                <select value={floorId} className="min-h-8 w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 py-1 pl-7 pr-7 text-slate-900 focus-visible:outline-2 focus-visible:outline-sky-400"
                  onChange={(event) => {
                    onFloorChange(event.target.value);
                    surface.current?.focus({ preventScroll: true });
                  }}>
                  {floors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 size-3.5 text-slate-600" />
              </span>
            </label>
            {!mouseLocked && !lockUnavailable && (
              <button type="button" onClick={() => void lockMouse()}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400">
                <Mouse aria-hidden="true" className="size-3.5 text-sky-700" /> Lock mouse
              </button>
            )}
          </div>
          {selected && (
            <div className="flex max-w-72 items-center justify-between gap-2 border-t border-slate-200 px-1 pt-2">
              <span role="status" className="truncate font-medium">Selected: {selected.name}</span>
              {selected.locked ? <span className="text-slate-500">Locked</span> : mouseLocked ? (
                <kbd className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-1">Delete</kbd>
              ) : (
                <button type="button" className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-red-700 hover:bg-red-50"
                  onClick={() => { onDelete(); surface.current?.focus({ preventScroll: true }); }}>
                  <Trash2 size={13} aria-hidden="true" /> Delete
                </button>
              )}
            </div>
          )}
          <p className="px-1 text-2xs text-slate-600">
            WASD or arrows to walk · Hold Shift to sprint
            <br />
            {mouseLocked ? "Move mouse to look · Esc to unlock" : "Move mouse while walking, or drag to look"}
          </p>
        </div>
      </div>
    </div>
  );
}
