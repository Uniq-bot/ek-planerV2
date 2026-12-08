import type { StructureObject } from "@/types/objects";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { deriveSceneModel } from "./sceneModel";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";

jest.mock("nanoid", () => ({ nanoid: () => "column-test" }));
test("uses real-size UVs for the sides and top of both column shapes", () => {
  // Jest 29 can't load this version of Three's ESM via its CommonJS shim.
  const { outputText } = ts.transpileModule(readFileSync("lib/3d/columnGeometry.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const actual = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `
    ${outputText}
    function maxUv(geometry, groupIndex) {
      const { start, count } = geometry.groups[groupIndex];
      const uv = geometry.getAttribute("uv");
      const indices = geometry.getIndex();
      return Array.from({ length: count }, (_, i) => indices.getX(start + i)).reduce(
        ([u, v], i) => [Math.max(u, uv.getX(i)), Math.max(v, uv.getY(i))], [0, 0]
      );
    }
    console.log(JSON.stringify([false, true].map(round => {
      const geometry = createColumnGeometry(0.4, 2.7, 0.3, round);
      const faces = [maxUv(geometry, 0), maxUv(geometry, round ? 1 : 2)];
      geometry.dispose();
      return faces.flat();
    })));
  `], { encoding: "utf8" })) as number[][];
  const expected = [[0.3, 2.7, 0.4, 0.3], [Math.PI * 0.3, 2.7, 0.3, 0.3]];
  expected.forEach((faces, i) => faces.forEach((uv, j) => expect(actual[i][j]).toBeCloseTo(uv)));
});

test("keeps an editable column finish through project JSON and in the 3D scene", () => {
  const project = createBlankProject();
  const column: StructureObject = {
    type: "column", id: "pillar", name: "Pillar", floorId: project.activeFloorId, layerId: "walls",
    x: 1200, y: 500, width: 400, depth: 300, height: 2700, rotation: 15, elevationMm: 0,
    visible: true, locked: false, material: "concrete", columnShape: "round",
    columnFinish: { materialId: "finish", textureAssetId: "brick-wall-09", scaleX: 2, scaleY: 1, roughness: 0.8, materialType: "brick" },
  };
  project.objects = [column, { ...column, id: "legacy", columnFinish: undefined }];
  const saved = ProjectDataSchema.parse(JSON.parse(JSON.stringify(project)));
  expect(saved.objects[0]).toMatchObject({ columnFinish: column.columnFinish });
  const scene = deriveSceneModel(saved);
  expect(scene.structures[0]).toMatchObject({
    columnFinish: column.columnFinish, columnShape: "round", material: "concrete",
    widthMm: 400, depthMm: 300, heightMm: 2700,
  });
  expect(scene.structures[1].columnFinish).toBeUndefined();
});
