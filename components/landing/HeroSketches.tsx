"use client";

import { useLayoutEffect, useRef } from "react";

const sketches = [
  { id: "floor-plan", ratio: 330 / 300, width: 400 },
  { id: "spiral", ratio: 252 / 288, width: 219 },
  { id: "compass", ratio: 122 / 126, width: 76 },
  { id: "scale", ratio: 332 / 71, width: 260 },
  { id: "planting", ratio: 182 / 123, width: 145 },
  { id: "section", ratio: 338 / 225, width: 282 },
  { id: "tools", ratio: 330 / 300, width: 227 },
] as const;

type Edge = { left: number; right: number };
type Box = Edge & { top: number; bottom: number };

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function fits(box: Box, occupied: Box[]) {
  const gap = 13;
  return occupied.every((other) =>
    box.right + gap <= other.left || box.left - gap >= other.right ||
    box.bottom + gap <= other.top || box.top - gap >= other.bottom
  );
}

export function HeroSketches() {
  const containerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const hero = container?.parentElement;
    const title = hero?.querySelector(".landing-title");
    const preview = hero?.querySelector(".landing-preview");
    if (!container || !hero || !title || !preview) return;

    // Keep one shuffle per mount; resizing reflows that shuffle instead of re-rolling it.
    const seed = Math.floor(Math.random() * 4294967296);
    const nodes = Array.from(container.children) as HTMLDivElement[];

    function layout() {
      if (!container || !title || !preview || !container.clientWidth) return;
      const frame = container.getBoundingClientRect();
      const headingRange = document.createRange();
      headingRange.selectNodeContents(title);
      const heading = headingRange.getBoundingClientRect();
      const sample = preview.getBoundingClientRect();
      const gutter = 18;
      const clearance = 24;
      const bands = [
        { left: gutter, right: Math.min(sample.left, heading.left) - frame.left - clearance },
        { left: Math.max(sample.right, heading.right) - frame.left + clearance, right: frame.width - gutter },
      ];
      const maxBottom = frame.height - gutter;
      const rand = makeRandom(seed);
      const picks = sketches.map((sketch, index) => ({
        ...sketch, index, rotation: (rand() < .5 ? -1 : 1) * (5 + rand() * 22),
        variation: .76 + rand() * .44, side: rand() < .5 ? 0 : 1,
        order: sketch.width / Math.sqrt(sketch.ratio) * (.90 + rand() * .2),
      })).sort((a, b) => b.order - a.order);
      let placed: Array<{ box: Box; x: number; y: number; width: number; rotation: number; index: number }> = [];

      for (const density of [1, .9, .8, .7, .6, .5]) {
        placed = [];
        for (const item of picks) {
          const angle = Math.abs(item.rotation) * Math.PI / 180;
          const c = Math.cos(angle), s = Math.sin(angle);
          const wFactor = c + s / item.ratio;
          const hFactor = s + c / item.ratio;
          const usedOnFirstSide = placed.filter(({ box }) => box.right <= bands[0].right).length;
          const preferred = usedOnFirstSide >= 4 ? 1 : placed.length - usedOnFirstSide >= 4 ? 0 : item.side;
          const side = [bands[preferred], bands[1 - preferred]];
          for (const band of side) {
            const space = band.right - band.left;
            if (space <= 0) continue;
            const width = Math.min(item.width * item.variation, space / wFactor * (.71 + rand() * .25)) * density;
            const height = width / item.ratio;
            const outerW = width * wFactor, outerH = width * hFactor;
            for (let attempt = 0; attempt < 75; attempt++) {
              const left = band.left + rand() * (space - outerW);
              const top = gutter + rand() * Math.max(0, maxBottom - gutter - outerH);
              const box = { left, top, right: left + outerW, bottom: top + outerH };
              if (box.bottom > maxBottom || !fits(box, placed.map((entry) => entry.box))) continue;
              placed.push({ box, x: left + (outerW - width) / 2, y: top + (outerH - height) / 2,
                width, rotation: item.rotation, index: item.index });
              break;
            }
            if (placed.at(-1)?.index === item.index) break;
          }
          if (placed.at(-1)?.index !== item.index) break;
        }
        if (placed.length === sketches.length) break;
      }

      nodes.forEach((node) => node.style.removeProperty("--sketch-positioned"));
      if (placed.length !== sketches.length) return;
      for (const { x, y, width, rotation, index } of placed) {
        const { style } = nodes[index];
        style.setProperty("--sketch-left", `${x}px`);
        style.setProperty("--sketch-top", `${y}px`);
        style.setProperty("--sketch-width", `${width}px`);
        style.setProperty("--sketch-angle", `${rotation}deg`);
        style.setProperty("--sketch-positioned", "1");
      }
    }

    layout();
    let frame = 0;
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    });
    resize.observe(container);
    resize.observe(preview);
    resize.observe(title);
    return () => { resize.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  return (
    <div ref={containerRef} className="landing-sketches" aria-hidden="true">
      {sketches.map(({ id }) => (
        <div key={id} className={`landing-sketch landing-sketch-${id}`} />
      ))}
    </div>
  );
}
