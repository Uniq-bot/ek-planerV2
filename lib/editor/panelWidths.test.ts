import { resolvePanelWidths } from "./panelWidths";

const open = { left: true, right: true };
test("retains existing default panel widths and changes either side independently", () => {
  const defaults = resolvePanelWidths(1280, { left: null, right: null }, open).widths;
  expect(defaults).toEqual({ left: 256, right: 288 });
  expect(resolvePanelWidths(1280, { left: 306, right: null }, open).widths).toEqual({ left: 306, right: 288 });
  expect(resolvePanelWidths(1280, { left: null, right: 338 }, open).widths).toEqual({ left: 256, right: 338 });
});
test("limits saved widths on narrow desktops and preserves room for the canvas", () => {
  const requested = { left: 440, right: 500 };
  const { widths, limits } = resolvePanelWidths(1024, requested, open);
  expect(widths).toEqual(limits);
  expect(widths.left + widths.right).toBeLessThanOrEqual(624);
  expect(resolvePanelWidths(1920, requested, open).widths).toEqual(requested);
});
test("collapsed rails have fixed widths; reopening restores the preference", () => {
  const requested = { left: 300, right: 350 };
  expect(resolvePanelWidths(1280, requested, { left: false, right: true }).widths).toEqual({ left: 48, right: 350 });
  expect(resolvePanelWidths(1280, requested, open).widths).toEqual(requested);
});
