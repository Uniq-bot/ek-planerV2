"use client";

import { useState } from "react";
import { House, Building2, Download } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { buildHouse, houseDefaults, type HouseOptions } from "@/lib/house/houseBuilder";
import { useAccount } from "@/components/auth/AccountProvider";
import { exportProjectAsJson } from "@/lib/export/exportJson";
import type { ProjectData } from "@/types/project";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentProject: ProjectData;
  onLoad: (project: ProjectData) => void;
}

const STYLE_CARDS = [
  { style: "farmhouse", title: "Porch Farmhouse", icon: House,
    description: "Charcoal gables, white siding, optional dormer and a columned porch." },
  { style: "modern", title: "Stone & Glass Modern", icon: Building2,
    description: "Low roofs, timber and stone, optional garage and glass balcony." },
] as const;
type FieldKey = "widthM" | "depthM" | "storeyM" | "pitchDeg" | "projectionM";

export function HouseBuilderDialog({ open, onOpenChange, currentProject, onLoad }: Props) {
  const { account, checkFileAccess } = useAccount();
  const isArchitect = account?.role === "ARCHITECT";
  const download = async (project: ProjectData) => {
    if (await checkFileAccess("ARCHITECT")) exportProjectAsJson(project);
  };
  const [options, setOptions] = useState<HouseOptions>(() => houseDefaults("farmhouse"));
  const [draft, setDraft] = useState<Partial<Record<FieldKey, string>>>({});
  const [model, setModel] = useState<ProjectData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const farm = options.style === "farmhouse";
  const dismiss = (next: boolean) => { if (!next) { setModel(null); setError(null); } onOpenChange(next); };
  const field = (key: FieldKey, label: string, min: number, max: number, step: number) => (
    <label className="block space-y-1 text-sm text-slate-700">
      <span>{label}</span>
      <Input type="number" min={min} max={max} step={step} value={draft[key] ?? options[key]}
        onChange={e=>{const value=e.target.value;setDraft(old=>({...old,[key]:value}));setError(null);}} />
    </label>
  );
  const toggle = (key: "projection"|"detail"|"landscaping", label: string) => (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={options[key]} onChange={e=>{const checked=e.target.checked;setOptions(old=>({...old,[key]:checked}));setError(null);}} />
      {label}
    </label>
  );
  const generate = () => {
    try {
      const candidate={...options};
      for(const [name,value] of Object.entries(draft) as [FieldKey,string][])
        candidate[name] = value.trim() === "" ? NaN : Number(value);
      if(!candidate.projection) candidate.projectionM=options.projectionM;
      setModel(buildHouse(candidate));
      setError(null);
    } catch {
      const missing=Object.entries(draft).find(([key,value])=> (options.projection||key!=="projectionM") && value.trim()==="");
      setError(missing ? "Fill in every visible dimension." :
        `Check dimensions: width 11–26 m, depth 8–17 m, storey height 2.6–3.6 m, projection 1.4–3.4 m, and roof pitch ${farm?"25–45":"0–14"}°.`);
    }
  };
  return (
    <Dialog open={open} onOpenChange={dismiss}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{model ? model.name : "Build a House"}</DialogTitle>
          <DialogDescription>{model
            ? isArchitect ? "Your editable shell is ready to download or open in the editor." : "Your editable shell is ready to open in the editor."
            : "Start with a style, set the dimensions, then generate an editable shell. Add the room layout and stairs in the editor."}</DialogDescription>
        </DialogHeader>
        {model ? (
          <div className="space-y-4">
            <p className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
              {model.floors.length} levels · {model.objects.length} editable elements. Nothing has been replaced yet.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={()=>setModel(null)}>Back to dimensions</Button>
              {isArchitect && <Button variant="outline" onClick={() => void download(model)}><Download size={15}/>Download house JSON</Button>}
            </div>
            <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm text-amber-950">Opening this house replaces the open plan in this browser. {isArchitect ? "Download a backup first if you want to keep it." : "This cannot be undone."}</p>
              <div className="flex flex-wrap gap-2">
                {isArchitect && <Button variant="outline" onClick={() => void download(currentProject)}>Download current plan</Button>}
                <Button onClick={()=>{onLoad(model);dismiss(false);}}>Replace open plan with house</Button>
              </div>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(e)=>{e.preventDefault();generate();}}>
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="House style">
              {STYLE_CARDS.map(({style,title,description,icon:Icon})=>(
                <button type="button" key={style} aria-pressed={options.style===style}
                  className={`rounded-lg border p-3 text-left ${options.style===style?"border-blue-500 bg-blue-50":"border-slate-200 hover:bg-slate-50"}`}
                  onClick={()=>{setOptions(houseDefaults(style));setDraft({});setError(null);}}>
                  <Icon size={20} aria-hidden="true" />
                  <span className="mt-1 block font-medium">{title}</span>
                  <span className="block text-xs text-slate-600">{description}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {field("widthM","House width (m)",11,26,.1)}
              {field("depthM","House depth (m)",8,17,.1)}
              {field("storeyM","Storey height (m)",2.6,3.6,.05)}
              {field("pitchDeg","Roof pitch (°)",farm?25:0,farm?45:14,1)}
              {options.projection && field("projectionM",farm?"Porch depth (m)":"Balcony depth (m)",1.4,3.4,.05)}
            </div>
            <div className="flex flex-wrap gap-4 rounded-md border border-slate-200 p-3">
              {toggle("projection",farm?"Front porch":"Glass balcony")}
              {toggle("detail",farm?"Front dormer":"Garage door")}
              {toggle("landscaping","Path and planting")}
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button type="submit">Generate editable shell</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
