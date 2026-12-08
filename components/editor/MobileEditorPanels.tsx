"use client";

import { useState } from "react";
import { SlidersHorizontal, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { CatalogSidebar, type CatalogSelection } from "./CatalogSidebar";
import { LeftToolbar } from "./LeftToolbar";
import { RightInspector } from "./RightInspector";

export type MobilePanel = "tools" | "inspector" | null;

export function MobileEditorPanels({ panel, setPanel }: {
  panel: MobilePanel;
  setPanel: (panel: MobilePanel) => void;
}) {
  const [catalog, setCatalog] = useState<CatalogSelection | null>(null);
  const closeForPlacement = () => { setCatalog(null); setPanel(null); };

  const entries = [
    { id: "tools", label: "Tools", Icon: Wrench, description: "Build, furnish, and annotate the floor plan." },
    { id: "inspector", label: "Inspector", Icon: SlidersHorizontal, description: "Edit properties, layers, and areas." },
  ] as const;

  return (
    <div role="group" aria-label="Workspace panels" className="flex shrink-0 gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1.5 lg:hidden">
      {entries.map(({ id, label, Icon, description }) => (
        <Dialog key={id} open={panel === id} onOpenChange={(open) => { if (!open) setCatalog(null); setPanel(open ? id : null); }}>
          <DialogTrigger asChild>
            <Button variant="outline" className="h-9 flex-1 font-semibold">
              <Icon aria-hidden="true" className="size-4" />{label}
            </Button>
          </DialogTrigger>
          <DialogContent className="bottom-0 top-auto flex h-[min(78dvh,42rem)] max-w-[36rem] translate-y-0 flex-col gap-0 overflow-hidden rounded-b-none rounded-t-2xl p-0 [&>button]:grid [&>button]:size-9 [&>button]:place-items-center">
            <div className="shrink-0 border-b border-slate-200 px-4 py-3 pr-14">
              <DialogTitle className="text-base">{label}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {id === "tools" ? (
                catalog
                  ? <CatalogSidebar selection={catalog} inDrawer onClose={() => setCatalog(null)} onPlace={closeForPlacement} />
                  : <LeftToolbar inDrawer catalog={catalog} onCatalogChange={setCatalog} onPlace={closeForPlacement} />
              ) : <RightInspector inDrawer />}
            </div>
          </DialogContent>
        </Dialog>
      ))}
    </div>
  );
}
