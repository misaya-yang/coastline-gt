// CC-BY-4.0 Black Snow; source and modifications in CREDITS.md.
import meta from './meta.mjs';
import {unpackStream} from '../geometry-stream.mjs';
import {finishF40Materials} from './finish.mjs';
import {refitF40Rear,makeF40RearFittings} from './rear-panel.mjs';
import {refitF40Front,makeF40FrontFittings} from './front-lights.mjs';
import {mountTwoSeatCabin,refitDetailedCabin} from '../two-seat-interiors.mjs';
import {mountDriverWheel,separateDriverWheel} from '../steering-wheel-mount.mjs';
import {loadBaseRear} from './coachwork.mjs';

const cache=new WeakMap();
const shadowSlots=new Set([0,2,5,16,17,19,21,27]);

async function geometry(T){
 if(cache.has(T))return cache.get(T);
 const task=(async()=>{
  const url=new URL('./model.bin.gz',import.meta.url);
  // The rear clamshell, grille and red lenses are supplied by the local remesh.
  const parts=meta.entries.filter(([key,mat],id)=>id!==8&&(key!=='body'||(mat!==13&&mat!==28)));
  const rows=[];
  for(const [,,v,n,i,l] of parts)rows.push([v,n,6,2],[i,l,1,2]);
  const [buffer,rear]=await Promise.all([unpackStream(url,rows,meta.rawBytes),loadBaseRear(T)]);
  const groups={};
  for(const [key,mat,v,n,i,l] of parts){
   const packed=new Int16Array(buffer,v,n*6);
   const pos=new Float32Array(n*3),norm=new Int16Array(n*3);
   for(let vertex=0;vertex<n;vertex++){
    for(let axis=0;axis<3;axis++){
     pos[vertex*3+axis]=packed[vertex*6+axis]*.0001;
     norm[vertex*3+axis]=packed[vertex*6+axis+3];
    }
   }
   const mesh=new T.BufferGeometry();
   if(mat===0)mesh.userData.f40Panel=meta.entries.findIndex(entry=>entry[2]===v);
   mesh.setAttribute('position',new T.BufferAttribute(pos,3));
   mesh.setAttribute('normal',new T.BufferAttribute(norm,3,true));
   mesh.setIndex(new T.BufferAttribute(new Uint16Array(buffer,i,l),1));
   mesh.computeBoundingBox();
   mesh.computeBoundingSphere();
   (groups[key]??=[]).push([mesh,mat]);
  }
  groups.body.push([rear,0]);
  groups.body=refitF40Rear(T,groups.body);
  const front=refitF40Front(T,groups.body);
  const {body,wheel}=separateDriverWheel(T,'f40',refitDetailedCabin(T,'f40',front.body));
  groups.body=body;
  return {groups,front,wheel};
 })();
 cache.set(T,task);
 try{return await task}
 catch(error){cache.delete(T);throw error}
}

export async function loadF40(T){
 const {groups,front,wheel}=await geometry(T),{materials,frontTyre}=finishF40Materials(T,meta.materials);
 function mount(key,parent){
  for(const [geometry,slot] of groups[key]??[]){
   const material=slot===27&&key.startsWith('f')?frontTyre:materials[slot];
   const mesh=new T.Mesh(geometry,material);
   mesh.name='F40 / '+material.name;
   // The floor and cockpit still cast shadows through the vents and acrylic.
   mesh.castShadow=!material.transparent&&shadowSlots.has(slot);
   if(slot===16||slot===5)material.shadowSide=T.DoubleSide;
   mesh.receiveShadow=!material.transparent;
   if(slot===14)mesh.renderOrder=2;
   parent.add(mesh);
  }
  if(key==='body'){
   parent.add(makeF40RearFittings(T),makeF40FrontFittings(T,front));
   mountTwoSeatCabin(T,'f40',parent,groups.body);
   mountDriverWheel(T,'f40',parent,wheel,materials);
  }
 }
 const {corners}=meta;
 const axles=['front','rear'].map(axle=>{
  const pair=corners.filter(c=>c.axle===axle);
  return {z:pair[0].xyz[2],halfTrack:pair.reduce((sum,c)=>sum+Math.abs(c.xyz[0]),0)/2,r:pair[0].r};
 });
 return {
  corners,brakes:[materials[28]],reverse:[materials[31]],wheelBase:axles[0].z-axles[1].z,
  halfTrack:(axles[0].halfTrack+axles[1].halfTrack)/2,footprint:{length:4.52,width:2.11,model:'f40',axles},
  mount,mountCaliper(c,p){mount(c.id+'fix',p)},exhaust:[0,.293,-2.18]
 };
}
