jest.mock("nanoid", () => ({ nanoid: () => "viewport-test" }));

import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { createRoomWithWalls } from "./objectFactory";
import { screenToWorld, worldToScreen } from "./viewport";

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
  useProjectStore.setState({ project: createBlankProject("Viewport test") });
});

test("fit frames only visible objects on the current floor, ignoring hidden layers", () => {
  const project = useProjectStore.getState().project;
  const room = createRoomWithWalls({ x: 0, y: 0 }, { x: 4000, y: 3000 }, project.settings)[0];
  const remote = { ...room, id: "remote", x: 500000, floorId: "upstairs" };
  const hidden = { ...room, id: "hidden", x: -500000, layerId: "hidden" };
  const invisible = { ...room, id: "invisible", x: 900000, visible: false };
  useProjectStore.setState({ project: { ...project, objects: [room, remote, hidden, invisible], layers: [...project.layers,
    { id: "hidden", name: "Hidden", order: 10, locked: false, visible: false }] } });
  const editor = useEditorStore.getState();
  editor.setViewportSize(900, 600);
  editor.fitToScreen();
  const view = useEditorStore.getState();
  expect(worldToScreen({ x: room.x, y: room.y }, view.pan, view.zoom)).toEqual({ x: 450, y: 300 });
  expect(view.zoom).toBeGreaterThan(1);
  expect(worldToScreen({ x: 0, y: 0 }, view.pan, view.zoom).x).toBeGreaterThanOrEqual(72);
});

test("visible reference images remain included in fit bounds", () => {
  const project = useProjectStore.getState().project;
  useProjectStore.setState({ project: { ...project, objects: [], referenceImage: {
    dataUrl: "data:image/png;base64,", x: 20000, y: 10000, widthMm: 10000, aspectRatio: 2, opacity: 0.5, visible: true,
  } } });
  useEditorStore.getState().setViewportSize(900, 600);
  useEditorStore.getState().fitToScreen();
  const view = useEditorStore.getState();
  expect(worldToScreen({ x: 25000, y: 12500 }, view.pan, view.zoom)).toEqual({ x: 450, y: 300 });
  expect(view.zoom).toBeCloseTo(0.756);
});

test("opening and closing panels preserves the world point at the viewport center", () => {
  const editor = useEditorStore.getState();
  editor.setViewportSize(1000, 700);
  editor.setZoomAndPan(0.7, { x: 135, y: -80 });
  const before = screenToWorld({ x: 500, y: 350 }, useEditorStore.getState().pan, 0.7);
  editor.setViewportSize(760, 650);
  expect(screenToWorld({ x: 380, y: 325 }, useEditorStore.getState().pan, 0.7)).toEqual(before);
  editor.setViewportSize(1000, 700);
  expect(useEditorStore.getState().pan).toEqual({ x: 135, y: -80 });
});

test("keyboard tools reveal the correct collection; changing collections exits placement", () => {
  const editor = useEditorStore.getState();
  editor.setActiveTool("furniture-asset");
  expect(useEditorStore.getState().toolPanel).toBe("furnish");
  editor.setActiveTool("linear-dimension");
  expect(useEditorStore.getState().toolPanel).toBe("annotate");
  editor.setActiveTool("room");
  expect(useEditorStore.getState().toolPanel).toBe("build");
  editor.setToolPanel("furnish");
  expect(useEditorStore.getState().activeTool).toBe("select");
});

test("the editor starts in 3D and can switch to the same plan in 2D and back", () => {
  const project = useProjectStore.getState().project;
  expect(useEditorStore.getState().workspaceMode).toBe("3d");
  useEditorStore.getState().setWorkspaceMode("2d");
  expect(useEditorStore.getState().workspaceMode).toBe("2d");
  useEditorStore.getState().setWorkspaceMode("3d");
  expect(useEditorStore.getState().workspaceMode).toBe("3d");
  expect(useProjectStore.getState().project).toBe(project);
});
