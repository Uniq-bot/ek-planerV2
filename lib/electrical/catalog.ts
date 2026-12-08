import type { ElectricalObject, ElectricalVariant } from "@/types/objects";

export const ELECTRICAL_GROUPS = ["Lighting", "Climate", "Switches", "Outlets", "Safety", "Distribution & data"] as const;
export type ElectricalGroup = typeof ELECTRICAL_GROUPS[number];
type FixtureSpec = readonly [id: ElectricalVariant, name: string, description: string, group: number,
  tool: ElectricalObject["type"], mount: "ceiling" | "wall", elevationMm: number, width: number, height: number, depth: number];
const FIXTURES: readonly FixtureSpec[] = [
  ["ceiling-light","Flush Ceiling Light","Round surface-mounted fixture",0,"light","ceiling",0,260,64,260],
  ["recessed-light","Recessed Downlight","Small ceiling spotlight",0,"light","ceiling",0,120,32,120],
  ["pendant-light","Pendant Light","Hanging shade for tables and islands",0,"light","ceiling",0,350,580,350],
  ["linear-light","Linear LED","Slim ceiling light bar",0,"light","ceiling",0,900,42,62],
  ["wall-sconce","Wall Sconce","Decorative wall fixture",0,"light","wall",1650,190,215,158],
  ["ceiling-fan","Ceiling Fan","Three-blade overhead fan",1,"electrical-symbol","ceiling",0,1120,300,1120],
  ["exhaust-fan","Exhaust Fan","Wall ventilation grille",1,"electrical-symbol","wall",2150,235,235,45],
  ["split-ac","Split AC","Indoor wall unit",1,"electrical-symbol","wall",2150,840,250,185],
  ["single-switch","Single Rocker","One-rocker plate",2,"switch","wall",1100,86,86,22],
  ["double-switch","Double Rocker","Twin rocker plate; one preview group",2,"switch","wall",1100,110,86,22],
  ["dimmer-switch","Rotary Dimmer","Dial plate; on/off in preview",2,"switch","wall",1100,86,86,28],
  ["smart-switch","Smart Switch","Glass touch plate",2,"switch","wall",1100,86,86,22],
  ["duplex-outlet","Duplex Outlet","Two receptacles on one plate",3,"outlet","wall",300,85,115,22],
  ["gfci-outlet","GFCI Outlet","Test and reset faceplate",3,"outlet","wall",300,85,115,22],
  ["usb-outlet","USB Outlet","Receptacle with charging ports",3,"outlet","wall",300,95,95,22],
  ["weatherproof-outlet","Weatherproof Outlet","Covered outdoor outlet",3,"outlet","wall",450,100,110,65],
  ["smoke-alarm","Smoke Alarm","Round ceiling detector",4,"electrical-symbol","ceiling",0,135,36,135],
  ["co-alarm","CO Alarm","Wall detector with display",4,"electrical-symbol","wall",1550,100,120,32],
  ["doorbell","Doorbell","Slim wall bell button",4,"electrical-symbol","wall",1250,50,110,34],
  ["security-camera","Security Camera","Compact wall camera",4,"electrical-symbol","wall",2250,110,120,165],
  ["distribution-panel","Distribution Board","Breaker cabinet location",5,"electrical-symbol","wall",1500,340,420,85],
  ["data-jack","Ethernet Data Jack","Wall network socket",5,"electrical-symbol","wall",350,86,86,22],
];
const GROUP_COLORS = ["#b86a15", "#087c8d", "#2858a5", "#087f72", "#b95039", "#6d53a6"];
export const ELECTRICAL_CATALOG = FIXTURES.map(([id, name, description, group, tool, mount, elevationMm, width, height, depth]) =>
  ({ id, name, description, group: ELECTRICAL_GROUPS[group], tool, mount, elevationMm, width, height, depth, color: GROUP_COLORS[group] }));
const byId = new Map(ELECTRICAL_CATALOG.map((item) => [item.id, item]));
export const getElectricalCatalogItem = (id?: ElectricalVariant | null) => id ? byId.get(id) : undefined;

export function applyElectricalCatalogItem(object: ElectricalObject, variant: ElectricalVariant | null, ceilingMm: number): ElectricalObject {
  const item = getElectricalCatalogItem(variant ?? object.variant);
  if (!item || item.tool !== object.type) return object;
  const { id: selected, name, color, width, height, depth, mount, elevationMm } = item;
  return { ...object, variant: selected, name, color, width, height, depth, elevationMm: mount === "ceiling" ? ceilingMm : elevationMm };
}
