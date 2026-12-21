import type { ToolId } from "@/types/tools";
import type { Point2D } from "@/types/objects";

export function startsCanvasPan(event: Pick<MouseEvent, "button" | "ctrlKey" | "altKey">, editor: {
  activeTool: ToolId;
  isSpacePressed: boolean;
  isCtrlPressed: boolean;
}) {
  return event.button === 2 || event.button === 1 ||
    (event.button === 0 && (editor.activeTool === "pan" || editor.isSpacePressed ||
      editor.isCtrlPressed || (event.ctrlKey && !event.altKey)));
}

// A right click still stops the current drawing. Once the drag threshold
// is crossed, even returning to the starting point must preserve the draft.
export function trackCanvasPan(
  start: MouseEvent,
  pan: Point2D,
  move: (next: Point2D) => void,
  finish: (rightClick: boolean) => void,
) {
  const mask = [1, 4, 2][start.button];
  let dragged = false;
  const onMove = (event: MouseEvent) => {
    if (!(event.buttons & mask)) return stop();
    event.stopPropagation();
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    if (!dragged && start.button === 2 && Math.hypot(dx, dy) < 3) return;
    dragged = true;
    move({ x: pan.x + dx, y: pan.y + dy });
  };
  const onUp = (event: MouseEvent) => {
    if (event.button !== start.button) return;
    event.stopPropagation();
    stop(event.button === 2 && !dragged);
  };
  const cancel = () => stop();
  function stop(rightClick = false) {
    window.removeEventListener("mousemove", onMove, true);
    window.removeEventListener("mouseup", onUp, true);
    window.removeEventListener("blur", cancel);
    finish(rightClick);
  }
  window.addEventListener("mousemove", onMove, true);
  window.addEventListener("mouseup", onUp, true);
  window.addEventListener("blur", cancel);
  return cancel;
}
