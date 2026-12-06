"use client";

import { useState } from "react";
import type { SunStudySettings } from "@/types/project";
import type { SiteSide } from "@/lib/3d/siteContext";
import type { getStudySun } from "@/lib/3d/sunStudy";

function StudyNumber({label, value, min, max, step, onChange}: {
  label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label className="grid gap-1 text-[11px] text-slate-700">{label}
    <input type="number" min={min} max={max} step={step} value={draft ?? value}
      onChange={event => setDraft(event.target.value)}
      onBlur={() => {
        if (draft?.trim() && Number.isFinite(Number(draft))) onChange(Math.max(min, Math.min(max, Number(draft))));
        setDraft(null);
      }}
      onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
      className="h-8 min-w-0 rounded-md border border-slate-200 bg-white px-2" />
  </label>;
}

export function SunStudyPanel({study, sun, onChange, onAdd, onClose}: {
  study: SunStudySettings;
  sun: ReturnType<typeof getStudySun>;
  onChange: (patch: Partial<SunStudySettings>) => void;
  onAdd: (side: SiteSide, height: number) => void;
  onClose: () => void;
}) {
  const [side, setSide] = useState<SiteSide>("south");
  const [height, setHeight] = useState(9);
  return (
    <section aria-label="Sun study controls" className="absolute left-3 top-16 z-30 max-h-[calc(100%-9rem)] w-[310px] max-w-[calc(100%-1.5rem)] space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-3 text-xs text-slate-800 shadow-lg">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Sun Study</h2>
        <button type="button" onClick={onClose} aria-label="Close Sun Study" className="rounded px-2 text-lg text-slate-600 hover:bg-slate-100">×</button>
      </div>
      <div className="flex gap-1.5" aria-label="Time of day shortcuts">
        {[["09:00","9 AM"],["12:00","12 PM · Noon"],["15:00","3 PM"]].map(([time, name]) =>
          <button key={time} type="button" aria-pressed={study.time === time} onClick={() => onChange({time})}
            className="flex-1 rounded-md border border-slate-200 px-1 py-1.5 font-medium aria-pressed:border-amber-400 aria-pressed:bg-amber-50">{name}</button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-[11px]">Date<input type="date" value={study.date} onChange={e => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && Number.isFinite(Date.parse(e.target.value))) onChange({date:e.target.value});
        }} className="h-8 min-w-0 rounded border border-slate-200 px-1" /></label>
        <label className="grid gap-1 text-[11px]">Local time<input type="time" value={study.time} onChange={e => {
          if (/^\d{2}:\d{2}$/.test(e.target.value)) onChange({time:e.target.value});
        }} className="h-8 min-w-0 rounded border border-slate-200 px-1" /></label>
      </div>
      <p aria-live="polite" className="rounded-md bg-slate-50 p-2 text-[11px]">
        {sun.aboveHorizon ? "Sun " + sun.elevationDeg.toFixed(1) + "° above horizon · " + sun.azimuthDeg.toFixed(1) + "° from true north" : "Sun below the horizon. No direct sunlight."}
      </p>
      <details className="rounded-md border border-slate-200 p-2">
        <summary className="cursor-pointer font-medium">Site location & north</summary>
        <p className="mt-2 text-[10px] text-slate-600">Starts in Kathmandu (UTC+5:45). Set your site coordinates, local UTC offset and true north for meaningful shadows.</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <StudyNumber label="Latitude °" value={study.latitude} min={-90} max={90} step={0.0001} onChange={latitude => onChange({latitude})} />
          <StudyNumber label="Longitude ° (east +)" value={study.longitude} min={-180} max={180} step={0.0001} onChange={longitude => onChange({longitude})} />
          <StudyNumber label="UTC offset (hours)" value={study.utcOffsetHours} min={-12} max={14} step={0.25} onChange={utcOffsetHours => onChange({utcOffsetHours})} />
          <StudyNumber label="True north from 3D compass °" value={study.northRotationDeg} min={-180} max={180} step={1} onChange={northRotationDeg => onChange({northRotationDeg})} />
        </div>
        <p className="mt-1 text-[10px] text-slate-500">Use the 3D compass as zero; positive rotation is clockwise. Include daylight saving in the UTC offset, where applicable.</p>
      </details>
      <div className="space-y-2 border-t border-slate-100 pt-3">
        <h3 className="font-semibold">Surrounding buildings</h3>
        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1 text-[11px]">Side (3D compass)
            <select value={side} onChange={e => setSide(e.target.value as SiteSide)} className="h-8 rounded border border-slate-200 bg-white px-2">
              <option value="south">South</option><option value="east">East</option>
              <option value="north">North</option><option value="west">West</option>
            </select>
          </label>
          <StudyNumber label="Height (m)" value={height} min={1} max={100} step={0.5} onChange={setHeight} />
        </div>
        <button type="button" onClick={() => onAdd(side,height)} className="w-full rounded-md bg-slate-900 px-2 py-1.5 font-medium text-white hover:bg-slate-700">Add neighbor building</button>
        <p className="text-[10px] leading-4 text-slate-600">Move or resize blocks like other objects. For a realistic shadow preview, keep full walls, roofs, and relevant levels visible. Clear-sky shadows only.</p>
      </div>
    </section>
  );
}
