import {decodeHarunaStrata} from './strata.mjs';
import {eastRibs} from './east-basin-plan.mjs';

const easternCut={
 anchors:eastRibs,stem:'east-ribs',label:'Haruna east / bedded lava escarpment',
};

export function installHarunaEastRibs(T,group,ground,material,low){
 return mountHarunaLavaFaces(T,group,ground,material,low,easternCut);
}

export function mountHarunaLavaFaces(T,group,ground,material,low,{anchors,stem,label}){
 const meshes=[];
 let pending;
 return camera=>{
  const p=camera.position;
  if(!pending&&anchors.some(([x,z])=>Math.hypot(x-p.x,z-p.z)<175)){
   const tier=low?'low':'high';
   const source=new URL('./'+stem+'-'+tier+'.bin.gz',import.meta.url);
   pending=fetch(source,{signal:AbortSignal.timeout(12000)}).then(async response=>{
    if(!response.ok)throw Error(label+' HTTP '+response.status);
    const raw=await response.arrayBuffer(),magic=new Uint8Array(raw,0,2);
    const bytes=magic[0]===31&&magic[1]===139?await new Response(
     new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():raw;
    for(const geometry of decodeHarunaStrata(T,bytes,ground,{contact:true})){
     const mesh=new T.Mesh(geometry,material);
     mesh.name=label;
     mesh.userData.lavaFace=true;
     mesh.receiveShadow=true;mesh.castShadow=!low;mesh.visible=false;
     group.add(mesh);meshes.push(mesh);
    }
   }).catch(error=>console.warn(label+' scan unavailable',error));
  }
  for(const mesh of meshes){
   const {center,radius}=mesh.geometry.boundingSphere;
   mesh.visible=center.distanceTo(p)<radius+(low?103:140);
  }
 };
}
