"use client";

import { useEffect, useState, type FormEvent } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import type { ProjectData } from "@/types/project";

async function shareRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not complete this action.");
  return result as T;
}

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

export function SharePlanDialog({ open, onOpenChange, project }: DialogProps & { project: ProjectData }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await shareRequest("/api/plan-shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ architectEmail: email, project }),
      });
      setEmail("");
      onOpenChange(false);
      toast.success("Plan sent to the architect.", { position: "bottom-right" });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not share this plan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (busy) return;
      if (!next) setError("");
      onOpenChange(next);
    }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Share with an architect</DialogTitle>
          <DialogDescription>
            Send a copy of {project.name} to an existing EK Planner architect. Your local plan stays unchanged.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={send}>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Architect’s EK Planner email</span>
            <Input type="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          {project.referenceImage && <p className="text-xs text-slate-600">The copy also includes your attached reference image.</p>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Sending…" : "Send plan"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type SharedPlan = { id: string; title: string; createdAt: string; sender: { email: string } };

function InboxContent({ onLoad }: { onLoad: (project: ProjectData) => void }) {
  const [shares, setShares] = useState<SharedPlan[] | null>(null);
  const [selected, setSelected] = useState<SharedPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void shareRequest<{ shares: SharedPlan[] }>("/api/plan-shares", { signal: controller.signal })
      .then((result) => setShares(result.shares))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load shared plans.");
      });
    return () => controller.abort();
  }, []);

  async function openCopy(share: SharedPlan) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const result = await shareRequest<{ project: unknown }>(`/api/plan-shares?id=${encodeURIComponent(share.id)}`);
      const project = ProjectDataSchema.parse(result.project) as ProjectData;
      const now = new Date().toISOString();
      onLoad({ ...project, id: nanoid(12), createdAt: now, updatedAt: now });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open this shared plan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {selected ? (
        <>
          <p className="text-sm">Opening <strong>{selected.title}</strong> replaces the open plan in this browser. Download a backup first if you need it. Your edits won’t change the client’s copy.</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSelected(null)} disabled={busy}>Back</Button>
            <Button onClick={() => void openCopy(selected)} disabled={busy}>{busy ? "Opening…" : "Replace with editable copy"}</Button>
          </div>
        </>
      ) : shares ? (
        shares.length === 0 ? <p className="text-sm text-slate-600">No client plans have been shared with you yet.</p> : (
          <ul className="max-h-80 space-y-2 overflow-auto">
            {shares.map((share) => (
              <li key={share.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{share.title}</p>
                  <p className="truncate text-xs text-slate-600">{share.sender.email} · {new Date(share.createdAt).toLocaleDateString()}</p>
                </div>
                <Button size="sm" variant="outline" aria-label={`Open ${share.title}`} onClick={() => { setSelected(share); setError(""); }}>Open</Button>
              </li>
            ))}
          </ul>
        )
      ) : !error && <p role="status" className="text-sm text-slate-600">Loading shared plans…</p>}
    </div>
  );
}

export function SharedPlansDialog({ open, onOpenChange, onLoad }: DialogProps & { onLoad: (project: ProjectData) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Plans shared with you</DialogTitle>
          <DialogDescription>Open a client’s plan as an editable copy. The original stays unchanged.</DialogDescription>
        </DialogHeader>
        {open && <InboxContent onLoad={onLoad} />}
      </DialogContent>
    </Dialog>
  );
}
