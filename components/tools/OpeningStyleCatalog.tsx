"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  DOOR_STYLE_CATEGORIES,
  WINDOW_STYLE_CATEGORIES,
  doorStyles,
  windowStyles,
  windowFrameColor,
  type OpeningStyleDefinition,
} from "@/lib/openings/styles";
import { formatLength } from "@/lib/measurements/units";
import type { MeasurementUnit } from "@/types/project";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { cn } from "@/lib/utils";
import { DoorStyleModelPreview } from "@/components/viewer3d/DoorModelAsset";

function StylePreview({ style }: { style: OpeningStyleDefinition }) {
  const isWindow = style.objectType === "window";
  const stroke = isWindow ? windowFrameColor(undefined, style) : "#475569";
  const glass = "#CBE7F2";
  const x = 23;
  const y = 6;
  const width = 42;
  const height = 58;

  if (style.visual === "round") {
    return (
      <svg viewBox="0 0 88 72" aria-hidden="true" className="h-[68px] w-full">
        <circle cx="44" cy="36" r="24" fill={glass} stroke={stroke} strokeWidth="3" />
        <line x1="20" y1="36" x2="68" y2="36" stroke={stroke} strokeWidth="2" />
        <line x1="44" y1="12" x2="44" y2="60" stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }

  const columns = style.gridColumns ?? (style.visual === "double-leaf" || style.visual === "french" ? 2
    : style.visual === "mullions" ? Math.max(2, Math.min(6, Math.round(style.widthMm / 500)))
      : style.visual === "folding" ? 4 : 1);
  const isArch = style.visual === "arch" || style.visual === "arched-window";
  const panelHeight = style.visual === "transom" ? height * 0.72 : height;
  const panelTop = y + (height - panelHeight);

  return (
    <svg viewBox="0 0 88 72" aria-hidden="true" className="h-[68px] w-full">
      <rect x={x} y={y} width={width} height={height} rx="2" fill={isWindow ? glass : "#E2E4E5"} stroke={stroke} strokeWidth="2.5" />
      {isArch && <path d={`M ${x + 2} ${y + 15} Q 44 ${y - 1} ${x + width - 2} ${y + 15}`} fill="none" stroke={stroke} strokeWidth="2.5" />}
      {style.visual === "double-leaf" && <line x1="44" y1={y} x2="44" y2={y + height} stroke={stroke} strokeWidth="2" />}
      {style.visual === "transom" && <line x1={x} y1={y + height * 0.28} x2={x + width} y2={y + height * 0.28} stroke={stroke} strokeWidth="2" />}
      {(isWindow || style.visual === "french" || style.visual === "sliding" || style.visual === "folding") &&
        Array.from({ length: columns - 1 }, (_, index) => {
          const dividerX = x + width * ((index + 1) / columns);
          return <line key={index} x1={dividerX} y1={panelTop} x2={dividerX} y2={y + height} stroke={stroke} strokeWidth="2" />;
        })}
      {style.gridRows && Array.from({ length: style.gridRows - 1 }, (_, index) => {
        const dividerY = y + height * ((index + 1) / style.gridRows!);
        return <line key={`row-${index}`} x1={x} y1={dividerY} x2={x + width} y2={dividerY} stroke={stroke} strokeWidth="2" />;
      })}
      {style.visual.startsWith("panels-") && Array.from({ length: Number(style.visual.slice(-1)) / 2 }, (_, index) => {
        const panelY = y + 10 + index * 14;
        return <rect key={index} x={x + 8} y={panelY} width={width - 16} height="10" rx="1" fill="none" stroke="#94A3B8" strokeWidth="1.5" />;
      })}
      {style.visual === "louver" && Array.from({ length: 6 }, (_, index) => (
        <line key={index} x1={x + 7} y1={y + 12 + index * 7} x2={x + width - 7} y2={y + 12 + index * 7} stroke="#64748B" strokeWidth="1.5" />
      ))}
      {style.visual === "ribbon" && <line x1={x} y1={y + height / 2} x2={x + width} y2={y + height / 2} stroke={stroke} strokeWidth="2" />}
      {style.visual === "sliding" && <path d={`M ${x + 5} ${y + height - 5} L ${x + width - 5} ${y + 5}`} stroke="#64748B" strokeWidth="1.5" />}
      <path d="M 28 67 L 60 67" stroke="#CBD5E1" strokeWidth="3" />
    </svg>
  );
}

function dimensionLabel(style: OpeningStyleDefinition, unit: MeasurementUnit) {
  return `${formatLength(style.widthMm, unit)} × ${formatLength(style.heightMm, unit)}`;
}

export function OpeningStyleCatalog({ kind, onPlace }: { kind: "door" | "window"; onPlace?: () => void }) {
  return <OpeningStyleCatalogContent key={kind} kind={kind} onPlace={onPlace} />;
}

function OpeningStyleCatalogContent({ kind, onPlace }: { kind: "door" | "window"; onPlace?: () => void }) {
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const unit = useProjectStore((state) => state.project.settings.unit);
  const selectedDoorStyleId = useEditorStore((state) => state.selectedDoorStyleId);
  const selectedWindowStyleId = useEditorStore((state) => state.selectedWindowStyleId);
  const styles = kind === "door" ? doorStyles : windowStyles;
  const categories = kind === "door" ? DOOR_STYLE_CATEGORIES : WINDOW_STYLE_CATEGORIES;
  const selectedStyleId = kind === "door" ? selectedDoorStyleId : selectedWindowStyleId;
  const setDoorStyle = useEditorStore((state) => state.setSelectedDoorStyleId);
  const setWindowStyle = useEditorStore((state) => state.setSelectedWindowStyleId);
  const setActiveTool = useEditorStore((state) => state.setActiveTool);
  useEffect(() => {
    if (kind === "door" && !doorStyles.some((style) => style.id === selectedDoorStyleId)) {
      const firstStyle = doorStyles[0];
      if (firstStyle) setDoorStyle(firstStyle.id);
    }
  }, [kind, selectedDoorStyleId, setDoorStyle]);
  const visibleStyles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return styles.filter((style) =>
      (category === "All" || style.category === category) &&
      (!query || style.name.toLocaleLowerCase().includes(query) || style.category.toLocaleLowerCase().includes(query))
    );
  }, [styles, category, search]);

  const selectStyle = (style: OpeningStyleDefinition) => {
    if (kind === "door") setDoorStyle(style.id);
    else setWindowStyle(style.id);
    setActiveTool(kind);
    onPlace?.();
  };

  return (
    <section className="border-b border-slate-100 py-2" aria-label={`${kind === "door" ? "Door" : "Window"} styles`}>
      <div className="flex items-center justify-between px-3">
        <h3 className="text-xs font-semibold text-slate-800">{kind === "door" ? "Door Styles" : "Window Styles"}</h3>
        <span className="text-2xs text-slate-400">
          {styles.length} {kind === "door" ? "models · 3D previews" : "styles · exact sizes"}
        </span>
      </div>
      <label className="mx-2 mt-2 flex h-8 items-center gap-2 rounded-md border border-slate-200 bg-white px-2 text-slate-400 focus-within:border-blue-400">
        <Search className="h-3.5 w-3.5 shrink-0" />
        <input
          aria-label={`Search ${kind} styles`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={`Search ${kind} styles`}
          className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400"
        />
      </label>
      <div className="mt-2 flex gap-1 overflow-x-auto px-2 pb-1" aria-label={`${kind} style categories`}>
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={category === item}
            onClick={() => setCategory(item)}
            className={cn(
              "shrink-0 rounded-full border px-2 py-1 text-2xs font-medium cursor-pointer",
              category === item ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >{item}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5 px-2 pt-1">
        {visibleStyles.map((style) => (
          <button
            key={style.id}
            type="button"
            data-testid={`opening-style-${style.id}`}
            aria-pressed={selectedStyleId === style.id}
            onClick={() => selectStyle(style)}
            className={cn(
              "min-w-0 rounded-lg border p-1.5 text-center transition-colors cursor-pointer",
              selectedStyleId === style.id ? "border-blue-400 bg-blue-50 ring-1 ring-blue-200" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
            )}
          >
            <div className="mb-1 flex h-[72px] items-center justify-center overflow-hidden rounded-md bg-slate-50">
              {kind === "door" && style.modelPath ? (
                <DoorStyleModelPreview style={style} />
              ) : (
                <StylePreview style={style} />
              )}
            </div>
            <span className="block min-h-8 text-2xs font-semibold leading-tight text-slate-800">{style.name}</span>
            <span className="block truncate text-[9px] text-slate-500">{dimensionLabel(style, unit)}</span>
          </button>
        ))}
        {visibleStyles.length === 0 && <p className="col-span-2 px-2 py-4 text-center text-xs text-slate-500">No matching styles.</p>}
      </div>
      {kind === "door" && (
        <details className="mx-3 mt-2 text-2xs text-slate-500">
          <summary className="cursor-pointer">3D model credits</summary>
          <ul className="mt-1 space-y-1 pl-4">
            {doorStyles.map((style) => (
              <li key={style.id}>
                <a
                  href={style.modelSourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
                >
                  {style.name} by {style.modelCreator}
                </a>{" "}
                · {style.modelLicense === "CC BY-SA 4.0" ? (
                  <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800">CC BY-SA 4.0</a>
                ) : (
                  <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800">CC BY 4.0</a>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="px-3 pt-2 text-2xs text-slate-400">
        Select a {kind === "door" ? "model" : "style"}, then click a wall to place it.
      </p>
    </section>
  );
}
