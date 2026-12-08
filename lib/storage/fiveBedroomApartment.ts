import { getElectricalCatalogItem } from "@/lib/electrical/catalog";
import { snapElectricalPoint } from "@/lib/electrical/planning";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { createExteriorObject } from "@/lib/geometry/exteriorFactory";
import { computeOpeningWorldPose, syncWallGeometryFields, wallGeometryFromEndpoints } from "@/lib/geometry/wall";
import type { ElectricalObject, ElectricalVariant, FurnitureObject, OpeningObject, RoomObject, WallObject } from "@/types/objects";
import { createBlankProject } from "./sampleProject";

export const FIVE_BEDROOM_STARTER_NAME = "Five-Bedroom Terrace Apartment";

type Pixel = readonly [number, number];
const SCALE = 46; // Estimated mm per reference pixel; no scale was supplied.
const HEIGHT = 2700;
const xy = ([x, y]: Pixel) => ({ x: (x - 300) * SCALE, y: (y - 150) * SCALE });
const rect = (x1: number, y1: number, x2: number, y2: number): Pixel[] =>
  [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
const oak = "laminate-floor-02";
const tile = "slate-floor-03";
const green = "#526951";
const cream = "#f2eee3";

export function createFiveBedroomApartment() {
  const project = createBlankProject(FIVE_BEDROOM_STARTER_NAME);
  const floorId = project.activeFloorId;
  project.floors[0] = { ...project.floors[0], name: "Apartment", defaultCeilingHeightMm: HEIGHT, slabInsetMm: 0, autoWallLoopFloors: false };
  const walls: WallObject[] = [];
  const { objects } = project;

  function wall(id: string, start: Pixel, end: Pixel, outer = false, color = outer ? green : cream) {
    const name = id.replaceAll("-", " ");
    const result: WallObject = syncWallGeometryFields({
      ...wallGeometryFromEndpoints(xy(start), xy(end)), id, name, floorId, type: "wall",
      layerId: "walls", visible: true, locked: false, elevationMm: 0, height: HEIGHT,
      depth: outer ? 200 : 125, material: "concrete", color,
      wallMaterial: { materialId: id, materialType: "paint", textureAssetId: null, colorTint: color, scaleX: 1, scaleY: 1, roughness: 0.9 },
    });
    walls.push(result);
    objects.push(result);
    return result;
  }

  function opening(id: string, host: WallObject, center: Pixel, lengthPx: number, type: OpeningObject["type"], swing: OpeningObject["doorSwing"] = "left-in") {
    const pos = xy(center);
    const rad = (host.rotation * Math.PI) / 180;
    const offset = (pos.x - host.x) * Math.cos(rad) + (pos.y - host.y) * Math.sin(rad);
    const width = lengthPx * SCALE;
    const pose = computeOpeningWorldPose(host, offset, width);
    const window = type === "window";
    const sillHeight = window ? 780 : 0;
    objects.push({
      id, name: id.replaceAll("-", " "), hostWallId: host.id, floorId, type,
      x: pose.x, y: pose.y, width, depth: host.depth, height: window ? 1550 : 2130,
      elevationMm: sillHeight, rotation: pose.rotation, offsetFromWallCenter: pose.clampedOffset,
      layerId: "openings", visible: true, locked: false, sillHeight, doorSwing: swing,
      styleId: window ? "window-twin-casement" : type === "sliding-door" ? "door-sliding-black-frame" : type === "door" ? "door-framed-model" : undefined,
    } satisfies OpeningObject);
  }

  const perimeter: Pixel[] = [[30,23],[138,23],[138,87],[315,87],[315,32],[442,32],[442,84],[570,84],
    [570,200],[530,200],[530,245],[434,245],[434,286],[347,286],[347,245],[72,245],[72,150],[30,150]];
  const shell = perimeter.map((p, index) => wall(`exterior-${index+1}`,p,perimeter[(index+1)%perimeter.length],true));
  opening("northwest-bedroom-window",shell[0],[101,23],37,"window");
  opening("terrace-west-slider",shell[2],[161,87],34,"sliding-door");
  opening("west-bath-window",shell[2],[218,87],19,"window");
  opening("utility-window",shell[2],[263,87],24,"window");
  opening("central-bath-window",shell[2],[299,87],20,"window");
  opening("terrace-living-slider",shell[3],[315,62],29,"sliding-door");
  opening("living-north-west-window",shell[4],[348,32],34,"window");
  opening("living-north-east-window",shell[4],[414,32],35,"window");
  opening("dining-north-window",shell[6],[481,84],43,"window");
  opening("east-bath-window",shell[7],[570,118],19,"window");
  opening("east-desk-window",shell[7],[570,177],28,"window");
  opening("primary-bedroom-window",shell[10],[484,245],44,"window");
  opening("entry-door",shell[12],[400,286],21,"door","right-in");
  opening("foyer-window",shell[12],[374,286],13,"window");
  opening("den-south-window",shell[14],[270,245],37,"window");
  opening("south-middle-bedroom-window",shell[14],[190,245],34,"window");
  opening("southwest-bedroom-window",shell[14],[106,245],34,"window");
  opening("west-bedroom-window",shell[17],[30,116],30,"window");

  const w = wall;
  const o = opening;
  w("closet-wing", [62,23], [62,87]);
  o("closet-door",w("northwest-closet-divider",[30,53],[62,53]),[46,53],18,"door");
  o("northwest-bedroom-door",w("northwest-bedroom-south",[30,87],[138,87]),[78,87],19,"door","right-in");
  w("west-bedroom-east",[104,87],[104,150]);
  o("west-bedroom-door",w("west-bedroom-south",[30,150],[104,150]),[90,150],19,"door");
  o("southwest-bedroom-door",w("southwest-bedroom-north",[72,180],[149,180]),[87,180],19,"door","right-in");
  w("southwest-bedroom-east",[149,180],[149,245]);
  o("south-middle-bedroom-door",w("south-middle-bedroom-north",[149,180],[220,180]),[199,180],19,"door");
  w("south-middle-bedroom-east",[220,166],[220,245]);
  w("den-north",[220,166],[316,166],false,green);
  o("den-pocket-door",w("den-east",[316,166],[316,245]),[316,190],23,"sliding-door");

  w("west-bath-west",[178,87],[178,150],false,green);
  w("west-bath-utility-divider",[241,87],[241,150]);
  w("utility-east",[282,87],[282,150]);
  o("west-bath-door",w("west-bath-south",[178,150],[241,150]),[201,150],18,"door","right-in");
  o("utility-door",w("utility-south",[241,150],[282,150]),[261,150],18,"door");
  o("central-bath-door",w("central-bath-south",[282,150],[315,150]),[298,150],17,"door");
  w("central-bath-east",[315,87],[315,150],false,green);

  w("foyer-west",[347,160],[347,245],false,green);
  w("pantry-north",[379,177],[434,177]);
  o("pantry-door",w("pantry-west",[379,177],[379,220]),[379,202],17,"door");
  w("pantry-south",[379,220],[434,220]);
  o("entry-to-living",w("foyer-north",[347,160],[379,160]),[363,160],22,"opening");
  o("primary-bedroom-door",w("primary-bedroom-west",[434,157],[434,245],false,green),[434,224],20,"door","right-in");
  w("primary-bedroom-north",[434,157],[506,157],false,green);
  w("primary-bedroom-angle",[506,157],[523,173],false,green);
  w("east-bath-west",[525,84],[525,142],false,green);
  o("east-bath-door",w("east-bath-south",[525,142],[570,142]),[541,142],18,"door");

  const surface = (id: string, name: string, plan: Pixel[], roomCategory: RoomObject["roomCategory"], texture = oak) => {
    const points = plan.map(xy);
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const y = (Math.min(...ys) + Math.max(...ys)) / 2;
    objects.push({
      id, name, x, y, width: Math.max(...xs)-Math.min(...xs), depth: Math.max(...ys)-Math.min(...ys),
      elevationMm: 0, height: HEIGHT, rotation: 0, type: "room", floorId, visible: true, locked: false, layerId: "room-labels",
      roomCategory, polygonPoints: points.map((p) => ({ x:p.x-x, y:p.y-y })), floorSurfaceEnabled: true,
      floorMaterial: texture === tile ? "tile" : "wood", floorTextureId: texture,
      fillColor: texture === tile ? "#727775" : "#c8b798", showArea: false,
    } satisfies RoomObject);
  };
  surface("bedroom-1","Bedroom 1 · Northwest",rect(62,23,138,87),"bedroom");
  surface("wardrobe-vestibule","Northwest wardrobe",rect(30,23,62,87),"custom");
  surface("bedroom-2","Bedroom 2 · West",rect(30,87,104,150),"bedroom");
  surface("bedroom-3","Bedroom 3 · Southwest",rect(72,180,149,245),"bedroom");
  surface("bedroom-4","Bedroom 4 · South",rect(149,180,220,245),"bedroom");
  surface("bedroom-5","Bedroom 5 · East",[[434,157],[506,157],[523,173],[523,142],[570,142],[570,200],[530,200],[530,245],[434,245]],"bedroom");
  surface("west-bath","West bathroom",rect(178,87,241,150),"bathroom",tile);
  surface("utility","Laundry and utility",rect(241,87,282,150),"custom");
  surface("central-bath","Central bathroom",rect(282,87,315,150),"bathroom",tile);
  surface("east-bath","East bathroom",rect(525,84,570,142),"bathroom",tile);
  surface("den","South sitting room",rect(220,166,316,245),"living");
  surface("pantry","Entry storage",rect(379,177,434,220),"custom");
  surface("entry","Entry and foyer",[[347,160],[379,160],[379,177],[379,220],[434,220],[434,286],[347,286]],"custom");
  surface("open-living","Living, dining and kitchen",[[104,87],[178,87],[178,150],[315,150],[315,32],[442,32],[442,84],[525,84],[525,142],[523,142],
    [523,173],[506,157],[434,157],[434,177],[379,177],[379,160],[347,160],[347,245],[316,245],[316,166],[220,166],[220,180],[72,180],[72,150],[104,150]],"living");

  const terrace = createExteriorObject("terrace", rect(138,45,315,87).map(xy), floorId);
  if (terrace.type !== "terrace") throw new Error("Expected a terrace");
  objects.push({ ...terrace, id: "north-terrace", name: "North terrace", height: 140, surfaceType: "terrace",
    floorTextureId: "old-wooden-floor-03", color: "#d6c3a4", railingStyle: "glass",
    railingColor: "#838474", railingEdges: [true,false,false,false] });

  const model = (id: string, assetId: string, x: number, y: number, rotation = 0, options: Partial<FurnitureObject> = {}) => {
    const asset = getFurnitureAssetById(assetId);
    if (!asset) throw new Error(`Missing apartment asset ${assetId}`);
    objects.push({ ...createFurnitureFromLibrary(asset,xy([x,y]).x,xy([x,y]).y), id, floorId, rotation, ...options });
  };
  const piece = (id: string, type: FurnitureObject["type"], x: number, y: number, width: number, depth: number, height: number, color: string, rotation = 0, shape: FurnitureObject["shape"] = "rectangle", elevationMm=0) => {
    objects.push({ id,name:id.replaceAll("-"," "),floorId,type,...xy([x,y]),width,depth,height,rotation,elevationMm,shape,color,
      layerId:"furniture",visible:true,locked:false,material:type === "sofa" ? "fabric" : "wood" } satisfies FurnitureObject);
  };
  for (const [i,x,y,r] of [[1,115,53,90],[2,68,129,180],[3,96,219,270],[4,201,220,90],[5,474,181,0]]) {
    model(`bed-${i}`,"oak-platform-bed",x,y,r,{width:1510,depth:1970,height:950});
  }
  for (const [i,x,y] of [[1,131,36],[2,91,137],[3,79,197],[4,213,198],[5,450,165],[6,497,165]]) {
    model(`nightstand-${i}`,"oak-nightstand",x,y,0,{width:410,depth:380});
  }
  for (const [i,x,y,r] of [[1,74,76,90],[2,112,233,0],[3,140,232,270],[4,161,229,90],[5,445,234,90]]) {
    piece(`bedroom-storage-${i}`,"wardrobe",x,y,900,420,1450,"#ddd8c8",r);
  }
  model("main-lounge-rug","washed-rug",380,76,0,{width:3040,depth:1950});
  model("main-sofa","linen-sofa",380,92,180,{width:2500,depth:790,height:830});
  model("main-left-chair","ivory-barrel-chair",353,70,90);
  model("main-right-chair","ivory-barrel-chair",405,70,270);
  model("main-coffee-table","woven-coffee-table",382,69,0,{width:810,depth:810});
  piece("living-media-console","wardrobe",378,41,1470,395,480,"#e5ded2");
  model("west-rug","washed-rug",138,134,90,{width:2470,depth:2130});
  model("west-sofa","gallery-sofa",115,133,90,{width:1880,depth:760,height:780});
  model("west-coffee-table","woven-coffee-table",140,133,0,{width:690,depth:690});
  model("west-chair","ivory-barrel-chair",139,159,0,{width:620,depth:600});
  model("den-rug","washed-rug",258,213,0,{width:2400,depth:2480});
  model("den-sofa","linen-sofa",288,213,270,{width:1750,depth:730,height:790});
  model("den-coffee-table","woven-coffee-table",261,212,0,{width:710,depth:710});
  model("den-chair","ivory-barrel-chair",238,226,70,{width:600,depth:590});
  model("den-console","walnut-plinth-table",250,173,0,{width:2420,depth:430,height:495});
  piece("oak-dining-table","table",483,121,1740,850,750,"#8e6543");
  for (const [i,x,y,r] of [[1,471,109,0],[2,483,109,0],[3,495,109,0],[4,471,133,180],[5,483,133,180],[6,495,133,180]]) {
    model(`dining-chair-${i}`,"cane-lounge-chair",x,y,r,{width:460,depth:445,height:790});
  }
  model("quartz-peninsula","quartz-kitchen-island",389,124,0,{width:2720,depth:680,height:920});
  piece("peninsula-west-wing","kitchen",358,130,790,610,920,"#657269",-42);
  piece("peninsula-east-wing","kitchen",420,130,790,610,920,"#657269",42);
  model("kitchen-sink","farmhouse-sink-cabinet",389,124,0,{width:920,depth:610,height:983});
  model("kitchen-range","induction-range",400,168,0,{width:760,depth:620});
  model("kitchen-fridge","french-door-fridge",422,169,0,{width:810,depth:630});
  piece("kitchen-base-units","kitchen",386,168,850,625,900,"#647169");
  piece("east-study-desk","table",560,173,1370,460,750,"#aa855c",90);
  model("east-study-chair","cane-lounge-chair",548,174,270,{width:545,depth:540});
  piece("entry-console","wardrobe",385,276,1300,520,790,"#e1ded7");
  piece("utility-cabinet","wardrobe",247,103,1050,500,930,"#e1ded7",90);
  piece("utility-washer","kitchen",251,135,580,570,870,"#e1e2de");
  for (const [tag,sx,sy,tx,ty,vx,vy] of [["west",225,98,230,134,191,98],["central",305,100,307,138,289,123],["east",556,98,561,129,533,101]] as const) {
    model(`${tag}-shower`,"frameless-corner-shower",sx,sy,180,{width:820,depth:820});
    model(`${tag}-toilet`,"rimless-close-coupled-toilet",tx,ty,270);
    model(`${tag}-vanity`,"floating-oak-vanity",vx,vy,90,{width:695,depth:405});
  }
  piece("terrace-table-west","table",182,66,790,790,730,"#85604a",0,"circle");
  piece("terrace-table-east","table",267,66,735,735,730,"#85604a",0,"circle");
  for (const [i,x,y,r] of [[1,168,65,90],[2,194,65,270],[3,182,55,0],[4,182,78,180],[5,255,68,90],[6,279,67,270]]) {
    model(`terrace-chair-${i}`,"cane-lounge-chair",x,y,r,{width:475,depth:455,height:790});
  }
  for (const [i,x,y] of [[1,150,52],[2,306,78],[3,323,46],[4,434,45],[5,309,176],[6,287,227]]) {
    model(`plant-${i}`,"pothos-plant",x,y,0,{width:460,depth:460,height:740});
  }

  function electrical(id: string, variant: ElectricalVariant, p: Pixel, links?: string[]) {
    const spec = getElectricalCatalogItem(variant);
    if (!spec) throw new Error(`Missing electrical item ${variant}`);
    const point = xy(p);
    const mount = spec.mount === "wall" ? snapElectricalPoint(point,walls,0.035) : undefined;
    objects.push({
      id,name:id.replaceAll("-"," "),type:spec.tool,variant,floorId,layerId:"electrical",visible:true,locked:false,
      x:mount?.x ?? point.x,y:mount?.y ?? point.y,rotation:mount?.rotation ?? 0,
      width:spec.width,depth:spec.depth,height:spec.height,color:spec.color,
      elevationMm:spec.mount === "ceiling" ? HEIGHT : spec.elevationMm,linkedLightIds:links,
    } satisfies ElectricalObject);
  }
  const lightingGroups: Array<[string, Pixel, Array<[ElectricalVariant, Pixel]>]> = [
    ["bedroom-1",[93,84],[["ceiling-light",[102,56]]]],
    ["bedroom-2",[78,147],[["ceiling-light",[76,112]]]],
    ["bedroom-3",[102,183],[["ceiling-light",[113,203]]]],
    ["bedroom-4",[182,183],[["ceiling-light",[181,204]]]],
    ["bedroom-5",[437,207],[["ceiling-light",[484,208]],["recessed-light",[548,163]]]],
    ["west-bath",[216,146],[["recessed-light",[208,118]]]],
    ["central-bath",[287,146],[["recessed-light",[299,120]]]],
    ["east-bath",[557,139],[["recessed-light",[546,115]]]],
    ["utility",[277,146],[["linear-light",[263,120]]]],
    ["living",[321,89],[["recessed-light",[341,63]],["recessed-light",[419,66]],["recessed-light",[379,104]]]],
    ["dining",[520,136],[["pendant-light",[483,121]]]],
    ["kitchen",[376,164],[["pendant-light",[372,124]],["pendant-light",[407,124]],["linear-light",[402,156]]]],
    ["west-lounge",[107,150],[["ceiling-light",[138,127]],["recessed-light",[157,157]]]],
    ["den",[312,210],[["ceiling-light",[256,214]]]],
    ["entry",[423,282],[["recessed-light",[366,213]],["recessed-light",[390,253]]]],
    ["terrace",[309,72],[["wall-sconce",[201,85]],["wall-sconce",[279,85]]]],
  ];
  for (const [group,position,fixtures] of lightingGroups) {
    const ids = fixtures.map(([variant,point],i) => {
      const id = `${group}-fixture-${i+1}`;
      electrical(id,variant,point);
      return id;
    });
    electrical(`${group}-switch`,fixtures.length>1 ? "double-switch" : "single-switch",position,ids);
  }
  for (const [i,x,y] of [[1,134,41],[2,101,134],[3,78,216],[4,216,221],[5,486,161],[6,312,224],[7,542,199],[8,139,89]]) {
    electrical(`room-outlet-${i}`,"duplex-outlet",[x,y]);
  }
  electrical("west-bath-outlet","gfci-outlet",[181,105]);
  electrical("east-bath-outlet","gfci-outlet",[529,106]);
  electrical("central-bath-outlet","gfci-outlet",[286,116]);
  electrical("terrace-outlet","weatherproof-outlet",[234,84]);
  electrical("entry-distribution-board","distribution-panel",[350,263]);
  electrical("study-data-jack","data-jack",[566,184]);
  electrical("living-smoke-alarm","smoke-alarm",[438,110]);
  electrical("bedroom-hall-smoke-alarm","smoke-alarm",[162,166]);
  electrical("entry-doorbell","doorbell",[418,289]);

  return project;
}
