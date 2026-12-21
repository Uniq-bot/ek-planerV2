"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowRight, Box, DoorOpen, FolderOpen, House, Keyboard, Layers, Map as MapIcon, MousePointer2,
  PanelsTopLeft, PencilRuler, Ruler, Search, Sofa, SquareDashed, X,
} from "lucide-react";
import { topics } from "./topics";

const icons = {
  start: House, shortcuts: Keyboard, workspace: PanelsTopLeft, edit: MousePointer2,
  structure: SquareDashed, openings: DoorOpen, floors: Layers, site: PencilRuler,
  furnish: Sofa, measure: Ruler, reference: MapIcon, viewer: Box, files: FolderOpen,
};

function subscribeToTopic(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const getTopic = () => window.location.hash.slice(1);
const getInitialTopic = () => topics[0].id;

export function GuideBrowser() {
  const id = useSyncExternalStore(subscribeToTopic, getTopic, getInitialTopic);
  const index = Math.max(0, topics.findIndex((topic) => topic.id === id));
  const current = topics[index];
  const next = topics[index + 1] ?? topics[0];
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const article = useRef<HTMLElement>(null);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  const results = searching ? topics.map((topic) => ({
    ...topic,
    actions: topic.actions.filter(({ title, body, keys }) => {
      const text = [topic.title, title, body, keys].join(" ").toLowerCase();
      return terms.every((term) => text.includes(term));
    }),
  })).filter((topic) => topic.actions.length) : [current];

  useEffect(() => {
    article.current?.scrollTo(0, 0);
  }, [id, query]);

  const resetSearch = () => {
    setQuery("");
    article.current?.scrollTo(0, 0);
  };

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col md:flex-row">
      <aside className="shrink-0 border-b border-slate-200 px-5 py-4 md:w-72 md:overflow-y-auto md:border-r md:border-b-0 md:px-6 md:py-9">
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
          <Search aria-hidden="true" size={16} className="shrink-0 text-slate-500" />
          <input ref={input} type="text" role="searchbox" aria-label="Search guides" placeholder="Search guides"
            value={query} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Escape") resetSearch(); }}
            className="h-10 min-w-0 flex-1 bg-transparent outline-none placeholder:text-slate-500 md:text-sm" />
          {query && <button type="button" aria-label="Clear search" className="p-1 text-slate-500"
            onClick={() => { resetSearch(); input.current?.focus(); }}><X size={16} /></button>}
        </div>
        <select aria-label="Guide topic" value={searching ? "" : current.id}
          className="mt-3 h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm md:hidden"
          onChange={(event) => { window.location.hash = event.target.value; resetSearch(); }}>
          <option value="" disabled>Choose a topic</option>
          {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
        </select>
        <nav aria-label="Guide topics" className="mt-6 hidden space-y-1 md:block">
          {topics.map((topic) => {
            const Icon = icons[topic.id as keyof typeof icons];
            return (
              <a key={topic.id} href={"#" + topic.id} onClick={resetSearch}
                aria-current={!searching && topic === current ? "page" : undefined}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 aria-current:bg-blue-50 aria-current:font-semibold aria-current:text-blue-800">
                <Icon aria-hidden="true" size={17} className="shrink-0" />{topic.title}
              </a>
            );
          })}
        </nav>
      </aside>
      <main ref={article} className="min-h-0 flex-1 overflow-y-auto px-5 py-7 sm:px-8 md:px-12 md:py-10">
        <div className="mx-auto max-w-[44rem]">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="min-w-0">
              <h1 aria-live="polite" className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                {searching ? "Search results" : current.title}
              </h1>
              <p className="mt-3 max-w-prose text-base leading-7 text-slate-600">
                {searching ? (results.length ? "Select a topic for the full guide." : "No matching actions. Try a tool name, a key or a shorter phrase.") : current.intro}
              </p>
            </div>
            {!searching && current.id === "start" && <Image src="/landing/drafting-plan.svg" alt=""
              width={142} height={129} className="hidden lg:block" unoptimized />}
          </div>
          {results.map((topic) => (
            <section key={topic.id} aria-label={topic.title}>
              {searching && <h2 className="mt-7">
                <a href={"#" + topic.id} onClick={resetSearch}
                  className="inline-flex items-center gap-2 font-semibold text-blue-700 hover:underline">
                  {topic.title} <ArrowRight size={16} />
                </a>
              </h2>}
              <dl className="divide-y divide-slate-100">
                {topic.actions.map(({ title, body, keys }) => (
                  <div key={title} className="py-5">
                    <dt className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      {title}
                      {keys && <span className="flex flex-wrap items-center gap-2">
                        {keys.split(" / ").map((key) => <kbd key={key}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-medium text-slate-700 shadow-xs">{key}</kbd>)}
                      </span>}
                    </dt>
                    <dd className="mt-1.5 text-[0.95rem] leading-relaxed text-slate-600">{body}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {!searching && <a href={"#" + next.id} className="mt-4 flex items-center justify-end gap-2 border-t border-slate-200 py-6 text-sm font-medium text-blue-700 hover:underline">
            {next.title} <ArrowRight size={16} />
          </a>}
        </div>
      </main>
    </div>
  );
}
