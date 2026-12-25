import {loadAlderFloorScans} from '../alder-floor.mjs';
import {alderLitter} from '../alder-ground.mjs';
import {alderCreek,alderWater} from '../alder-ridge.mjs';
import {coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';

const TAU=2*Math.PI;
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
// Truss approach gets shallower, gravel-sorted tails. The outer bend has
// thicker debris under the firs. Stations, lateral offsets and spans are metres.
const banks=[
 [[4250,-1,13.8,10.5,2.8],[4269,-1,17.9,6.9,3.2],[4241,1,12.5,5.1,2.9],[4260,1,17.3,8.4,3.4]],
 [[4536,1,14.6,9.7,4.2],[4559,1,16.7,5.4,3.9],[4544,-1,14.8,8.3,3.1],[4567,-1,18.9,6.1,3.7]]
];
const stoneTint=[0xbeb5a5,0xa5a69a,0xa9ac9b,0x918d7d];
const woodTint=[0x928676,0xac9f8e,0xb9a594,0x9f9d89];

export function forestRoadsideSites(track,ground,datum,low){
 if(track.layout!=='grand'||track.circuitId!=='forest')return [];
 return banks.map((bank,zone)=>{
  const stone=[[],[],[]],wood=[[],[],[]],soil=[];
  function seat(x,z,radius){
   if(datum.near(x,z).d<track.width+4.3+radius)return null;
   const y=ground(x,z);
   if(Math.abs(z-alderCreek(x))<9&&y<alderWater(x)+.32)return null;
   const dx=(ground(x+.45,z)-ground(x-.45,z))/.90;
   const dz=(ground(x,z+.45)-ground(x,z-.45))/.90;
   if(!Number.isFinite(y)||Math.hypot(dx,dz)>.86)return null;
   return {x,y,z,dx,dz};
  }
  for(const [station,side,offset,length,depth] of bank){
   const r=random(station*9328),p=track.sample(station);
   const x=p.x+Math.cos(p.yaw)*offset*side,z=p.z-Math.sin(p.yaw)*offset*side;
   const bed=seat(x,z,1);
   if(!bed||!track.hasRail(station,side))continue;
   const az=p.yaw+side*(zone?.32:.14),fx=Math.sin(az),fz=Math.cos(az);
   soil.push({...bed,fx,fz,depth,length,station});
   for(let n=0;n<(zone?19:18);n++){
    const u=(r()-.5)*2,v=(r()-.5)*2;
    const X=x+u*fx*length+fz*v*depth,Z=z+u*fz*length-fx*v*depth;
    const large=n<2,scan=zone?n%4===2:n%5===3;
    const prominent=n===(zone?2:3);
    const species=Math.floor(r()*3),scale=scan?(prominent?1.06:.70)+r()*.54:large?.76+.57*r():.16+.53*r()**1.8;
    const where=seat(X,Z,scale*.7);
    const angle=scan?az+side*(.16+.80*r()):r()*TAU;
    const tint=(scan?woodTint:stoneTint)[Math.floor(r()*4)];
    if(!where||low&&!large&&!prominent&&n%3===2)continue;
    const batch=scan?wood:stone;
    batch[species].push({...where,angle,tint,scale});
   }
  }
  return {stone,wood,soil,zone};
 });
}

function duffGeometry(T,patches,ground,datum,width){
 const position=[],color=[],uv=[],index=[],tone=new T.Color();
 for(const {x,z,fx,fz,length,depth,station,contact=false} of patches){
  const count=contact?8:20;
  const first=position.length/3,r=random(station);
  const edges=Array.from({length:count},()=>.81+r()*.23);
  function vertex(s,d,alpha,rim){
   const X=x+fx*s+fz*d,Z=z+fz*s-fx*d;
   const clearance=datum.near(X,Z).d-width-4.15;
   const fade=Math.max(0,Math.min(1,clearance/.8));
   position.push(X,ground(X,Z)+(contact?.034:.022)+.011*(1-rim),Z);
   uv.push((X*.968+Z*.249)/2.4,(Z*.968-X*.249)/2.4);
   tone.setHex(contact?0x716557:station<4400?0xa29880:0x9a907b).multiplyScalar(.92+.25*r());
   color.push(tone.r,tone.g,tone.b,fade*alpha);
  }
  vertex(0,0,contact?.74:.82,0);
  for(const [ring,step] of [.33,.64,1].entries()){
   const start=first+1+ring*count;
   for(let n=0;n<count;n++){
    const a=n*TAU/count,k=edges[n]*step;
    vertex(Math.cos(a)*length*k,Math.sin(a)*depth*k,ring===2?0:ring===0?.74:.41,step);
    const next=start+(n+1)%count,here=start+n;
    if(ring===0)index.push(first,here,next);
    else index.push(here-count,here,next,here-count,next,next-count);
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(color,4));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(index);
 geo.computeVertexNormals();
 return geo;
}

async function branchGeometry(T,variant,tier){
 const file=`drainwood-${variant}-${tier}.geo`;
 const response=await fetch(new URL(file,import.meta.url),{signal:AbortSignal.timeout(17000)});
 if(!response.ok)throw Error(file+' HTTP '+response.status);
 return decodeCoastalGeometry(T,await response.arrayBuffer());
}

export async function installForestRoadside(T,parent,{track,groundY,datum,low,weather}){
 const ground=groundY.rendered||groundY;
 const zones=forestRoadsideSites(track,ground,datum,low);
 if(!zones.length)return;
 const litter=alderLitter(T);
 const [[,,...stone],wood,woodColor,woodNormal]=await Promise.all([
  loadAlderFloorScans(T),
  Promise.all(['a','b','c'].map(variant=>branchGeometry(T,variant,low?'low':'high'))),
  coastalTexture(T,'woodland-v98/drainwood-color.webp'),
  low?null:coastalTexture(T,'woodland-v98/drainwood-normal.webp',false),
  litter.ready
 ]);
 const wet=weather==='rain';
 const rockMat=new T.MeshStandardMaterial({map:stone[3],normalMap:low?null:stone[4],
  roughness:wet?.85:.96,normalScale:new T.Vector2(.40,.40),envMapIntensity:.26});
 const woodMat=new T.MeshStandardMaterial({map:woodColor,normalMap:woodNormal,
  roughness:wet?.88:.98,normalScale:new T.Vector2(.53,.53),envMapIntensity:.23});
 const soilMat=new T.MeshStandardMaterial({map:litter.maps.alderLitterColor.value,
  roughness:.99,envMapIntensity:.18,vertexColors:true,transparent:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 const p=new T.Object3D(),up=new T.Vector3(0,1,0),axis=new T.Vector3(),rotation=new T.Quaternion(),tint=new T.Color();
 function deposit(group,rows,geometry,material,branch){
  if(!rows.length)return;
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  const box=geometry.boundingBox;
  const stoneWidth=Math.max(box.max.x-box.min.x,box.max.z-box.min.z);
  for(const [i,item] of rows.entries()){
   const k=branch?item.scale:item.scale/stoneWidth;
   axis.set(-item.dx,1,-item.dz).normalize();
   p.quaternion.setFromUnitVectors(up,axis).multiply(rotation.setFromAxisAngle(up,item.angle));
   p.position.set(item.x,item.y-(branch?.024:.13)*item.scale-box.min.y*k,item.z);
   p.scale.set(k,k,k);
   p.updateMatrix();
   mesh.setMatrixAt(i,p.matrix);
   mesh.setColorAt(i,tint.setHex(item.tint));
  }
  mesh.name=branch?'Scanned broken timber in ditch':'Scanned moraine cobbles';
  mesh.receiveShadow=true;
  mesh.computeBoundingSphere();
  group.add(mesh);
 }
 for(const {stone:rocks,wood:branches,soil,zone} of zones){
  if(!soil.length)continue;
  const anchor=soil[0],lod=new T.LOD();
  lod.position.set(anchor.x,anchor.y,anchor.z);
  const group=new T.Group();
  group.position.copy(lod.position).negate();
  group.name=zone===0?'Forest / truss approach gravel fans':'Forest / south drainage and storm debris';
  const contact=[];
  if(!low){
   for(const row of rocks.flat())if(row.scale>.46)contact.push({...row,station:soil[0].station,contact:true,
    fx:Math.sin(row.angle),fz:Math.cos(row.angle),length:row.scale*.57,depth:row.scale*.40});
   for(const row of branches.flat())if(row.scale>.83)contact.push({...row,station:soil[0].station,contact:true,
    fx:Math.sin(row.angle),fz:Math.cos(row.angle),length:row.scale*.55,depth:row.scale*.15});
  }
  const bed=new T.Mesh(duffGeometry(T,[...soil,...contact],ground,datum,track.width),soilMat);
  bed.name='Forest / silt and leaf duff';
  bed.receiveShadow=true;
  group.add(bed);
  for(let i=0;i<3;i++){
   deposit(group,rocks[i],stone[i],rockMat,false);
   deposit(group,branches[i],wood[i],woodMat,true);
  }
  lod.addLevel(group,0);
  lod.addLevel(new T.Group(),low?99:145,.10);
  parent.add(lod);
 }
}
