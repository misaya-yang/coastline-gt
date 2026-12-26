import {coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';

// Both the original estuary and the station avenue use the same branch
// and spray geometry. A failed optional fetch can be retried after reload.
const shared=new WeakMap();
export function shoreTree(T){
 if(!shared.has(T))shared.set(T,load(T).catch(error=>{shared.delete(T);throw error;}));
 return shared.get(T);
}

// The promenade, older civic streets and outer banks share the same
// photographed leaves. Keep one GPU texture per atlas until world disposal.
const atlases=new WeakMap();
export function streetAtlas(T,file='regions/akina-broadleaf.webp'){
 let cache=atlases.get(T);
 if(!cache)atlases.set(T,cache=new Map());
 if(cache.has(file))return cache.get(file);
 const request=coastalTexture(T,file).then(texture=>{
  texture.addEventListener('dispose',()=>{if(cache.get(file)===request)cache.delete(file);});
  return texture;
 }).catch(error=>{cache.delete(file);throw error;});
 cache.set(file,request);
 return request;
}

async function load(T){
  const parts=await Promise.all([
    new URL('./shore-tree-wood.geo',import.meta.url),
    new URL('./shore-tree-sprigs.geo',import.meta.url)
  ].map(async file=>{
    const response=await fetch(file,{signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error('Meridian bank geometry '+response.status);
    return decodeCoastalGeometry(T,await response.arrayBuffer());
  }));
  for(const part of parts){
    const pos=part.attributes.position,color=new Uint8Array(3*pos.count);
    for(let i=0;i<pos.count;i++){
      const light=Math.max(.43,Math.min(1,.32+.14*pos.getY(i)));
      color.fill(Math.round(255*light),i*3,i*3+3);
    }
    part.setAttribute('color',new T.BufferAttribute(color,3,true));
  }
  return parts;
}
