import type { StairPlacementPreview } from "@/lib/floors/stairPlacement";

export function StairPlacementNotice({ preview }: { preview: StairPlacementPreview }) {
  const warning = preview.warnings[0];
  const detail = warning ?? (preview.wallSnap
    ? `Snapped to ${preview.wallSnap.wallName} · ${preview.wallSnap.side} side`
    : "Free placement");
  const tone = !preview.valid
    ? "border-red-200 bg-red-50 text-red-950"
    : warning ? "border-amber-200 bg-amber-50 text-amber-950"
      : "border-slate-200 bg-white text-slate-800";

  return (
    <div className="pointer-events-none absolute top-3 right-24 left-3 z-10 flex">
      <div className={`min-w-0 max-w-sm rounded-lg border px-3 py-2 shadow-sm ${tone}`}
        style={{ overflowWrap: "anywhere" }}>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
          <strong className="font-semibold">{preview.valid ? "Stair placement" : "Can’t place stairs here"}</strong>
          <span className="tabular-nums">{Math.round(preview.width)} × {Math.round(preview.depth)} mm</span>
        </div>
        <p role="status" className="mt-1 text-sm leading-snug">{detail}</p>
      </div>
    </div>
  );
}
