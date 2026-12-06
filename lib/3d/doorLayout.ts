/** Display dimensions in metres. The saved dimensions describe the rough opening, not the leaf. */
export function doorLayout(width: number, height: number, leaves = 1, transom = false) {
  const jamb = Math.min(0.055, width * 0.15, height * 0.12);
  const clearance = Math.min(0.003, width * 0.01, height * 0.01);
  const bottom = clearance;
  const top = height - jamb - clearance;
  const insideWidth = width - jamb * 2;
  const left = -insideWidth / 2 + clearance;
  const right = insideWidth / 2 - clearance;
  const leafTop = transom ? Math.min(top, height * 0.72) : top;
  const leafHeight = leafTop - bottom;
  const leafWidth = (right - left - (leaves - 1) * clearance) / leaves;
  return {
    jamb, clearance, bottom, top, insideWidth, left, right, leafHeight, leafTop, leafWidth,
    leafCenterY: bottom + leafHeight / 2,
  };
}

/** Two leaves run on separate tracks. Opening stacks one behind the other,
 * rather than sending either pane through the wall beside the frame. */
export function slidingDoorPanels(door: ReturnType<typeof doorLayout>, open: boolean) {
  const span = door.right - door.left;
  const width = span / 2 + Math.min(0.018, span * 0.04);
  const fixedX = door.left + width / 2;
  return {
    width,
    fixedX,
    movingX: open ? fixedX : door.right - width / 2,
  };
}
