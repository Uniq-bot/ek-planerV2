"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import { gsap } from "gsap";

const modes = [
  { view: "plan", label: "2D plan", caption: "Ground floor drawing" },
  { view: "model", label: "3D model", caption: "Axonometric view" },
  { view: "compare", label: "Compare", caption: "Plan and model" },
] as const;

type Mode = (typeof modes)[number]["view"];

export function WorkspacePreview() {
  const [view, setView] = useState<Mode>("model");
  const previousView = useRef<Mode>("model");
  const imagesRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const caption = modes.find((mode) => mode.view === view)?.caption;

  useLayoutEffect(() => {
    const images = imagesRef.current;
    if (!images || previousView.current === view) return;
    previousView.current = view;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = gsap.context(() => {
      gsap.from(".landing-plate-picture", {
        opacity: 0.48, y: 8, duration: 0.36, stagger: 0.045,
        ease: "power2.out", clearProps: "opacity,transform",
      });
    }, images);
    return () => context.revert();
  }, [view]);

  useLayoutEffect(() => {
    const field = imagesRef.current;
    const art = field?.querySelector<HTMLImageElement>(".landing-plate-model img");
    if (!field || !art || view !== "model") return;

    const media = gsap.matchMedia();
    media.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const moveX = gsap.quickTo(art, "x", { duration: 0.42, ease: "power3.out" });
      const moveY = gsap.quickTo(art, "y", { duration: 0.42, ease: "power3.out" });
      const zoom = gsap.quickTo(art, "scale", { duration: 0.45, ease: "power3.out" });
      const move = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        const bounds = field.getBoundingClientRect();
        zoom(1.045);
        moveX(((event.clientX - bounds.left) / bounds.width - 0.5) * -Math.min(16, bounds.width * 0.03));
        moveY(((event.clientY - bounds.top) / bounds.height - 0.5) * -Math.min(12, bounds.height * 0.03));
      };
      const reset = () => { moveX(0); moveY(0); zoom(1); };
      field.addEventListener("pointermove", move);
      field.addEventListener("pointerleave", reset);
      field.addEventListener("pointercancel", reset);
      return () => {
        field.removeEventListener("pointermove", move);
        field.removeEventListener("pointerleave", reset);
        field.removeEventListener("pointercancel", reset);
      };
    });

    return () => media.revert();
  }, [view]);

  function moveSelection(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % modes.length; break;
      case "ArrowLeft": next = (index + modes.length - 1) % modes.length; break;
      case "Home": next = 0; break;
      case "End": next = modes.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setView(modes[next].view);
    controlsRef.current?.querySelectorAll("button")[next]?.focus({ preventScroll: true });
  }

  return (
    <figure id="sample" className="landing-preview" aria-labelledby="landing-sample-title">
      <div className="landing-plate">
        <div className="landing-plate-heading landing-label">
          <span id="landing-sample-title">Garden Artium House</span>
          <span aria-live="polite">{caption}</span>
        </div>
        <div ref={controlsRef} className="landing-mode-group" role="group" aria-label="Sample project view">
          {modes.map(({ view: mode, label }, index) => (
            <button type="button" className="flex items-center justify-center" key={mode} aria-pressed={mode === view} aria-controls="landing-plate-images" onClick={() => setView(mode)} onKeyDown={(event) => moveSelection(event, index)}>
             {label}
            </button>
          ))}
        </div>
      </div>
      <div ref={imagesRef} className="landing-plate-images" data-view={view} id="landing-plate-images">
        {view !== "model" && (
          <div className="landing-plate-picture landing-plate-plan">
            <Image src="/landing/courtyard-plan1.png" alt="Ground-floor drawing of Courtyard House with furnishings, paths, and outdoor planting" fill loading="eager"
              sizes={view === "compare" ? "(max-width: 690px) 44vw, 312px" : "(max-width: 690px) 90vw, 624px"} />
          </div>
        )}
        {view !== "plan" && (
          <div className="landing-plate-picture landing-plate-model">
            <Image src="/landing/courtyard-model1.png" alt="Courtyard House in 3D, showing the garden, glazing, and flat roof" fill loading="eager"
              sizes={view === "compare" ? "(max-width: 690px) 44vw, 312px" : "(max-width: 690px) 90vw, 624px"} fetchPriority="high" />
          </div>
        )}
      </div>
    </figure>
  );
}
