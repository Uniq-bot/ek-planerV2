import { dragWorldPoint, edgeDragPanDelta } from "./edgeDragPan";

const viewport = { width: 1000, height: 800 };

test("the bottom and right edges reveal more space in the direction of travel", () => {
  const bottom = edgeDragPanDelta({ x: 500, y: 799 }, viewport, 16);
  const right = edgeDragPanDelta({ x: 1000, y: 400 }, viewport, 16);
  expect(bottom.x).toBe(0);
  expect(bottom.y).toBeLessThan(0);
  expect(right.x).toBeLessThan(0);
  expect(right.y).toBe(0);
  expect(edgeDragPanDelta({ x: 500, y: 2 }, viewport, 16).y).toBeGreaterThan(0);
});

test("edge pan is eased, idle in the middle and stops beyond the editor", () => {
  expect(edgeDragPanDelta({ x: 500, y: 400 }, viewport, 16)).toEqual({ x: 0, y: 0 });
  expect(edgeDragPanDelta({ x: 500, y: 830 }, viewport, 16)).toEqual({ x: 0, y: 0 });
  expect(Math.abs(edgeDragPanDelta({ x: 500, y: 775 }, viewport, 16).y)).toBeLessThan(
    Math.abs(edgeDragPanDelta({ x: 500, y: 795 }, viewport, 16).y),
  );
  expect(edgeDragPanDelta({ x: 500, y: 799 }, viewport, 300)).toEqual(edgeDragPanDelta({ x: 500, y: 799 }, viewport, 32));
});

test("the object stays under the same screen-space grab point as the viewport pans", () => {
  const pointer = { x: 400, y: 798 }, grab = { x: -25, y: 15 }, zoomScale = 0.125;
  const before = { x: 80, y: 300 }, after = { ...before, y: before.y - 40 };
  const a = dragWorldPoint(pointer, before, zoomScale, grab);
  const b = dragWorldPoint(pointer, after, zoomScale, grab);
  expect(b.y - a.y).toBe(320);
  expect((b.y - grab.y) * zoomScale + after.y).toBe(pointer.y);
  expect(b.x).toBe(a.x);
});
