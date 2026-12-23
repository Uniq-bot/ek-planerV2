jest.mock("nanoid", () => ({ nanoid: () => "exterior-id" }));

import { createDrawnExterior, createExteriorObject } from "./exteriorFactory";
import { exteriorBoxPoints, exteriorWorldOutline, exteriorBaseElevation, terraceHasRailing, terracePlacementElevation } from "./exterior";
import { PlanObjectSchema } from "@/lib/validation/projectSchema";
import { DEFAULT_LAYERS, DEFAULT_PROJECT_SETTINGS, type ProjectFloor } from "@/types/project";
import type { RoofObject, TerraceObject, WallObject } from "@/types/objects";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import { createAddObjectsCommand, createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { saveProjectToLocalStorage, loadProjectFromLocalStorage } from "@/lib/storage/localProjectStorage";

const ground: ProjectFloor = { id:"ground", name:"Ground", elevationMm:0, floorToFloorHeightMm:3000, defaultCeilingHeightMm:2800, slabThicknessMm:150, ceilingThicknessMm:150, slabInsetMm:0 };
const upper: ProjectFloor = { ...ground, id:"upper",name:"Upper",elevationMm:3000,parentFloorId:"ground" };
const points=exteriorBoxPoints({x:0,y:0},{x:6000,y:4000});
const makeRoof=()=>createExteriorObject("roof",points,"ground") as RoofObject;
const makeTerrace=()=>createExteriorObject("terrace",points,"ground") as TerraceObject;
const wall:WallObject={id:"wall",type:"wall",name:"Upper wall",x:3000,y:0,width:6000,depth:200,height:3000,elevationMm:0,rotation:0,floorId:"upper",layerId:"walls",visible:true,locked:false,material:"concrete"};

test("outline survives resizing, rotation and mirroring with its actual footprint",()=>{
  const roof=makeRoof(); expect(exteriorWorldOutline(roof)).toEqual(points);
  const outline=exteriorWorldOutline({...roof,width:12000,depth:8000,rotation:90,flippedX:true});
  expect(outline[0].x).toBeCloseTo(7000); expect(outline[0].y).toBeCloseTo(8000);
  expect(()=>createExteriorObject("roof",[{x:0,y:0},{x:4000,y:4000},{x:4000,y:0},{x:0,y:4000}],"ground")).toThrow();
});

test.each(["flat-concrete", "timber-deck", "pergola"] as const)(
  "%s seats its underside on the wall or fallback ceiling regardless of thickness",
  (roofStyle) => {
    for (const height of [80, 150, 240]) {
      const roof = { ...makeRoof(), roofStyle, height };
      expect(exteriorBaseElevation(roof, [wall], [ground, upper], "ground") - height).toBe(6000);
      expect(exteriorBaseElevation(roof, [], [ground], "ground") - height).toBe(2800);
      const manual = { ...roof, autoElevation: false, elevationMm: 3100 };
      expect(exteriorBaseElevation(manual, [wall], [ground, upper], "ground")).toBe(3100);
    }
  }
);

test("a zero-pitch roof lands on a raised wall at a recessed edge", () => {
  const outline = [{x:0,y:0}, {x:6000,y:0}, {x:6000,y:3000},
    {x:3000,y:3000}, {x:3000,y:4000}, {x:0,y:4000}];
  const roof = { ...createExteriorObject("roof", outline, "ground"), pitchDeg: 0 } as RoofObject;
  const recessed = { ...wall, x:4500, y:3000, width:3000, elevationMm:100 };
  expect(exteriorBaseElevation(roof, [recessed], [ground, upper], "ground") - roof.height).toBe(6100);
});

test("auto roof follows the top storey and manual eave height uses its host level",()=>{
  const roof=makeRoof();
  expect(exteriorBaseElevation(roof,[wall],[ground,upper],"ground")).toBe(6000);
  expect(exteriorBaseElevation({...roof,autoElevation:false,elevationMm:3200},[wall],[ground,upper],"ground")).toBe(3200);
  const scene=deriveSceneModel({objects:[wall,roof],layers:DEFAULT_LAYERS,floors:[ground,upper],activeFloorId:"ground"});
  expect(scene.exteriors[0].baseElevationMm).toBe(6000);
  expect(scene.bounds.maxY).toBeGreaterThan(7);
  expect(deriveSceneModel({objects:[roof],layers:DEFAULT_LAYERS,floors:[ground,upper],activeFloorId:"ground",visibleFloorIds:["upper"]}).exteriors).toEqual([]);
});


test("auto roof uses a stable host floor with no walls and ignores a remote taller wall", () => {
  const roof = makeRoof();
  expect(exteriorBaseElevation(roof, [], [ground, upper], "ground")).toBe(2800);
  expect(exteriorBaseElevation(roof, [], [ground, upper], "upper")).toBe(2800);
  const remoteWall = { ...wall, id: "remote", y: 20000, height: 9000 };
  expect(exteriorBaseElevation(roof, [remoteWall], [ground, upper], "upper")).toBe(2800);
  expect(exteriorBaseElevation(roof, [wall, remoteWall], [ground, upper], "ground")).toBe(6000);
  expect(exteriorBaseElevation(roof, [{ ...wall, height: 3400 }], [ground, upper], "upper")).toBe(6400);
  expect(exteriorBaseElevation({ ...roof, floorId: undefined }, [], [ground, upper], "upper")).toBe(2800);
});

test("placing an object uses the highest visible terrace surface, including rotated outlines", () => {
  const terrace = { ...makeTerrace(), elevationMm: 1200, rotation: 90 };
  const shallow = { ...terrace, elevationMm: 600 };
  const hidden = { ...terrace, elevationMm: 3000, visible: false };
  expect(terracePlacementElevation({ x: 3000, y: 4700 }, [shallow, terrace, hidden])).toBe(1200);
  expect(terracePlacementElevation({ x: 5500, y: 2000 }, [terrace])).toBeUndefined();
  expect(terracePlacementElevation({ x: 3000, y: 2000 }, [{ ...terrace, elevationMm: -200 }])).toBe(-200);
});

test("railing threshold, explicit balcony and no-railing settings are respected",()=>{
  const terrace=makeTerrace();
  expect(terraceHasRailing(terrace,0)).toBe(false);
  expect(terraceHasRailing({...terrace,elevationMm:450},0)).toBe(true);
  expect(terraceHasRailing(terrace,3000)).toBe(true);
  expect(terraceHasRailing({...terrace,surfaceType:"balcony"},0)).toBe(true);
  expect(terraceHasRailing({...terrace,railingStyle:"none"},3000)).toBe(false);
});

test("schema preserves exterior settings and rejects invalid outlines",()=>{
  const roof={...makeRoof(),roofStyle:"shed",finish:"metal",pitchDeg:36,overhangMm:450,color:"#455566",edgeColor:"#222222"};
  const terrace={...makeTerrace(),floorTextureId:"deck",railingStyle:"wood",railingEdges:[true,false,true,false]};
  expect(PlanObjectSchema.parse(roof)).toEqual(roof);
  expect(PlanObjectSchema.parse(terrace)).toEqual(terrace);
  expect(PlanObjectSchema.safeParse({...roof,outline:[{x:0,y:0},{x:0,y:0},{x:0,y:0}]}).success).toBe(false);
  expect(PlanObjectSchema.safeParse({...terrace,railingEdges:[]}).success).toBe(false);
});

test("creation, property edits and outline edits undo/redo and survive browser save/reload",()=>{
  const base=useProjectStore.getState().project;
  useProjectStore.setState({project:{...base,settings:DEFAULT_PROJECT_SETTINGS,floors:[ground,upper],activeFloorId:"ground",layers:DEFAULT_LAYERS,objects:[]}});
  useHistoryStore.getState().clearHistory();
  const roof=makeRoof();
  useHistoryStore.getState().executeCommand(createAddObjectsCommand([roof]));
  useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{id:roof.id,before:{pitchDeg:roof.pitchDeg,outline:roof.outline},after:{pitchDeg:42,outline:[{x:-.5,y:-.5},{x:.5,y:-.5},{x:0,y:.5}]}}]));
  expect((useProjectStore.getState().project.objects[0] as RoofObject).pitchDeg).toBe(42);
  useHistoryStore.getState().undo();expect(useProjectStore.getState().project.objects[0]).toEqual(roof);
  useHistoryStore.getState().redo();expect((useProjectStore.getState().project.objects[0] as RoofObject).outline).toHaveLength(3);
  const values=new Map<string,string>();
  Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{setItem:(k:string,v:string)=>values.set(k,v),getItem:(k:string)=>values.get(k)??null}}});
  try {
    const project=useProjectStore.getState().project;
    saveProjectToLocalStorage(project);expect(loadProjectFromLocalStorage()?.objects).toEqual(project.objects);
  } finally { Reflect.deleteProperty(globalThis,"window"); }
});

