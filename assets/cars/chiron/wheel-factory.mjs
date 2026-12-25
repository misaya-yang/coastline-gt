// Coastline GT original Classique wheel geometry, authored in Blender.
// Bugatti Newsroom, Aluminium wheels as a Bugatti invention (2019) and the
// 2016 Geneva premiere technical release guided the proportions. No photo,
// donor wheel triangles or outside texture ships in the geometry archive.
// https://newsroom.bugatti.com/en/press-releases/aluminium-wheels-as-a-bugatti-invention
// https://newsroom.bugatti.com/en/press-releases/geneva-international-motor-show-2016
// The axle positions and original rolling radii are unchanged. The narrowed
// front casing retains the outer face and is centred 31.5 mm outboard of its
// original steering pivot (rear 9 mm). Workshop kits read the casing bounds.
import {decodeVehicleRows,vehicleStream} from '../geometry-stream.mjs';

const file=new URL('./wheel-classique.bin.gz',import.meta.url);
const caches=new WeakMap();
const finishes={
 rim:['Classique forged wheel barrel and Y spokes',0x213751,.60,.34],
 face:['Classique diamond-cut spoke faces and rim lip',0xc3cbd1,.83,.265],
 badge:['Classique raised centre emblem',0xcecfd1,.68,.31],
 hardware:['Classique recessed bolts and centre cap',0x333943,.63,.35],
 tyre:['Pilot Sport Cup 2 tyre rubber',0x232429,.01,.86],
 disc:['Drilled carbon ceramic brake disc',0x898681,.22,.58],
 hat:['Floating disc hat',0x4d515b,.64,.44],
 bolts:['Recessed disc drive bolts',0x717077,.65,.38],
 caliper:['French blue monobloc brake caliper',0x3179b0,.35,.335],
 fittings:['Nitrided bridge unions',0x70777b,.65,.42]
};
const moving=['rim','face','badge','hardware','tyre','disc','hat','bolts'];
const fixed=['caliper','fittings'];

function wheelMesh(T,view,at,count,indices,countIndices,side,stamp){
 const positions=new Float32Array(3*count),normals=new Int16Array(3*count);
 const flipZ=stamp&&side<0?-1:1;
 for(let i=0;i<count;i++){
  const start=at+12*i,output=3*i;
  positions[output]=side*view.getInt16(start,true)/20000;
  positions[output+1]=view.getInt16(start+2,true)/20000;
  positions[output+2]=flipZ*view.getInt16(start+4,true)/20000;
  normals[output]=side*view.getInt16(start+6,true);
  normals[output+1]=view.getInt16(start+8,true);
  normals[output+2]=flipZ*view.getInt16(start+10,true);
 }
 const list=new Uint16Array(countIndices),flip=side*flipZ<0;
 for(let i=0;i<countIndices;i+=3){
  const offset=indices+i*2;
  const a=view.getUint16(offset,true),b=view.getUint16(offset+2,true),c=view.getUint16(offset+4,true);
  if(a>=count||b>=count||c>=count)throw Error('Invalid Classique wheel index');
  list[i]=a;list[i+1]=flip?c:b;list[i+2]=flip?b:c;
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(positions,3));
 g.setAttribute('normal',new T.BufferAttribute(normals,3,true));
 g.setIndex(new T.BufferAttribute(list,1));g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}

async function wheelGeometries(T){
 const bytes=await vehicleStream(file,1024*1024);
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getUint32(0)!==0x43485732)throw Error('Wrong Classique wheel asset header');
 const decoder=new TextDecoder(),parts=new Map(),rows=[],entries=[],count=view.getUint16(4,true);
 let offset=6;
 for(let i=0;i<count;i++){
  const width=view.getUint8(offset),vertices=view.getUint32(offset+1,true),indices=view.getUint32(offset+5,true);
  offset+=9;
  const label=decoder.decode(bytes.subarray(offset,offset+width));
  offset+=width;
  const end=offset+vertices*12+indices*2;
  if(!vertices||vertices>65535||!indices||indices%3||end>bytes.length||entries.some(entry=>entry.label===label)){
   throw Error('Invalid Classique wheel mesh');
  }
  const pointer=offset+vertices*12;
  rows.push([offset,vertices,6,2],[pointer,indices,1,2]);
  entries.push({label,offset,vertices,pointer,indices});
  offset=end;
 }
 if(offset!==bytes.length)throw Error('Unexpected Classique wheel asset tail');
 const decoded=new DataView(decodeVehicleRows(bytes,rows));
 for(const {label,offset,vertices,pointer,indices} of entries){
  const stamp=label.endsWith(':badge');
  parts.set(label,[
   wheelMesh(T,decoded,offset,vertices,pointer,indices,1,stamp),
   wheelMesh(T,decoded,offset,vertices,pointer,indices,-1,stamp)
  ]);
 }
 for(const axle of ['front','rear'])for(const name of [...moving,...fixed]){
  if(!parts.has(axle+':'+name))throw Error('Missing Classique wheel component');
 }
 return parts;
}

export async function loadFactoryWheels(T){
 if(!caches.has(T)){
  caches.set(T,wheelGeometries(T).catch(error=>{caches.delete(T);throw error;}));
 }
 const geometries=await caches.get(T);
 const materials=Object.fromEntries(Object.entries(finishes).map(([key,[name,color,metalness,roughness]])=>[
  key,new T.MeshStandardMaterial({name,color,metalness,roughness,envMapIntensity:key==='disc'?.57:.82,
   side:key==='badge'?T.DoubleSide:T.FrontSide})
 ]));
 materials.rim.userData.coastWorkshopPaint='wheels';
 materials.caliper.userData.coastWorkshopPaint='calipers';
 return {mount(key,parent){
  const axle=key.startsWith('f')?'front':'rear',side=key[1]==='r'?1:0;
  for(const part of key.endsWith('fix')?fixed:moving){
   const g=geometries.get(axle+':'+part)[side],m=materials[part];
   const mesh=new T.Mesh(g,m);
   mesh.name='Chiron / '+m.name;
   mesh.castShadow=part==='tyre';mesh.receiveShadow=true;
   parent.add(mesh);
  }
 }};
}
