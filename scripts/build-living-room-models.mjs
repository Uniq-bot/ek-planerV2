// Rebuild the original, untextured GLB meshes for the Sunlit Lounge starter.
import { mkdir, writeFile } from 'node:fs/promises';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); });
  }
};

const linen='#e6dfd2', ivory='#f5efe4', oak='#ad7e4f', cane='#ba8a52', dark='#554334', clay='#a46945';
let group;
function part(geometry,color,x=0,y=0,z=0,rx=0,ry=0,rz=0,vertexColors=false) {
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.84,vertexColors}));
  mesh.position.set(x,y,z); mesh.rotation.set(rx,ry,rz); group.add(mesh);
  return mesh;
}
function box(x,y,z,w,h,d,c,r=.015,rx=0,ry=0,rz=0) {
  return part(r>0 ? new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)/2 < r ? Math.min(w,h,d)/2 : r) : new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
}
function rod(a,b,r,c,rTop=r) {
  const p=new T.Vector3(...a), q=new T.Vector3(...b), v=q.clone().sub(p);
  const m=part(new T.CylinderGeometry(rTop,r,v.length(),8),c,...p.addScaledVector(v,.5).toArray());
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
}
function round(x,y,z,rt,rb,h,c,seg=36){return part(new T.CylinderGeometry(rt,rb,h,seg),c,x,y,z);}
function ring(y,rad,tube,c){return part(new T.TorusGeometry(rad,tube,6,56),c,0,y,0,Math.PI/2);}
function pillow(x,y,z,w,h,d,c,rz=0,rx=-.13){box(x,y,z,w,h,d,c,.08,rx,0,rz);}
function imageFrame(x,base,z,w,h,frame,print) {
  box(x,base+h/2,z,w,h,.03,frame,.005);
  box(x,base+h/2,z+.016,w-.028,h-.028,.004,'#f1eadd',0);
  box(x,base+h/2,z+.02,w*.70,h*.65,.004,print,0);
  box(x-w*.10,base+h*.41,z+.024,w*.44,h*.085,.002,'#99958a',0,0,0,.19);
  box(x+w*.08,base+h*.36,z+.025,w*.42,h*.055,.002,'#615b55',0,0,0,-.10);
}
const builders={
  'linen-sofa':()=>{
    box(0,.22,0,2.88,.24,.91,linen,.07);
    box(0,.58,-.35,2.78,.61,.20,linen,.06);
    for(const x of [-1.34,1.34])box(x,.421,.02,.22,.41,.89,linen,.065);
    for(const x of [-.65,.65]){
      box(x,.393,.046,1.27,.159,.70,ivory,.068);
      box(x,.689,-.244,1.25,.50,.20,linen,.08,-.09);
    }
    for(const x of [-1.18,1.18])for(const z of [-.32,.32])round(x,.068,z,.055,.040,.136,oak,12);
    pillow(-.93,.686,-.075,.48,.44,.14,'#cbb9a0',.18);
    pillow(-.48,.702,-.065,.48,.43,.14,'#dac3a7',-.14);
    pillow(-.69,.591,.055,.59,.255,.14,ivory,.04);
    pillow(.68,.705,-.066,.46,.455,.15,'#e8e4db',-.12);
    for(const yy of [.57,.68,.79]) box(.68,yy,.012,.39,.009,.008,'#8c8780',.001,0,0,-.12);
    pillow(1.04,.681,-.075,.43,.43,.13,'#b67952',.19);
  },
  'cane-lounge-chair':()=>{
    box(0,.355,.02,.62,.14,.62,linen,.055);
    box(0,.638,-.235,.59,.46,.14,ivory,.059,-.15);
    pillow(.024,.558,-.105,.39,.27,.088,'#dbd8cf',.11);
    for(const x of [-.329,.329]){
      rod([x,.025,.296],[x,.59,.26],.023,oak);
      rod([x,.025,-.29],[x,.83,-.30],.024,oak);
      rod([x,.556,-.29],[x,.556,.30],.025,cane);
      rod([x,.26,-.29],[x,.26,.28],.022,oak);
      for(let j=0;j<9;j++){ const z=-.25+j*.06; rod([x,.273,z],[x,.541,z],.004,cane); }
      for(let j=0;j<6;j++){ const y=.29+j*.044; rod([x,y,-.268],[x,y,.268],.004,'#d2a66a'); }
    }
    rod([-.31,.25,.26],[.31,.25,.26],.022,oak);
  },
  'woven-coffee-table':()=>{
    const points=[];
    for(let i=0;i<=18;i++){let y=i*.019;points.push(new T.Vector2(.38+.16*Math.sin(i/18*Math.PI*.92),y));}
    part(new T.LatheGeometry(points,56),'#785035');
    for(let i=0;i<16;i++)ring(.020+i*.020,.38+.16*Math.sin((.020+i*.020)/.342*Math.PI*.92),.011,i%3===0?'#b98a50':'#c19a63');
    round(0,.344,0,.443,.445,.030,'#93613d');
    round(-.115,.371,.04,.139,.139,.014,'#c9aa7b');
    round(-.133,.411,.04,.042,.032,.073,ivory,18);
    ring(.445,.039,.004,'#e5dbcb').position.x=-.133;
    round(.064,.396,.065,.035,.027,.044,'#d2c5ae',16);
    for(const [dx,z] of [[-.030,0],[.025,.025],[.007,-.036]]) rod([.064,.411,.065],[.064+dx,.49,.065+z],.007,'#758a4f');
  },
  'boucle-ottoman':()=>{
    const profile=[[0,0],[.173,0],[.221,.032],[.235,.085],[.238,.33],[.218,.395],[.166,.426],[0,.426]].map(p=>new T.Vector2(...p));
    part(new T.LatheGeometry(profile,48),'#dfd7c7');
    ring(.046,.221,.003,'#c7bbb0');
  },
  'washed-rug':()=>{
    const geometry=new T.PlaneGeometry(3.86,2.91,60,46); geometry.rotateX(-Math.PI/2);
    const pos=geometry.getAttribute('position'); const rgb=[]; const c=new T.Color();
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), z=pos.getZ(i), m=Math.sin(x*7+z*3)+.42*Math.cos(z*15-x*19)+.33*Math.cos(i*42.831);
      const border=Math.abs(x)>1.72||Math.abs(z)>1.26;
      c.set(border?'#c5bbb0':m>.55?'#ccc7bf':m<-.62?'#e1dbce':'#f2ece1');
      if(i%9===0)c.multiplyScalar(.92); rgb.push(c.r,c.g,c.b);
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    part(geometry,'#ffffff',0,.013,0,0,0,0,true);
    box(0,.005,0,3.86,.01,2.91,'#cabfb2',0);
  },
  'picture-ledge':()=>{
    box(0,.04,0,2.91,.083,.237,oak,.012);
    box(0,.068,.103,2.91,.05,.025,'#b88b59',.008);
    imageFrame(-.62,.08,-.037,.38,.52,'#ad8b6b','#d3ccc3');
    imageFrame(.01,.08,-.060,.58,.72,'#504844','#b9b5ab');
    imageFrame(.61,.08,-.036,.49,.58,'#594e49','#92897c');
    imageFrame(.32,.08,.059,.21,.29,'#9a8e7d','#9ea38b');
    for(const [x,y,col] of [[-1.26,.08,'#594d37'],[-1.02,.08,'#be8d61'],[1.05,.08,'#b69872'],[1.25,.08,'#91684b']]){
      round(x,y+.053,.032,.076,.055,.11,col,20);
      for(let j=0;j<7;j++){
        const theta=j*2.38, rad=.071+(j%3)*.023, h=.19+(j%3)*.025;
        const mx=x+Math.cos(theta)*rad,mz=.032+Math.sin(theta)*rad;
        rod([x,y+.10,.032],[mx,y+h,mz],.004,'#446032');
        const leaf=part(new T.SphereGeometry(.05,10,6),j%2?'#536a36':'#7b8a59',mx,y+h,mz);
        leaf.scale.set(1.05,.31,.55);leaf.rotation.y=-theta;
        if(x>1.2&&j<4)for(let k=0;k<6;k++){
          const tail=part(new T.SphereGeometry(.023,8,5),'#4a6036',mx+.030*Math.sin(k+j),.17-k*.049,.166+j*.025);
          tail.scale.set(1.15,.60,.51);
        }
      }
    }
  },
  'tripod-lamp':()=>{
    for(let j=0;j<3;j++){
      const a=2*Math.PI*j/3;
      rod([.235*Math.cos(a),.01,.235*Math.sin(a)],[.025*Math.cos(a),1.18,.025*Math.sin(a)],.018,oak,.012);
    }
    round(0,1.185,0,.031,.047,.12,dark,12);
    part(new T.CylinderGeometry(.219,.242,.315,36,1,true),'#f8eada',0,1.39,0).material.side=T.DoubleSide;
    round(0,1.258,0,.231,.231,.012,'#efd6a8');
    round(0,1.545,0,.213,.213,.01,ivory);
  },
  'pleated-curtains':()=>{
    rod([-1.47,2.25,0],[1.47,2.25,0],.014,'#3a342e');
    for(const mid of [-1.16,1.16]) {
      const cloth=new T.PlaneGeometry(.50,2.20,52,14); const p=cloth.getAttribute('position');
      for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j);p.setZ(j,.032*Math.sin((x+.25)*96)+.008*Math.cos(y*2+x*11));}
      cloth.computeVertexNormals();part(cloth,'#d3c1a4',mid,1.11,0).material.side=T.DoubleSide;
    }
    for(const yy of [.62,.67,.72,.77,.82,.87,.92,.97,1.02,1.07,1.12,1.17,1.22,1.27,1.32,1.37,1.42,1.47,1.52,1.57,1.62,1.67,1.72,1.77,1.82,1.87,1.92,1.97,2.02,2.07])
      box(0,yy,-.065,1.79,.015,.027,'#f5f0e5',0,-.15);
  },
  'blanket-ladder':()=>{
    for(const x of [-.251,.251])rod([x,0,.14],[x,1.705,-.125],.020,oak);
    for(const y of [.29,.56,.83,1.10,1.37])rod([-.25,y,.14-y*.155],[.25,y,.14-y*.155],.015,oak);
    box(.035,.81,.012,.37,.54,.039,'#c2ae96',.016,-.14);
    for(let j=0;j<10;j++)rod([-.124+j*.035,.48,.071],[-.124+j*.035,.556,.069],.0028,'#ccbaa2');
  },
};
const icons={
 'linen-sofa':'<rect x="15" y="20" width="90" height="38" rx="12"/><path d="M15 44h90M60 25v18M25 58v6m70-6v6"/>',
 'cane-lounge-chair':'<rect x="36" y="16" width="48" height="38" rx="8"/><path d="M30 32v31m60-31v31M30 40h60M38 49h44"/>',
 'woven-coffee-table':'<ellipse cx="60" cy="36" rx="32" ry="14"/><path d="M28 36c0 33 64 33 64 0M34 48h52m-44 7h36"/>',
 'boucle-ottoman':'<ellipse cx="60" cy="29" rx="22" ry="10"/><path d="M38 29v23c0 12 44 12 44 0V29"/>',
 'washed-rug':'<path d="M30 23h60v35H30zM35 23v35m50-35v35M41 28h38v25H41z"/>',
 'picture-ledge':'<path d="M15 58h90M24 57V34h19v23m5 0V18h24v39m5 0V30h19v27"/>',
 'tripod-lamp':'<path d="M47 14h26l6 24H41zM60 38v25m0-25-15 25m15-25 15 25"/>',
 'pleated-curtains':'<path d="M23 14h74M28 15v48h18V15m29 0v48h18V15M52 24h16m-16 7h16m-16 7h16m-16 7h16m-16 7h16"/>',
 'blanket-ladder':'<path d="M43 15v49m34-49v49m-34-38h34m-34 12h34m-34 12h34m-34 11h34"/>',
};

