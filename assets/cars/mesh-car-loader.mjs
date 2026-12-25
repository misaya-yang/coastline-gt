// R8 and AMG GT use the same indexed-mesh format and release locally authored finishes.
import {unpackStream} from './geometry-stream.mjs';
import {finishTailOptics} from './tail-optics.mjs';
import {coachwork} from './surface-finish.mjs';
import {mountTwoSeatCabin,finishCabinGlass} from './two-seat-interiors.mjs';

export function createMeshCarLoader(meta, modelURL,{finishBody,finishMaterials}={}){
  const cache=new WeakMap();
  async function geometry(T){
   if(cache.has(T))return cache.get(T);
   const p=(async()=>{const rows=[];for(const [key,mat,a,n,b,l]of meta.entries)rows.push([a,n,6,2],[b,l,1,2]);
    const ab=await unpackStream(modelURL,rows,meta.rawBytes),sets={};
    for(const [key,mat,a,n,b,l]of meta.entries){const q=new Int16Array(ab,a,n*6),pos=new Float32Array(n*3),norm=new Int16Array(n*3);
     for(let i=0;i<n;i++)for(let c=0;c<3;c++){pos[i*3+c]=q[i*6+c]*.0001;norm[i*3+c]=q[i*6+3+c]}
     const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(norm,3,true));geo.setIndex(new T.BufferAttribute(new Uint16Array(ab,b,l),1));geo.computeBoundingBox();geo.computeBoundingSphere();(sets[key]??=[]).push([geo,mat])}
    splitMirrorGlass(T, sets.body);
   finishBody?.(T,sets.body);
   return sets})();cache.set(T,p);try{return await p}catch(e){cache.delete(T);throw e}
  }
  return async function loadCar(T,{progressive=false}={}){
   const sets=await geometry(T),mats={};for(const [name,[c,metal,rough,coat,em,intensity]]of Object.entries(meta.materials)){
    const props={name:meta.model+' / '+name,color:c,metalness:metal,roughness:rough,side:T.DoubleSide};
    if(name==='lens')Object.assign(props,{transparent:true,opacity:.13,depthWrite:false,forceSinglePass:true});
    if(name==='stop')Object.assign(props,{metalness:.085,roughness:.36});
    if(meta.model==='r8'&&name==='chrome')Object.assign(props,{color:0x808285,roughness:.31});
    if(name==='coat')Object.assign(props,{metalness:.39,roughness:.34,shadowSide:T.BackSide});
    if(name==='glass')Object.assign(props,{color:meta.model==='r8'?0x3d484a:0x374349,
     metalness:0,roughness:.121,ior:1.51,specularIntensity:.88,
     transparent:true,opacity:meta.model==='r8'?.47:.49,depthWrite:false,side:T.FrontSide});
    if(em!==undefined){props.emissive=em;props.emissiveIntensity=intensity}
    const clearcoat=name==='glass'?0:coat;
    mats[name]=coat?new T.MeshPhysicalMaterial({...props,clearcoat,clearcoatRoughness:.15}):new T.MeshStandardMaterial(props);
   }
   mats.mirror=new T.MeshStandardMaterial({name:meta.model+' / silvered mirror',
    color:0x8d9ca0,metalness:.92,roughness:.125});
   coachwork(mats.coat,meta.model);
   finishTailOptics(mats.stop,meta.model);
   if(finishMaterials)finishMaterials(mats);
   else finishCabinGlass(mats.glass,meta.model);
   function mount(key,p){if(key==='body')mountTwoSeatCabin(T,meta.model,p);for(const [geo,m]of sets[key]??[]){const o=new T.Mesh(geo,mats[m]);o.name=meta.model+' / '+key+' / '+m;o.castShadow=meta.cast.includes(m);o.receiveShadow=true;p.add(o)}}
   const {corners,footprint}=meta;return {corners,mount,mountCaliper(c,p){mount(c.id+'fix',p)},footprint,wheelBase:footprint.axles[0].z-footprint.axles[1].z,halfTrack:(footprint.axles[0].halfTrack+footprint.axles[1].halfTrack)*.5,brakes:[mats.stop],reverse:[mats.reverse],exhaust:meta.exhaust};
  };
}

// The parts arrive batched by the donor's original finish. The door mirror
// faces share the same source mesh as the windows, but need a silver backing.
function splitMirrorGlass(T,body){
 for(const part of [...body]){
  const [geo,material]=part;
  if(material!=='glass')continue;
  const p=geo.attributes.position,windows=[],mirrors=[],indices=geo.index.array;
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2];
   const centerX=(p.getX(a)+p.getX(b)+p.getX(c))/3;
   const centerY=(p.getY(a)+p.getY(b)+p.getY(c))/3;
   const centerZ=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
   const pane=Math.abs(centerX)>.874&&centerY>.75&&centerZ>-.36&&centerZ<.98;
   (pane?mirrors:windows).push(a,b,c);
  }
  if(!mirrors.length)continue;
  geo.setIndex(windows);
  const mirror=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(geo.attributes))mirror.setAttribute(name,attribute);
  mirror.setIndex(mirrors);
  mirror.boundingBox=geo.boundingBox;
  mirror.boundingSphere=geo.boundingSphere;
  body.push([mirror,'mirror']);
 }
}
