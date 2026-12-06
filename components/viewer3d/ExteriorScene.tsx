"use client";

import { useEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { DataTexture, DoubleSide, RepeatWrapping, RGBAFormat, SRGBColorSpace, TextureLoader } from "three";
import type { Point2D, RoofObject, TerraceObject } from "@/types/objects";
import type { SceneExterior } from "@/lib/3d/sceneModel";
import { exteriorLocalOutline, terraceHasRailing } from "@/lib/geometry/exterior";
import { createRoofEdgeGeometry, createRoofSurfaceGeometry, pergolaSlats, roofProfile } from "@/lib/3d/roofGeometry";
import { createSlabPrismGeometry, createSlabShape } from "@/lib/geometry/slabShape";
import { getFloorTextureById } from "@/lib/floorTextures/catalog";
import { useOwnedGeometry } from "./useOwnedGeometry";

function finishTexture(finish: RoofObject["finish"]) {
  const size=128, data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const seam = finish === "tiles" ? y%32<2 || (x+(Math.floor(y/32)%2)*16)%32<2
      : finish === "metal" ? x%32<3 : finish === "timber" ? y%16<2 : false;
    const grain = finish === "timber" ? Math.sin(x*.23+Math.sin(y*.5))*12 : ((x*7+y*13)%17)-8;
    const value=seam?150:Math.min(255,238+grain);
    const index=(y*size+x)*4; data[index]=value;data[index+1]=value;data[index+2]=value;data[index+3]=255;
  }
  const texture=new DataTexture(data,size,size,RGBAFormat);
  texture.wrapS=texture.wrapT=RepeatWrapping;texture.colorSpace=SRGBColorSpace;texture.needsUpdate=true;
  return texture;
}

function Beam({ a, b, height, thickness=0.08, depth=0.08, color }: { a:Point2D; b:Point2D; height:number; thickness?:number; depth?:number; color:string }) {
  return <mesh position={[(a.x+b.x)/2000,height,-(a.y+b.y)/2000]} rotation={[0,Math.atan2(b.y-a.y,b.x-a.x),0]} castShadow receiveShadow>
    <boxGeometry args={[Math.hypot(b.x-a.x,b.y-a.y)/1000,thickness,depth]}/><meshStandardMaterial color={color} roughness={0.65}/>
  </mesh>;
}

function RoofMesh({ object }: { object:RoofObject }) {
  const surface=useMemo(()=>createRoofSurfaceGeometry(object),[object]);
  const edges=useMemo(()=>createRoofEdgeGeometry(object),[object]);
  const infill=useMemo(()=>createRoofEdgeGeometry(object,true),[object]);
  useOwnedGeometry(infill);
  const texture=useMemo(()=>finishTexture(object.finish),[object.finish]);
  useOwnedGeometry(surface);useOwnedGeometry(edges);
  useEffect(()=>()=>texture.dispose(),[texture]);
  const slats=useMemo(()=>object.roofStyle === "pergola" ? pergolaSlats(object):[],[object]);
  const perimeter=useMemo(()=>roofProfile(object).perimeter,[object]);
  if(object.roofStyle === "pergola") return <>
    {perimeter.map((a,i)=><Beam key={`edge:${i}`} a={a} b={perimeter[(i+1)%perimeter.length]} height={-object.height/2000} thickness={object.height/1000} depth={0.1} color={object.edgeColor}/>)}
    {slats.map(([a,b],i)=><Beam key={`slat:${i}`} a={a} b={b} height={0.025} thickness={0.08} depth={0.065} color={object.color}/>)}
  </>;
  const metal=object.finish === "metal";
  return <>
    <mesh castShadow receiveShadow>
      <primitive object={surface} attach="geometry" dispose={null}/>
      <meshStandardMaterial attach={object.undersideColor ? "material-0" : "material"} color={object.color} map={texture} roughness={metal?0.38:0.85} metalness={metal?0.45:0} side={DoubleSide}/>
      {object.undersideColor && <meshStandardMaterial attach="material-1" color={object.undersideColor} roughness={0.85} side={DoubleSide}/>}
    </mesh>
    {(["gable","shed","metal-sheet"].includes(object.roofStyle) || (object.autoElevation && object.roofStyle === "hip")) && <mesh castShadow receiveShadow><primitive object={infill} attach="geometry" dispose={null}/><meshStandardMaterial color="#dedbd4" roughness={0.85} side={DoubleSide}/></mesh>}
    <mesh castShadow receiveShadow><primitive object={edges} attach="geometry" dispose={null}/><meshStandardMaterial color={object.edgeColor} roughness={0.7} side={DoubleSide}/></mesh>
  </>;
}

