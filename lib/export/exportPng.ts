import type Konva from "konva";

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "ek-planner-floorplan"
  );
}

export function exportStageAsPng(stage: Konva.Stage, projectName: string): void {
  const dataUrl = stage.toDataURL({
    pixelRatio: 2,
    mimeType: "image/png",
  });
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `${sanitizeFilename(projectName)}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
