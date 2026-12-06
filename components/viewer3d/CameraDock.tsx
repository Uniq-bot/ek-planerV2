"use client";

import type { RefObject } from "react";
import { Check, ChevronDown, Compass, Footprints, Layers2, Orbit, RotateCcw, Square, View } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CameraPreset } from "./viewerTypes";

const ANGLES = [
  { id: "perspective", label: "Perspective", icon: View },
  { id: "top", label: "Top", icon: Layers2 },
  { id: "front", label: "Front", icon: Square },
  { id: "north", label: "North", icon: Compass },
] as const;

const toolButton = "inline-flex min-h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-xs sm:gap-1.5 sm:px-2 font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600";

export function CameraDock({ preset, ready, walkButtonRef, onPreset, onWalk }: {
  preset: CameraPreset;
  ready: boolean;
  walkButtonRef: RefObject<HTMLButtonElement | null>;
  onPreset: (preset: CameraPreset) => void;
  onWalk: () => void;
}) {
  const angle = ANGLES.find((item) => item.id === preset) ?? ANGLES[0];
  const AngleIcon = angle.icon;

  return (
    <div role="group" aria-label="Camera controls"
      className="pointer-events-auto absolute left-3 top-3 z-20 flex w-fit max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur sm:left-1/2 sm:-translate-x-1/2">
      <div role="group" aria-label="Camera mode" className="flex items-center gap-0.5 rounded-[10px] bg-slate-100 p-0.5">
        <button type="button" onClick={() => onPreset("perspective")} aria-pressed="true"
          className={`${toolButton} bg-white text-slate-950 shadow-sm`}>
          <Orbit aria-hidden="true" className="size-3.5" /> Orbit
        </button>
        <button ref={walkButtonRef} type="button" onClick={onWalk} disabled={!ready} aria-pressed="false"
          className={`${toolButton} disabled:opacity-40`}>
          <Footprints aria-hidden="true" className="size-3.5" /> Walkthrough
        </button>
      </div>
      <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label={`View angle: ${angle.label}`} className={toolButton}>
            <AngleIcon aria-hidden="true" className="size-3.5" />
            <span className="hidden min-[25rem]:inline md:hidden">View</span><span className="hidden md:inline">{angle.label}</span>
            <ChevronDown aria-hidden="true" className="size-3 opacity-60" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-40">
          {ANGLES.map(({ id, label, icon: Icon }) => (
            <DropdownMenuItem key={id} onSelect={() => onPreset(id)} role="menuitemradio" aria-checked={angle.id === id}>
              <Icon aria-hidden="true" className="size-3.5 text-slate-500" /> {label}
              {angle.id === id && <Check aria-hidden="true" className="ml-auto size-3.5 text-sky-700" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <button type="button" aria-label="Reset camera view" title="Reset camera view" onClick={() => onPreset("reset")}
        className={`${toolButton} w-8 px-0`}>
        <RotateCcw aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}