function TerraceSlab({ object }: { object:TerraceObject }) {
  const material = getFloorTextureById(object.floorTextureId);
  const shape=useMemo(()=>createSlabShape({footprint:exteriorLocalOutline(object),centerX:0,centerY:0,rotation:0,insetMm:0,openings:[]}),[object]);
  const geometry=useMemo(()=>createSlabPrismGeometry(shape,object.height),[shape,object.height]);
  useOwnedGeometry(geometry);
  return <mesh position={[0,-object.height/1000,0]} rotation={[-Math.PI/2,0,0]} castShadow receiveShadow>
    <primitive object={geometry} attach="geometry" dispose={null}/>
    {material ? <TerraceTexture url={material.baseColorUrl} color={object.color} roughness={material.defaultRoughness}/> : <meshStandardMaterial attach="material-0" color={object.color} roughness={0.8} side={DoubleSide}/>}
    <meshStandardMaterial attach="material-1" color="#b7b5b0" roughness={0.85}/>
  </mesh>;
}

function TerraceTexture({ url, color, roughness }: { url:string; color:string; roughness:number }) {
  const source=useLoader(TextureLoader,url);
  const texture=useMemo(()=>{
    const clone=source.clone();clone.wrapS=clone.wrapT=RepeatWrapping;clone.colorSpace=SRGBColorSpace;
    clone.repeat.set(0.5,0.5);clone.anisotropy=8;clone.needsUpdate=true;return clone;
  },[source]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <meshStandardMaterial attach="material-0" color={color} map={texture} roughness={roughness} side={DoubleSide}/>;
}

function RailingEdge({ object, a, b }: { object:TerraceObject; a:Point2D; b:Point2D }) {
  const length=Math.hypot(b.x-a.x,b.y-a.y)/1000, height=object.railingHeightMm/1000;
  const style=object.railingStyle;
  const solid=style === "solid", glass=style === "glass", wood=style === "wood";
  const spacing=wood?0.14:style === "vertical-metal"?0.12:1.2;
  const divisions=Math.max(1,Math.min(500,Math.ceil(length/spacing)));
  const color=object.railingColor;
  return <group position={[(a.x+b.x)/2000,0,-(a.y+b.y)/2000]} rotation={[0,Math.atan2(b.y-a.y,b.x-a.x),0]}>
    {(solid || glass) && <mesh position={[0,height/2,0]} castShadow={!glass} receiveShadow>
      <boxGeometry args={[length,height,solid?0.12:0.018]}/>
      <meshStandardMaterial color={glass?"#bfdce5":color} transparent={glass} opacity={glass?0.32:1} roughness={glass?0.12:0.8} metalness={glass?0.15:0} depthWrite={!glass}/>
    </mesh>}
    {!solid && <>
      <mesh position={[0,height,0]} castShadow><boxGeometry args={[length,0.045,0.05]}/><meshStandardMaterial color={color} roughness={wood?0.7:0.35} metalness={wood?0:0.6}/></mesh>
      {!glass && Array.from({length:divisions+1},(_,i)=><mesh key={i} position={[-length/2+i*length/divisions,height/2,0]} castShadow>
        <boxGeometry args={[wood?0.045:0.025,height,wood?0.045:0.025]}/><meshStandardMaterial color={color} roughness={wood?0.7:0.4} metalness={wood?0:0.6}/>
      </mesh>)}
      {style === "horizontal-bars" && [0.2,0.4,0.6,0.8].map((f)=><mesh key={f} position={[0,height*f,0]} castShadow><boxGeometry args={[length,0.02,0.02]}/><meshStandardMaterial color={color} metalness={0.6} roughness={0.4}/></mesh>)}
      {glass && <mesh position={[0,0.02,0]} castShadow><boxGeometry args={[length,0.04,0.055]}/><meshStandardMaterial color={color} metalness={0.6} roughness={0.4}/></mesh>}
    </>}
  </group>;
}

function ExteriorItem({ item }: { item:SceneExterior }) {
  const {object,baseElevationMm,floorElevationMm}=item;
  const points=exteriorLocalOutline(object);
  return <group position={[object.x/1000,baseElevationMm/1000,-object.y/1000]} rotation={[0,object.rotation*Math.PI/180,0]}
    userData={{ planObjectId:object.id, planObjectType:object.type }}>
    {object.type === "roof" ? <RoofMesh object={object}/> : <>
      <TerraceSlab object={object}/>
      {terraceHasRailing(object,floorElevationMm) && points.map((a,i)=>object.railingEdges[i] && <RailingEdge key={i} object={object} a={a} b={points[(i+1)%points.length]}/>)}
    </>}
  </group>;
}

export function ExteriorScene({ items, showRoofs=true }: { items:SceneExterior[]; showRoofs?:boolean }) {
  return <>{items.filter((item)=>showRoofs || item.object.type !== "roof").map((item)=><ExteriorItem key={item.object.id} item={item}/>)}</>;
}
