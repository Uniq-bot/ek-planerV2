"use client";

import type { RefObject } from "react";

export function CompassOverlay({
  roseRef,
  className = "",
  onClick,
}: {
  roseRef?: RefObject<HTMLDivElement | null>;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      className={`pointer-events-none h-[76px] w-[76px] rounded-full border border-slate-300 bg-white/95 p-1.5 shadow-md backdrop-blur ${className}`}
    >
      {onClick && (
        <button
          type="button"
          onClick={onClick}
          aria-label="Reset 3D view to the North-facing default direction"
          title="Reset view to North"
          className="pointer-events-auto absolute inset-0 z-10 cursor-pointer rounded-full hover:bg-sky-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
        />
      )}
      <div
        role={onClick ? undefined : "img"}
        aria-label={onClick ? undefined : "Compass showing north, east, south, and west"}
        title={onClick ? undefined : "Compass · North, East, South, West"}
        className="pointer-events-none relative h-full w-full rounded-full border border-slate-200 bg-slate-50 shadow-inner"
      >
        <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
          <circle cx="50" cy="50" r="46" fill="none" stroke="#CBD5E1" strokeWidth="1" />
          {Array.from({ length: 36 }, (_, index) => {
            const major = index % 3 === 0;
            return (
              <line
                key={index}
                x1="50"
                y1={major ? "7" : "9"}
                x2="50"
                y2={major ? "14" : "12"}
                stroke={major ? "#64748B" : "#CBD5E1"}
                strokeWidth={major ? "1.5" : "1"}
                transform={`rotate(${index * 10} 50 50)`}
              />
            );
          })}
        </svg>
        <div
          ref={roseRef}
          className="absolute inset-[9px] origin-center transition-transform duration-100"
        >
          <span className="absolute left-1/2 top-0 -translate-x-1/2 text-[10px] font-extrabold leading-none text-rose-700">N</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2 text-[8px] font-bold leading-none text-slate-500">E</span>
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[10px] font-extrabold leading-none text-slate-600">S</span>
          <span className="absolute left-0 top-1/2 -translate-y-1/2 text-[8px] font-bold leading-none text-slate-500">W</span>
          <svg aria-hidden="true" viewBox="0 0 36 36" className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2">
            <path d="M18 2 24 18 18 15 12 18Z" fill="#E11D48" />
            <path d="m18 34 6-16-6 3-6-3Z" fill="#64748B" />
            <circle cx="18" cy="18" r="2.4" fill="white" stroke="#475569" strokeWidth="1" />
          </svg>
        </div>
      </div>
    </div>
  );
}
