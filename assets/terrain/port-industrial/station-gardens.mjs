import {registerTrunks} from '../../../src/world/solid-trunks.mjs';
import {assembly} from './geometry.mjs';
import {shoreTree,streetAtlas} from './shore-tree.mjs';
import {coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {portConcreteFinish} from '../port-quay.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';

// The reclaimed port has three different street sections. Port-side strips
// are clear for turning trailers. Tree cover starts by the covered walks and
// is interrupted at the sidings and warehouse doors. Distances in road metres.
// [first,last,side,offset,pit width,tree stations relative to first]
const walks=[
 [314,351,-1,13.8,3.2,[5,13,24,31]],
 [367,395,1,14.2,4.3,[6,14,23]],
 [409,446,-1,16.2,3.5,[8,14,26]],
 [461,501,1,15.2,3.8,[7,29,36]],
 [472,521,-1,14.6,3.6,[7,21,30,42]],
 [516,550,1,15.1,3.8,[5,12,22,29]],
 [543,580,-1,15.9,5.4,[6,14,26,33]],
 [591,645,1,15.6,4.2,[5,14,39,48]],
 [608,633,-1,13.1,2.7,[6,16]],
 [661,696,1,14.1,3.6,[9,17,24]],
 [707,739,1,16.8,5.1,[5,18,26]],
 [735,787,-1,16.8,5.3,[5,13,21,40,46]],
 [761,799,1,14.8,3.3,[6,14,33]],
 [812,853,1,18.8,2.7,[6,13,23,35]],
 [847,866,-1,13.6,3.4,[6,15]],
 [917,952,1,12.9,3.1,[8,17,26]],
 [941,981,-1,19.8,4.2,[6,14,26,34]]
];

export function stationBanks(track,ground){
 const result=[];
 for(const [a,b,sign,offset,width,trees] of walks){
  // The short route turns south at customs. Its inner verge is occupied
  // by the bond warehouse, leaving only the existing street-tree pits.
  if(track.layout!=='grand'&&a===812)continue;
  const position=(s,d,h=0)=>{
   const p=track.sample(s);
   const x=p.x+sign*(offset+d)*Math.cos(p.yaw);
   const z=p.z-sign*(offset+d)*Math.sin(p.yaw);
   const q=track.project(x,z);
   return {x,y:ground(x,z)+h,z,margin:Math.hypot(x-q.x,z-q.z)-track.width};
  };
  let valid=true;
  const sections=[];
  const n=Math.ceil((b-a)/1.84);
  for(let i=0;i<=n;i++){
   const s=a+(b-a)*i/n;
   const w=.5*width;
   const rise=Math.min(1,Math.min(i,n-i)*.41);
   const row=[];
   for(const [d,h] of [
    [-w-.33,-.18],[-w-.33,.33],[-w,.36],[-w,.23],
    [-w*.51,.32+.14*rise],[0,.28+.29*rise],[w*.66,.26+.13*rise],
    [w,.22],[w,.34],[w+.28,.33],[w+.28,.15],[w+2.31,.15],[w+2.31,-.16]
   ]){
    const p=position(s,d,h);
    if(p.margin<4.35||p.y<.45)valid=false;
    row.push([p.x,p.y,p.z]);
   }
   sections.push(row);
  }
  if(!valid)continue;
  const plants=[];
  for(const t of trees){
   const u=a+t;
   const jitter=Math.sin(u*1.618);
   const h=8.37+2.88*Math.sin(.219*u)+.83*Math.cos(.178*u);
   const {x,y,z,margin}=position(u,.38*jitter,-.13);
   plants.push({x,y,z,margin,h,yaw:u*.431,stretch:.92+.14*Math.sin(17*u)});
   // Pollarded shrubs share the soil bed with the older shade trees.
   if(jitter>-.22&&t+2.75<b-a){
    const q=position(u+2.61,-.27*width,-.21);
    plants.push({...q,h:2.7+1.38*jitter,yaw:u*.812,stretch:1.34});
   }
  }
  result.push({a,b,sign,sections,plants});
 }
 return result;
}

function streetPiece(T,materials,groups,origin,low){
 const k=assembly(T,materials);
 const local=point=>point.map((u,i)=>u-origin[i]);
 for(const {sign,sections,a} of groups){
  const patch=(material,tone,p)=>k.face(material,tone,(sign===1?p:p.reverse()).map(local));
  for(let j=1;j<sections.length;j++){
   const r=sections[j-1],s=sections[j];
   for(let u=1;u<r.length;u++){
    const bank=u>=4&&u<=7;
    const shade=bank?[0x65593e,0x544c3c,0x62503d,0x5d573e,0x67584b][(u*7+j*13+a)%5]:
     u===11?[0x827d73,0x797970,0x968974][(j+a)%3]:u===1?0x655d51:0x9b927f;
    patch(bank?'verge':'stone',shade,[r[u-1],s[u-1],s[u],r[u]]);
   }
  }
  for(const row of [sections[0],sections.at(-1)]){
   k.face('stone',0x7f7761,[row[0],row[1],row[11],row[12]].map(local));
  }
 }
 const roots=groups.flatMap(({plants})=>plants);
 const model=k.finish('Railway Quarter / stone rain gardens and stepped pedestrian walk');
 for(const part of model.children){
  part.castShadow=!low;
  if(part.material!==materials.verge)continue;
  const {position:p,uv,color}=part.geometry.attributes;
  for(let i=0;i<p.count;i++){
   const x=origin[0]+p.getX(i),z=origin[2]+p.getZ(i);
   uv.setXY(i,x*.231,z*.231);
   let ambient=1;
   for(const root of roots){
    const d2=(root.x-x)**2+(root.z-z)**2;
    ambient=Math.min(ambient,.36+.64*Math.min(1,d2/(.42+.07*root.h*root.h)));
   }
   color.setXYZ(i,color.getX(i)*ambient,color.getY(i)*ambient,color.getZ(i)*ambient);
  }
 }
 return model;
}

async function cutGrass(T){
 const response=await fetch(new URL('../grass-small.geo',import.meta.url),{signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Railway grass HTTP '+response.status);
 return decodeCoastalGeometry(T,await response.arrayBuffer());
}

// Sample the two triangles under each bank instead of its average height.
// Only the closest walks draw the photographed clumps. Shrubs and the earth
// mound carry the same silhouette outside the small-grass range.
function plantGrass(T,bed,geo,material,origin){
 const {sections,a}=bed;
 let seed=7919*a;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const clumps=[];
 for(let j=1;j<sections.length;j++){
  const p=sections[j-1],q=sections[j];
  const density=3+Math.floor(4*random());
  for(let k=3;k<=6;k++)for(let n=0;n<density;n++){
   const u=random(),v=random();
   const point=p[k].map((_,i)=>u>v?
    p[k][i]*(1-u)+q[k][i]*(u-v)+q[k+1][i]*v:
    p[k][i]*(1-v)+p[k+1][i]*(v-u)+q[k+1][i]*u);
   clumps.push(point);
  }
 }
 const anchor=new T.Vector3().fromArray(sections[Math.floor(sections.length/2)][5]);
 const batch=new T.InstancedMesh(geo,material,clumps.length),pose=new T.Object3D(),tint=new T.Color();
 batch.name='Railway gardens / clumps from Grass Medium 01';
 for(const [i,point] of clumps.entries()){
  const w=6+random()*8;
  pose.position.fromArray(point).sub(anchor);
  pose.position.y-=.026;
  pose.scale.set(w,1.4+random()*2.1,w*.88);
  pose.rotation.y=random()*Math.PI*2;
  pose.updateMatrix();
  batch.setMatrixAt(i,pose.matrix);
  batch.setColorAt(i,tint.setHex([0xb3a886,0xb3b791,0x9fa472,0xad9e71][i%4]));
 }
 batch.computeBoundingSphere();batch.receiveShadow=true;
 const tuft=new T.LOD();
 tuft.position.copy(anchor).sub(new T.Vector3().fromArray(origin));
 tuft.addLevel(batch,0);
 tuft.addLevel(new T.Group(),68,.2);
 return tuft;
}

export async function buildStationGardens(T,track,ground,{low=false,scan=true}={}){
 const group=new T.Group();
 group.name='Railway Quarter / tree-lined walks';
 const banks=stationBanks(track,ground);
 const sectors=new Map();
 for(const bed of banks){
  const cell=Math.floor(bed.a/126);
  if(!sectors.has(cell))sectors.set(cell,[]);
  sectors.get(cell).push(bed);
 }
 const materials={
  stone:portConcreteFinish(T),
  verge:new T.MeshStandardMaterial({name:'Railway / salt grass and mulch',vertexColors:true,
    side:T.DoubleSide,roughness:.94,envMapIntensity:.47})
 };
 materials.stone.side=T.DoubleSide;
 const loads=scan?await Promise.allSettled([
  shoreTree(T),streetAtlas(T),
  low?null:materials.stone.userData.loadScan(),
  streetAtlas(T,'port-industrial/street-tree-bark.webp'),
  low?null:cutGrass(),low?null:coastalTexture(T,'verge-grass.webp'),
  low?null:coastalTexture(T,'path-color.webp',true,true)
 ]):[];
 const parts=loads[0]?.value,map=loads[1]?.value;
 const bark=loads[3]?.value;
 const clump=loads[4]?.value,blades=loads[5]?.value,earth=loads[6]?.value;
 if(earth){
  materials.verge.map=earth;
  materials.verge.color.setRGB(2.1,2.25,1.8);
 }
 const grass=clump&&blades?new T.MeshStandardMaterial({
  name:'Station / scanned grass',map:blades,roughness:.94,envMapIntensity:.51,side:T.DoubleSide,
  alphaTest:.29,alphaToCoverage:true,forceSinglePass:true
 }):null;
 const bodies=parts&&map?[
  new T.MeshStandardMaterial({vertexColors:true,map:bark??null,color:bark?0xd4cab5:0x716455,roughness:.88,side:T.DoubleSide}),
  new T.MeshStandardMaterial({vertexColors:true,map,side:T.DoubleSide,alphaTest:.25,
   roughness:.94,alphaToCoverage:!low,forceSinglePass:true,envMapIntensity:.38})
 ]:null;
 if(bodies)lightFoliage(T,bodies[1],{center:2.74,spread:1.9,transmission:.23});
 const pose=new T.Object3D(),tint=new T.Color();
 for(const rows of sectors.values()){
  const p=track.sample(.5*(rows[0].a+rows.at(-1).b)),origin=[p.x,p.y,p.z];
  const panel=new T.LOD();
  panel.name='Meridian / station street '+rows[0].a;
  panel.position.fromArray(origin);
  const path=streetPiece(T,materials,rows,origin,low);
  if(grass)for(const bed of rows)path.add(plantGrass(T,bed,clump,grass,origin));
  const plants=rows.flatMap(row=>row.plants);
  if(bodies)for(const [i,material] of bodies.entries()){
   const batch=new T.InstancedMesh(parts[i],material,plants.length);
   for(const [index,{x,y,z,h,yaw,stretch}] of plants.entries()){
    const size=h/5.0;
    pose.position.set(x-p.x,y-p.y,z-p.z);
    pose.rotation.set(.043*Math.cos(yaw),yaw,.054*Math.sin(yaw),'YXZ');
    pose.scale.set(size*stretch,size,size*(1.03-.11*Math.sin(yaw*.52)));
    pose.updateMatrix();
    batch.setMatrixAt(index,pose.matrix);
    if(i)batch.setColorAt(index,tint.setHex([0xcdcd99,0xcac998,0xdacad0,0xc9cfac,0xb3b47c][index%5]));
   }
   batch.name=panel.name+(i?' / shaded canopy':' / park branches');
   if(!i)registerTrunks(batch);
   batch.castShadow=!low;batch.receiveShadow=true;
   batch.computeBoundingSphere();
   path.add(batch);
  }
  panel.addLevel(path,0);
  panel.addLevel(new T.Group(),low?253:367,.14);
  group.add(panel);
 }
 return group;
}
