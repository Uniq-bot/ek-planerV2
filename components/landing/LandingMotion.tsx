"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";

export function LandingMotion({ children }: { children: ReactNode }) {
  const pageRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      if (!window.location.hash && page.scrollTop < 30) {
        const intro = gsap.timeline({ defaults: { ease: "power2.out" } })
          .from(page.querySelector(".landing-preview"), {
            opacity: 0.55, y: 14, duration: 0.62, clearProps: "opacity,transform",
          })
          .from(page.querySelectorAll("[data-landing-motion-intro] > *"), {
            opacity: 0.45, y: 12, duration: 0.52, stagger: 0.065, clearProps: "opacity,transform",
          }, 0.13);
        const stroke = page.querySelector("[data-landing-line-stroke]");
        if (stroke) {
          intro.fromTo(stroke, { strokeDasharray: "1 1", strokeDashoffset: 1 }, {
            strokeDashoffset: 0, duration: 0.72, ease: "power2.inOut", clearProps: "strokeDasharray,strokeDashoffset",
          }, 0.23);
        }
      }

      if (!("IntersectionObserver" in window)) return;
      const reveals = new Set<gsap.core.Tween>();
      const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          reveals.add(gsap.from(entry.target, {
            y: 10, duration: 0.46, ease: "power2.out", clearProps: "transform",
          }));
        }
      }, { root: page, threshold: 0.16 });

      const pageBottom = page.getBoundingClientRect().bottom;
      page.querySelectorAll("[data-landing-reveal]").forEach((section) => {
        if (section.getBoundingClientRect().top >= pageBottom) observer.observe(section);
      });

      return () => {
        observer.disconnect();
        reveals.forEach((tween) => tween.revert());
      };
    });

    return () => media.revert();
  }, []);

  return <div ref={pageRef} className="landing-page">{children}</div>;
}
