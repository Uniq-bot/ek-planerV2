import type { MeasurementUnit } from "@/types/project";
import {
  formatLength,
  formatRulerLabel,
  getRulerStepMm,
} from "@/lib/measurements/units";
import { getEffectiveScale } from "@/lib/geometry/viewport";

export interface RulerRenderOptions {
  canvas: HTMLCanvasElement;
  orientation: "horizontal" | "vertical";
  panPx: number;
  zoom: number;
  unit: MeasurementUnit;
}

export function renderRulerCanvas({
  canvas,
  orientation,
  panPx,
  zoom,
  unit,
}: RulerRenderOptions): void {
  const surface = prepareCanvas(canvas);
  if (!surface) return;
  const { ctx, cssWidth, cssHeight } = surface;

  // Background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const scale = getEffectiveScale(zoom);
  const { majorStepMm, minorDivisions } = getRulerStepMm(scale, unit);
  const minorStepMm = majorStepMm / minorDivisions;

  const spanPx = orientation === "horizontal" ? cssWidth : cssHeight;
  const minWorldMm = (0 - panPx) / scale;
  const maxWorldMm = (spanPx - panPx) / scale;

  const firstMinorIdx = Math.floor(minWorldMm / minorStepMm) - 1;
  const lastMinorIdx = Math.ceil(maxWorldMm / minorStepMm) + 1;

  ctx.font = "500 10px ui-sans-serif, system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "top";

  for (let i = firstMinorIdx; i <= lastMinorIdx; i++) {
    const worldMm = i * minorStepMm;
    const screenPos = worldMm * scale + panPx;
    if (screenPos < -2 || screenPos > spanPx + 2) continue;

    const isMajor = Math.abs(i % minorDivisions) === 0;
    const isOrigin = Math.abs(worldMm) < 1e-3;
    const alignedPos = Math.round(screenPos) + 0.5;

    ctx.strokeStyle = isOrigin
      ? "#2563EB"
      : isMajor
      ? "#94A3B8"
      : "#CBD5E1";
    ctx.lineWidth = isOrigin ? 1.5 : 1;

    if (orientation === "horizontal") {
      const tickTop = isOrigin ? 0 : isMajor ? cssHeight - 10 : cssHeight - 5;
      ctx.beginPath();
      ctx.moveTo(alignedPos, tickTop);
      ctx.lineTo(alignedPos, cssHeight);
      ctx.stroke();

      if (isMajor) {
        const label = formatRulerLabel(worldMm, unit);
        ctx.fillStyle = isOrigin ? "#1D4ED8" : "#64748B";
        ctx.fillText(label, alignedPos + 3, 3);
      }
    } else {
      const tickLeft = isOrigin ? 0 : isMajor ? cssWidth - 10 : cssWidth - 5;
      ctx.beginPath();
      ctx.moveTo(tickLeft, alignedPos);
      ctx.lineTo(cssWidth, alignedPos);
      ctx.stroke();

      if (isMajor) {
        const label = formatRulerLabel(worldMm, unit);
        ctx.save();
        ctx.translate(3, alignedPos - 3);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = isOrigin ? "#1D4ED8" : "#64748B";
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
    }
  }

  // Border hairline separating ruler from canvas
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (orientation === "horizontal") {
    ctx.moveTo(0, cssHeight - 0.5);
    ctx.lineTo(cssWidth, cssHeight - 0.5);
  } else {
    ctx.moveTo(cssWidth - 0.5, 0);
    ctx.lineTo(cssWidth - 0.5, cssHeight);
  }
  ctx.stroke();

  ctx.restore();
}

function prepareCanvas(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  if (cssWidth <= 0 || cssHeight <= 0) return;

  const targetW = Math.round(cssWidth * dpr);
  const targetH = Math.round(cssHeight * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  return { ctx, cssWidth, cssHeight };
}

export function renderRulerCursor({
  canvas, orientation, panPx, zoom, unit, cursorMm,
}: RulerRenderOptions & { cursorMm: number | null }) {
  const surface = prepareCanvas(canvas);
  if (!surface) return;
  const { ctx, cssWidth, cssHeight } = surface;
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  ctx.textBaseline = "top";
  const scale = getEffectiveScale(zoom);
  const spanPx = orientation === "horizontal" ? cssWidth : cssHeight;

  // Cursor highlight indicator on ruler
  if (cursorMm !== null) {
    const cursorPos = cursorMm * scale + panPx;
    if (cursorPos >= 0 && cursorPos <= spanPx) {
      const alignedCursor = Math.round(cursorPos) + 0.5;
      ctx.strokeStyle = "#2563EB";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (orientation === "horizontal") {
        ctx.moveTo(alignedCursor, 0);
        ctx.lineTo(alignedCursor, cssHeight);
      } else {
        ctx.moveTo(0, alignedCursor);
        ctx.lineTo(cssWidth, alignedCursor);
      }
      ctx.stroke();

      // Compact cursor value pill
      const badgeText = formatLength(cursorMm, unit, { compact: true });
      ctx.font = "600 9.5px ui-monospace, SFMono-Regular, monospace";
      if (orientation === "horizontal") {
        const textWidth = ctx.measureText(badgeText).width + 8;
        const bx = Math.min(Math.max(2, cursorPos + 3), cssWidth - textWidth - 2);
        ctx.fillStyle = "#2563EB";
        ctx.beginPath();
        ctx.roundRect(bx, cssHeight - 15, textWidth, 13, 3);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(badgeText, bx + 4, cssHeight - 13);
      } else {
        const textWidth = ctx.measureText(badgeText).width + 8;
        const by = Math.min(Math.max(textWidth + 2, cursorPos - 3), cssHeight - 2);
        ctx.save();
        ctx.translate(2, by);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = "#2563EB";
        ctx.beginPath();
        ctx.roundRect(0, 0, textWidth, 13, 3);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(badgeText, 4, 2);
        ctx.restore();
      }
    }
  }

  ctx.restore();
}
