// Blender-built render panels. Wheels, lamp circuits, the chassis and the
// original stream remain shared with the other quality / vehicle paths.
import {vehicleStream,decodeVehicleRows} from '../geometry-stream.mjs';
import meta from './meta.mjs';

export function readPanels(T,source){
 const view=new DataView(source.buffer,source.byteOffset,source.byteLength);
 if(source.length<28||view.getUint32(0)!==0x46343042)throw Error('F40 panel header');
 const pieces=new Map(),rows=[];
 let cursor=4;
 for(let k=0;k<2;k++){
  const id=view.getUint32(cursor,true),n=view.getUint32(cursor+4,true),count=view.getUint32(cursor+8,true);
  if(pieces.has(id)||meta.entries[id]?.[1]!==0||n<3||n>65535||count<3||count>400000||count%3)
   throw Error('Invalid F40 panel size');
  const start=cursor+12,index=start+n*12,shade=index+2*count;
  cursor=shade+4*n;
  if(cursor>source.length)throw Error('Incomplete F40 panel');
  rows.push([start,n,6,2],[index,count,1,2]);
  pieces.set(id,{start,index,shade,n,count});
 }
 if(cursor!==source.length)throw Error('Unexpected trailing panel bytes');
 const raw=decodeVehicleRows(source,rows);
 const panels=new Map();
 for(const [id,{start,index,shade,n,count}] of pieces){
  const geometry=new T.BufferGeometry();
  const pos=new Float32Array(n*3),normal=new Int16Array(n*3);
  const data=new DataView(raw);
  for(let i=0;i<n;i++)for(let d=0;d<3;d++){
   pos[i*3+d]=data.getInt16(start+12*i+2*d,true)*.0001;
   normal[i*3+d]=data.getInt16(start+12*i+2*d+6,true);
  }
  const triangles=new Uint16Array(raw.slice(index,shade));
  for(const k of triangles)if(k>=n)throw Error('F40 panel vertex index');
  geometry.setIndex(new T.BufferAttribute(triangles,1));
  geometry.setAttribute('position',new T.BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  geometry.setAttribute('panelAccess',new T.BufferAttribute(new Uint8Array(raw,shade,n),1,true));
  geometry.setAttribute('panelDirection',new T.BufferAttribute(new Int8Array(raw,shade+n,3*n),3,true));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  geometry.userData.f40Panel=id;
  geometry.name=id===7?'F40 / profiled front assembly':'F40 / profiled rear assembly';
  panels.set(id,geometry);
 }
 return panels;
}

function cavityTransfer(material){
 const old=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(s,r){
  old.call(this,s,r);
  const transfer='varying vec4 panelOpening;\n';
  s.vertexShader='attribute float panelAccess;attribute vec3 panelDirection;\n'+transfer+
   s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    panelOpening=vec4(normalMatrix*panelDirection,panelAccess);`);
  s.fragmentShader=transfer+s.fragmentShader.replace('#include <aomap_fragment>',`
   #include <aomap_fragment>
   // Retain the light in open paint. A recessed panel can see its own
   // surroundings in the environment probe only through its visible aperture.
   float f40Sky=clamp(panelOpening.w,0.,1.);
   reflectedLight.indirectDiffuse*=mix(.20,1.,f40Sky);
   vec3 aperture=normalize(panelOpening.xyz);
   float specularAngle=dot(reflect(-normalize(vViewPosition),normal),aperture);
   float boundary=.92-1.4*f40Sky;
   float f40Gloss=smoothstep(boundary-.23,boundary+.22,specularAngle);
   reflectedLight.indirectSpecular*=f40Sky*mix(.25,1.,f40Gloss);
   #ifdef USE_CLEARCOAT
     clearcoatSpecularIndirect*=f40Sky*f40Gloss;
     #if NUM_DIR_LIGHTS > 0
       float opening=dot(aperture,directionalLights[0].direction);
       float passSun=smoothstep(boundary-.10,boundary+.20,opening);
       clearcoatSpecularDirect*=passSun;
       reflectedLight.directSpecular*=mix(.28,1.,passSun);
     #endif
   #endif
  `);
 };
 material.customProgramCacheKey=()=>key+'|f40-panel-sky';
 material.needsUpdate=true;
}
export async function loadPanels(T){
 const raw=await vehicleStream(new URL('./coachwork.bin.gz',import.meta.url),2500000);
 const panels=readPanels(T,raw);
 return car=>{
  if(car.model!=='f40')return;
  const treated=new Set();
  car.root.traverse(o=>{
   const surface=panels.get(o.geometry?.userData.f40Panel);
   if(!surface)return;
   o.geometry=surface;
   if(!treated.has(o.material)){cavityTransfer(o.material);treated.add(o.material);}
  });
 };
}