const output=new URL('../public/models/furniture/living-room/',import.meta.url);
const previews=new URL('../public/models/furniture/previews/',import.meta.url);
await mkdir(output,{recursive:true}); await mkdir(previews,{recursive:true});
await writeFile(new URL('license.txt',output),'Original procedural geometry created for EK Planner. No third-party source mesh or image is included.\n');
for(const [id,build] of Object.entries(builders)){
  group=new T.Group();build();group.updateMatrixWorld(true);
  const materials=new Map();
  for(const mesh of group.children) {
    const m=mesh.material,g=mesh.geometry;
    const key=[m.color.getHexString(),m.side,m.vertexColors].join(':');
    const cooked=g.index?g.toNonIndexed():g.clone(); cooked.applyMatrix4(mesh.matrixWorld);
    if(!materials.has(key)) materials.set(key,{m,list:[]});
    materials.get(key).list.push(cooked);
  }
  const optimized=new T.Group();optimized.name=id;
  for(const {m,list} of materials.values()) optimized.add(new T.Mesh(mergeGeometries(list),m));
  const data=await new GLTFExporter().parseAsync(optimized,{binary:true});
  await writeFile(new URL(id+'.glb',output),Buffer.from(data));
  await writeFile(new URL(id+'.svg',previews),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80" rx="9" fill="#eee6d8"/><g fill="none" stroke="#88745e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</g></svg>\n`);
}

