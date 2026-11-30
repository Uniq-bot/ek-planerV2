"use client";

import { KEYBOARD_SHORTCUTS } from "@/lib/keyboard/shortcuts";
import { useEditorStore } from "@/store/editorStore";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const CATEGORIES: Array<"Tools" | "Edit" | "View" | "File"> = [
  "Tools",
  "Edit",
  "View",
  "File",
];

export function KeyboardShortcutsDialog() {
  const open = useEditorStore((s) => s.shortcutsDialogOpen);
  const setOpen = useEditorStore((s) => s.setShortcutsDialogOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Quick commands for navigating and drafting in EK Planner. Press{" "}
            <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[10px]">
              ?
            </kbd>{" "}
            anytime to toggle this reference.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-h-[65vh] overflow-y-auto pr-1">
          {CATEGORIES.map((category) => (
            <div key={category} className="space-y-1.5">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                {category}
              </h4>
              <div className="space-y-1">
                {KEYBOARD_SHORTCUTS.filter((s) => s.category === category).map(
                  (sc) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-2 text-xs py-0.5"
                    >
                      <span className="text-slate-700">{sc.action}</span>
                      <kbd className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {sc.keysDisplay}
                      </kbd>
                    </div>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
