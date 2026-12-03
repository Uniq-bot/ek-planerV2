import { LoaderCircle } from "lucide-react";

export function ViewerLoading() {
  return (
    <div role="status" aria-live="polite" className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#F4F6F8] text-slate-600">
      <LoaderCircle aria-hidden="true" className="h-8 w-8 animate-spin text-sky-600" />
      <p className="text-sm font-medium">Preparing your 3D view…</p>
      <p className="text-xs text-slate-500">Loading models and materials</p>
    </div>
  );
}
