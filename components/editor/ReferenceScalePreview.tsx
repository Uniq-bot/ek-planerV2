import { referenceDistance } from "@/lib/measurements/referenceScale";
import { formatLength } from "@/lib/measurements/units";
import type { Point2D } from "@/types/objects";
import type { MeasurementUnit } from "@/types/project";

const widthMarks = [{ x: 0, y: 0.9 }, { x: 1, y: 0.9 }];
const percent = (n: number) => `${n * 100}%`;

export function ReferenceScalePreview({
  image, points, outline, widthMm, unit, onPick, onMoveCorner, anchors, previewOnly,
}: {
  image: { dataUrl: string; aspectRatio: number };
  points: Point2D[] | null;
  outline: boolean;
  widthMm: number | null;
  unit: MeasurementUnit;
  onPick: (point: Point2D) => void;
  onMoveCorner: (index: number, point: Point2D) => void;
  anchors?: Point2D[];
  previewOnly: boolean;
}) {
  const marks = points ?? widthMarks;
  const closed = outline && marks.length >= 3;
  return (
    <div className="flex justify-center rounded-lg border border-slate-200 bg-slate-100 p-3">
      <svg
        role="img"
        aria-label="Plan scale preview"
        className={`block w-full select-none overflow-visible bg-white shadow-sm ${points ? "cursor-crosshair" : ""}`}
        style={{ aspectRatio: image.aspectRatio, maxWidth: `${image.aspectRatio * 36}dvh` }}
        onClick={(event) => {
          if (!points) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const x = (event.clientX - rect.left) / rect.width;
          const y = (event.clientY - rect.top) / rect.height;
          if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onPick({ x, y });
        }}
      >
        <image href={image.dataUrl} width="100%" height="100%" preserveAspectRatio="none" />
        {anchors?.map((point, index) => {
          const next = anchors[(index + 1) % anchors.length];
          return (
            <line key={index} x1={percent(point.x)} y1={percent(point.y)}
              x2={percent(next.x)} y2={percent(next.y)} stroke="#2563eb" strokeDasharray="5 4" />
          );
        })}
        {closed && (
          <svg viewBox="0 0 1 1" preserveAspectRatio="none">
            <polygon points={marks.map(({ x, y }) => `${x},${y}`).join(" ")} fill="#2563eb" fillOpacity="0.1" />
          </svg>
        )}
        {marks.map((a, index) => {
          const b = marks[index + 1] ?? (closed ? marks[0] : null);
          if (!b) return null;
          const distance = points && widthMm && referenceDistance(widthMm, image.aspectRatio, [a, b]);
          return (
            <g key={index}>
              <line x1={percent(a.x)} y1={percent(a.y)} x2={percent(b.x)} y2={percent(b.y)}
                stroke="#2563eb" strokeWidth={2.5} />
              {distance && (
                <text x={percent((a.x + b.x) / 2)} y={percent((a.y + b.y) / 2)}
                  textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight="600"
                  fill="#1d4ed8" stroke="white" strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">
                  {previewOnly ? "≈ " : ""}{formatLength(distance, unit)}
                </text>
              )}
            </g>
          );
        })}
        {anchors?.map((point, index) => (
          <circle key={index} cx={percent(point.x)} cy={percent(point.y)} r="5"
            fill="white" stroke="#2563eb" strokeWidth={2} className="cursor-pointer hover:fill-blue-200"
            onClick={(event) => { event.stopPropagation(); onPick(point); }} />
        ))}
        {marks.map((point, index) => (
          <circle key={index} cx={percent(point.x)} cy={percent(point.y)} r="5"
            fill="#2563eb" stroke="white" strokeWidth={2}
            className={outline ? "touch-none cursor-grab active:cursor-grabbing" : "pointer-events-none"}
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={(event) => {
              const circle = event.currentTarget;
              if (!circle.hasPointerCapture(event.pointerId) || !circle.ownerSVGElement) return;
              const rect = circle.ownerSVGElement.getBoundingClientRect();
              onMoveCorner(index, {
                x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
                y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
              });
            }} />
        ))}
      </svg>
    </div>
  );
}
