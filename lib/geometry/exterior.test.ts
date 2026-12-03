jest.mock("nanoid", () => ({ nanoid: () => "exterior-id" }));

import { createExteriorObject } from "./exteriorFactory";
import { exteriorBoxPoints, exteriorWorldOutline, buildingTopElevation, exteriorBaseElevation, terraceHasRailing } from "./exterior";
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

test("auto roof follows the top storey and manual eave height uses its host level",()=>{
  const roof=makeRoof();
  expect(buildingTopElevation([wall,roof],[ground,upper],"ground")).toBe(6150);
  expect(exteriorBaseElevation(roof,[wall],[ground,upper],"ground")).toBe(6150);
  expect(exteriorBaseElevation({...roof,autoElevation:false,elevationMm:3200},[wall],[ground,upper],"ground")).toBe(3200);
  const scene=deriveSceneModel({objects:[wall,roof],layers:DEFAULT_LAYERS,floors:[ground,upper],activeFloorId:"ground"});
  expect(scene.exteriors[0].baseElevationMm).toBe(6150);
  expect(scene.bounds.maxY).toBeGreaterThan(7);
  expect(deriveSceneModel({objects:[roof],layers:DEFAULT_LAYERS,floors:[ground,upper],activeFloorId:"ground",visibleFloorIds:["upper"]}).exteriors).toEqual([]);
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
