"use client";

import { useState } from "react";
import { Copy, History, FilePlus2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listLocalProjects, readLocalProject } from "@/lib/storage/localProjectStorage";
import { useProjectStore } from "@/store/projectStore";

function loadList() {
  try {
    return listLocalProjects();
  } catch {
    return null;
  }
}

export function MyProjectsDialog({ saveAs, close, switched }: {
  saveAs: boolean;
  close: () => void;
  switched: (ok: boolean) => void;
}) {
  const project = useProjectStore(s => s.project);
  const [items] = useState(loadList);
  const [mode, setMode] = useState<"Save As" | "Rename" | null>(saveAs ? "Save As" : null);
  const [name, setName] = useState(project.name + " copy");
  const store = useProjectStore.getState;

  function copy(id: string, previous: boolean) {
    try {
      if (!previous && id === project.id) {
        switched(store().openCopy({ ...project, name: project.name + " copy" }));
        return;
      }
      const entry = readLocalProject(id);
      const source = previous ? entry.previous : entry.project;
      if (!source) throw new Error();
      switched(store().openCopy({ ...source, name: source.name + (previous ? " (recovered)" : " copy") }));
    } catch {
      toast.error("This version is no longer available.");
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="max-h-[95dvh] max-w-xl space-y-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mode ?? "My Projects"}</DialogTitle>
          <DialogDescription>Saved in this browser only. Clearing site data removes projects and backups.</DialogDescription>
        </DialogHeader>
        {mode ? (
          <form className="space-y-4" onSubmit={event => {
            event.preventDefault();
            if (!name.trim()) return;
            if (mode === "Rename") {
              store().renameProject(name);
              if (!store().saveNow()) toast.error("Rename could not be saved.");
              close();
            } else {
              switched(store().openCopy({ ...project, name: name.trim() }, true));
            }
          }}>
            <Input aria-label="Project name" autoFocus value={name} onChange={e => setName(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>Cancel</Button>
              <Button disabled={!name.trim()}>{mode}</Button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => switched(store().newBlankProject())}><FilePlus2 size={15}/>New project</Button>
              <Button variant="outline" size="sm" onClick={() => setMode("Save As")}>Save As</Button>
              <Button variant="outline" size="sm" onClick={() => { setName(project.name); setMode("Rename"); }}>Rename current</Button>
            </div>
            <div className="max-h-[50dvh] divide-y overflow-y-auto">
              {!items && <p role="alert">Browser storage is unavailable.</p>}
              {items?.length === 0 && <p>No readable projects yet.</p>}
              {items?.map(item => (
                <div key={item.id} className="flex flex-wrap items-center gap-2 py-3">
                  <div className="min-w-32 flex-1">
                    <p className="break-all text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.recovered && "Recovered · "}{new Date(item.updatedAt).toLocaleString()}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {item.hasPrevious && <Button size="xs" variant="ghost" onClick={() => copy(item.id, true)}>
                      <History size={13}/>Recover previous as copy
                    </Button>}
                    <Button size="xs" variant="outline" onClick={() => copy(item.id, false)}><Copy size={13}/>Duplicate</Button>
                    {item.id === project.id
                      ? <span className="px-2 text-xs font-medium text-blue-700">Current</span>
                      : <Button size="xs" onClick={() => switched(store().openLocal(item.id))}>Open</Button>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
