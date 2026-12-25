import {outcropCatalog} from './catalog.mjs';

const caches=new WeakMap();
export {outcropCatalog};

export function decodeOutcrop(T,buffer){
 const view=new DataView(buffer);
 if(view.byteLength<20||view.getUint32(0)!==0x4d534f31)throw Error('Invalid Mesa outcrop signature');
 const count=view.getUint32(4,true),length=view.getUint32(8,true),width=view.getUint32(12,true),extent=view.getFloat32(16,true);
 if(!count||count>160000||!length||length%3||length>960000||(width!==2&&width!==4)
  ||!(extent>=1&&extent<9)||20+count*13+length*width!==view.byteLength)throw Error('Invalid Mesa outcrop lanes');
 const p=new Float32Array(count*3),n=new Int8Array(count*3),uv=new Uint16Array(count*2);
 let at=20;
 for(let i=0;i<count;i++){
  for(let j=0;j<3;j++,at+=2)p[i*3+j]=view.getInt16(at,true)*extent/32767;
  for(let j=0;j<3;j++,at++)n[i*3+j]=view.getInt8(at);
  for(let j=0;j<2;j++,at+=2)uv[i*2+j]=view.getUint16(at,true);
 }
 const indices=width===2?new Uint16Array(length):new Uint32Array(length);
 for(let i=0;i<length;i++,at+=width){
  const index=width===2?view.getUint16(at,true):view.getUint32(at,true);
  if(index>=count)throw Error('Invalid Mesa outcrop index');
  indices[i]=index;
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('normal',new T.BufferAttribute(n,3,true));
 g.setAttribute('uv',new T.BufferAttribute(uv,2,true));
 g.setIndex(new T.BufferAttribute(indices,1));
 g.computeBoundingBox();
 g.computeBoundingSphere();
 return g;
}
async function meshURL(T,url){
 const response=await fetch(url,{signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw Error('Mesa mesh HTTP '+response.status+' '+url.pathname);
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
 return decodeOutcrop(T,await new Response(stream).arrayBuffer());
}
async function photograph(T,file,albedo,low,root){
 const t=await new T.TextureLoader().loadAsync(new URL(file,root).href);
 t.name=file;
 t.colorSpace=albedo?T.SRGBColorSpace:T.NoColorSpace;
 t.flipY=false; // GLTF's top-origin UVs were retained verbatim.
 t.anisotropy=low?4:8;
 return t;
}
function entryCache(T){
 let c=caches.get(T);
 if(!c){c=new Map();caches.set(T,c);}
 return (key,load)=>{
  if(!c.has(key))c.set(key,Promise.resolve().then(load).catch(e=>{c.delete(key);throw e;}));
  return c.get(key);
 };
}

/**
 * IDs select scan groups in the catalog. The rocks-01 group exposes four
 * individually centered stones sharing their original photograph and material.
 * All parts use Y-up, lowest vertex at 0 and maximum X/Z span of 1 unit.
 * For scan-local orientation and calibrated scale use the source axes and
 * Math.max(sourceSize[0], sourceSize[2]) respectively.
 */
export async function loadOutcrops(T,{ids,far=true,low=false,root=import.meta.url,catalog=outcropCatalog}={}){
 const pick=entryCache(T),cache=(key,load)=>pick(root+'|'+key,load);
 const requested=new Set(ids??catalog.map(o=>o.id));
 const groups=catalog.filter(o=>requested.has(o.id));
 if(groups.length!==requested.size)throw Error('Unknown Mesa outcrop group: '+[...requested].filter(id=>!groups.some(o=>o.id===id)).join(', '));
 const rows=await Promise.all(groups.map(async group=>{
  const material=cache(group.id+':material:'+low,async()=>{
   const files=low?group.maps.map(file=>file.replace(/\.webp$/,'-low.webp')):group.maps;
   const [map,normalMap,arm]=await Promise.all(files.map((file,i)=>photograph(T,file,i===0,low,root)));
   return new T.MeshStandardMaterial({name:'Mesa photogrammetry / '+group.id,map,normalMap,roughnessMap:arm,aoMap:arm,
    aoMapIntensity:.83,roughness:1,metalness:0,side:T.DoubleSide});
  });
  return Promise.all(group.parts.map(async part=>{
   const source=low?part.far:part.near;
   const geometry=cache(source,()=>meshURL(T,new URL(source,root)));
   const farGeometry=low?geometry:far?cache(part.far,()=>meshURL(T,new URL(part.far,root))):null;
   const [g,m,l]=await Promise.all([geometry,material,farGeometry]);
   return {id:part.id,group:group.id,kind:group.kind,sourceSize:part.sourceSize,geometry:g,material:m,farGeometry:l,
    triangles:low?part.farTriangles:part.triangles,farTriangles:part.farTriangles};
  }));
 }));
 return rows.flat();
}
