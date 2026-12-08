"use client";

import { Link2 } from "lucide-react";
import type { ElectricalObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";
import { electricalLinks, isSwitchableLight } from "@/lib/electrical/planning";
import { toggleLightLink } from "@/lib/electrical/actions";
import { useEditorStore } from "@/store/editorStore";

export function SwitchLinks({ control, project }: { control: ElectricalObject; project: ProjectData }) {
  const linkMode = useEditorStore((state) => state.electricalLinkSwitchId === control.id);
  const editable = !control.locked && !project.layers.find((layer) => layer.id === control.layerId)?.locked;
  const { controllerByLight } = electricalLinks(project.objects, project.activeFloorId);
  const fixtures = project.objects.filter((object) =>
    (object.floorId ?? project.activeFloorId) === project.activeFloorId && isSwitchableLight(object)
  );
  return (
    <section aria-label="Switch controls" className="space-y-2 border-t border-slate-200 pt-4">
      <h3 className="font-semibold text-slate-900">Controlled lights</h3>
      <p className="leading-relaxed text-slate-500">Dashed lines show which lights this switch controls, not wiring routes.</p>
      {fixtures.length === 0 ? <p className="text-slate-600">Add a ceiling light or a supported catalog light on this floor first.</p> : <>
        <button type="button" disabled={!editable} aria-pressed={linkMode} onClick={() => {
          const editor = useEditorStore.getState();
          editor.setActiveTool("select");
          useEditorStore.setState({ electricalLinkSwitchId: linkMode ? null : control.id });
        }} className="flex w-full items-center justify-center gap-2 rounded-md border border-blue-200 px-2 py-2 font-medium text-blue-800 aria-pressed:bg-blue-100 disabled:opacity-50">
          <Link2 className="size-4" />
          {linkMode ? "Done linking" : "Link lights on canvas"}
        </button>
        <div className="max-h-44 space-y-1 overflow-y-auto">
          {fixtures.map((light) => {
            const owner = controllerByLight.get(light.id);
            const another = Boolean(owner && owner !== control.id);
            return <label key={light.id} className="flex items-center gap-2 rounded px-1 py-1.5 hover:bg-slate-50">
              <input type="checkbox" checked={owner === control.id} disabled={!editable || another}
                onChange={() => toggleLightLink(control.id, light.id)} />
              <span className="min-w-0 break-words">{light.name}{another ? " (linked to another switch)" : ""}</span>
            </label>;
          })}
        </div>
      </>}
    </section>
  );
}