test("free slab tools preserve an extended footprint and chosen floor elevation", () => {
  const outline = [{x: -800,y: 0}, {x: 6800,y: 0}, {x: 6800,y: 1400}, {x: 6000,y: 1400}, {x: 6000,y: 4000}, {x: -800,y: 4000}];
  const slab = createDrawnExterior("slab-pen", outline, upper) as TerraceObject;
  expect(slab).toMatchObject({ type: "terrace", surfaceType: "slab", name: "Slab", floorId: upper.id, elevationMm: 0, height: 150, railingStyle: "none" });
  expect(exteriorWorldOutline(slab)).toEqual(outline);
  expect(PlanObjectSchema.parse(slab)).toEqual(slab);
  expect(terraceHasRailing({...slab, railingStyle: "glass"}, upper.elevationMm)).toBe(false);
  expect(terracePlacementElevation({x: 0,y: 1000}, [{...slab, elevationMm: 2700}])).toBeUndefined();
  const scene = deriveSceneModel({objects:[wall,slab],layers:DEFAULT_LAYERS,floors:[ground,upper],activeFloorId:"upper"});
  expect(scene.exteriors[0].baseElevationMm).toBe(3000);
  expect(exteriorWorldOutline(scene.exteriors[0].object)).toEqual(outline);
  const rect = createDrawnExterior("slab-box", points, ground) as TerraceObject;
  expect(exteriorWorldOutline(rect)).toEqual(points);
  expect(exteriorBaseElevation({...rect, elevationMm: 2950}, [], [ground, upper], "upper")).toBe(2950);
  expect(exteriorBaseElevation({...rect, elevationMm: 2950}, [], [ground, upper], "ground") - rect.height).toBe(ground.defaultCeilingHeightMm);
});

test("an independent slab rejects a self-crossing outline and leaves roof and terrace defaults intact", () => {
  expect(() => createDrawnExterior("slab-pen", [{x:0,y:0},{x:4000,y:4000},{x:4000,y:0},{x:0,y:4000}],ground)).toThrow();
  expect(createDrawnExterior("terrace-box",points,ground)).toMatchObject({type:"terrace",surfaceType:"auto",railingStyle:"glass"});
  expect(createDrawnExterior("roof-box",points,ground)).toMatchObject({type:"roof",roofStyle:"hip"});
});
