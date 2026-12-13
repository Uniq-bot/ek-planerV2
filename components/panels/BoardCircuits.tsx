"use client";

import { useId, useRef, useState } from "react";
import { ChevronDown, Lightbulb, Plus, Search, X } from "lucide-react";
import { addBoardCircuit, assignBoardPoint, removeBoardCircuit } from "@/lib/electrical/boardActions";
import { getBoardFixtureResults, resolveBoardCircuits, type DistributionBoard } from "@/lib/electrical/boardCircuits";
import { useEditorStore } from "@/store/editorStore";
import type { ProjectData } from "@/types/project";

const pill = "rounded-md border border-slate-200 px-2 py-1 text-slate-700 aria-pressed:border-violet-200 aria-pressed:bg-violet-50 aria-pressed:text-violet-900";

export function BoardCircuits({ board, project }: { board: DistributionBoard; project: ProjectData }) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [openName, setOpenName] = useState<string | null>();
  const [picker, setPicker] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [lightsOnly, setLightsOnly] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const circuitNameId = useId();
  const circuits = board.boardCircuits ?? [];
  const expanded = openName === undefined ? circuits[0]?.name : openName;
  const editable = !board.locked && !project.layers.find((layer) => layer.id === board.layerId)?.locked;
  const assignments = resolveBoardCircuits(project.objects, project.activeFloorId);
  const fixtures = getBoardFixtureResults(project.objects, project.activeFloorId, "", false);
  const searchResults = picker === expanded && picker !== null
    ? getBoardFixtureResults(project.objects, project.activeFloorId, query, lightsOnly)
      .filter(({ point }) => assignments.get(point.id)?.board.id !== board.id || assignments.get(point.id)?.circuit !== picker)
    : [];

  function addCircuit() {
    if (!name.trim()) return;
    if (!addBoardCircuit(board.id, name)) {
      setMessage("That circuit name is already in use.");
      return;
    }
    setOpenName(name.trim());
    setPicker(null);
    setName("");
    setMessage("Circuit added. Choose Add fixtures to connect lights or outlets.");
  }

  function chooseCircuit(circuit: string) {
    setOpenName(expanded === circuit ? null : circuit);
    setPicker(null);
    setMessage("");
  }

  function chooseFixture(pointId: string, pointName: string, circuit: string) {
    assignBoardPoint(board.id, pointId, circuit);
    setMessage(`${pointName} added to ${circuit}.`);
    searchRef.current?.focus({ preventScroll: true });
  }

  return (
    <section aria-label="Distribution board circuits" className="space-y-3 border-t border-slate-200 pt-4">
      <div className="space-y-1">
        <h3 className="font-semibold text-slate-900">Circuits on this board</h3>
        <p className="leading-relaxed text-slate-600">A circuit is a group of fixtures powered together. Open a group to see what it powers.</p>
        <button type="button" onClick={() => useEditorStore.getState().openPowerPreview()}
          className="inline-flex items-center gap-1.5 py-1 font-semibold text-violet-800 hover:underline">
          <Lightbulb aria-hidden="true" className="size-4" /> Try breakers in 3D
        </button>
        <p className="text-xs leading-relaxed text-slate-500">In 3D, use Lights &amp; power to test the main supply, boards, and individual circuits.</p>
      </div>
      {circuits.length === 0 && <p className="rounded-md bg-slate-50 p-2 text-slate-600">No circuits yet. Create one below, then add the fixtures it should power.</p>}
      {circuits.map((circuit) => {
        const members = fixtures.filter(({ point }) => {
          const link = assignments.get(point.id);
          return link?.board.id === board.id && link.circuit === circuit.name;
        });
        const open = expanded === circuit.name;
        const countLabel = members.length > 0 && members.every(({ isLight }) => isLight) ? "light" : "fixture";
        return <div key={circuit.name} className="overflow-hidden rounded-md border border-slate-200">
          <button type="button" aria-expanded={open} onClick={() => chooseCircuit(circuit.name)}
            className="flex w-full items-center gap-2 bg-violet-50 px-2.5 py-2.5 text-left text-violet-950 hover:bg-violet-100">
            <ChevronDown aria-hidden="true" className={`size-4 shrink-0 ${open ? "" : "-rotate-90"}`} />
            <span className="min-w-0 flex-1 break-words font-semibold">{circuit.name}</span>
            <span className="shrink-0 text-xs text-violet-800">{members.length} {countLabel}{members.length === 1 ? "" : "s"}</span>
          </button>
          {open && <div className="space-y-2 px-2.5 py-2">
            {members.length ? <ul aria-label={`Fixtures powered by ${circuit.name}`} className="divide-y divide-slate-100">
              {members.map(({ point, catalogName, kind }) => <li key={point.id} className="flex items-center gap-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <span className="block break-words font-medium text-slate-900">{point.name}</span>
                  <span className="block text-xs text-slate-500">{catalogName ?? kind}</span>
                </div>
                <button type="button" disabled={!editable} aria-label={`Remove ${point.name} from ${circuit.name}`}
                  title="Remove from circuit (keeps fixture on plan)" onClick={() => {
                    assignBoardPoint(board.id, point.id, null);
                    setMessage(`${point.name} removed from ${circuit.name}. It is still on the plan.`);
                  }} className="grid size-7 shrink-0 place-items-center rounded text-slate-600 hover:bg-slate-100 disabled:opacity-50">
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>)}
            </ul> : <p className="text-slate-600">Nothing is connected to this circuit yet.</p>}
            <button type="button" disabled={!editable} aria-expanded={picker === circuit.name}
              onClick={() => { setPicker(picker === circuit.name ? null : circuit.name); setQuery(""); setLightsOnly(false); setMessage(""); }}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-violet-200 px-2 py-2 font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50">
              {picker === circuit.name ? "Done adding fixtures" : <><Plus aria-hidden="true" className="size-4" /> Add fixtures</>}
            </button>
            {picker === circuit.name && <div className="space-y-2 pt-1">
              <label className="flex min-w-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-2 focus-within:ring-2 focus-within:ring-violet-500">
                <Search aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
                <input ref={searchRef} type="search" aria-label="Search placed fixtures" placeholder="e.g. bedroom, pendant"
                  value={query} onChange={(event) => setQuery(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-slate-900 outline-none" />
              </label>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter fixtures">
                <button type="button" className={pill} aria-pressed={!lightsOnly} onClick={() => setLightsOnly(false)}>All fixtures</button>
                <button type="button" className={pill} aria-pressed={lightsOnly} onClick={() => setLightsOnly(true)}>Lights only</button>
              </div>
              {searchResults.length ? <ul className="max-h-44 divide-y divide-slate-100 overflow-y-auto">
                {searchResults.map(({ point, catalogName, kind }) => {
                  const current = assignments.get(point.id);
                  const otherBoard = current && current.board.id !== board.id;
                  return <li key={point.id} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <span className="block break-words text-slate-900">{point.name}</span>
                      <span className="block break-words text-xs text-slate-500">{otherBoard ? `On ${current.board.name}` : current ? `On ${current.circuit}` : catalogName ?? kind}</span>
                    </div>
                    {!otherBoard && <button type="button" onClick={() => chooseFixture(point.id, point.name, circuit.name)}
                      aria-label={`${current ? "Move" : "Add"} ${point.name} to ${circuit.name}`}
                      className="shrink-0 rounded bg-violet-50 px-2 py-1 font-medium text-violet-800 hover:bg-violet-100">
                      {current ? "Move here" : "Add"}
                    </button>}
                  </li>;
                })}
              </ul> : <p className="text-slate-600">{query.trim() ? "No matching fixtures to add." : "No more fixtures to add. Place fixtures on this floor first."}</p>}
            </div>}
            {editable && <button type="button" onClick={() => {
              removeBoardCircuit(board.id, circuit.name);
              setPicker(null);
              setOpenName(undefined);
              setMessage(`${circuit.name} removed. Its fixtures are still on the plan. Undo to restore the circuit.`);
            }} className="py-1 text-xs text-slate-600 underline hover:text-red-700">Remove circuit</button>}
          </div>}
        </div>;
      })}
      {editable && <div className="space-y-1">
        <label htmlFor={circuitNameId} className="block font-medium text-slate-900">New circuit</label>
        <div className="flex gap-2">
          <input id={circuitNameId} placeholder="e.g. Kitchen lights" maxLength={60} value={name}
            onChange={(event) => { setName(event.target.value); setMessage(""); }}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCircuit(); } }}
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-slate-900" />
          <button type="button" disabled={!name.trim()} onClick={addCircuit}
            className="shrink-0 rounded-md bg-violet-50 px-2 font-medium text-violet-800 disabled:opacity-50">Create</button>
        </div>
      </div>}
      {message && <p role="status" className="text-xs leading-relaxed text-slate-600">{message}</p>}
      <p className="text-xs leading-relaxed text-slate-500">Dotted lines show which fixtures belong to this board, not where wires run.</p>
    </section>
  );
}
