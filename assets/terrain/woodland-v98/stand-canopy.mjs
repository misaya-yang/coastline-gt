import {canLoadCoastal} from '../coastal-scans.mjs';
import {decodeAlderPines} from './alder-pines.mjs';

export const stockNames=['western redcedar','edge Douglas-fir','veteran Douglas-fir','wet hemlock','open alder'];
const files=[
 new URL('./canopy-near.bin.gz',import.meta.url),
 new URL('./canopy-mid.bin.gz',import.meta.url),
 new URL('./canopy-far.bin.gz',import.meta.url)
];
const cache=new WeakMap();
export function decodeCanopy(T,data){
 return decodeAlderPines(T,data,1,stockNames).map(([pair])=>pair);
}
async function load(T,url){
 const response=await fetch(url,{signal:AbortSignal.timeout(4700)});
 if(!response.ok||!response.body)throw Error('Alder stand '+response.status);
 const body=response.body.pipeThrough(new DecompressionStream('gzip'));
 return decodeCanopy(T,await new Response(body).arrayBuffer());
}
export function loadCanopy(T,low){
 if(!canLoadCoastal()||typeof DecompressionStream!=='function')return Promise.resolve(null);
 if(!cache.has(T))cache.set(T,new Map());
 const saved=cache.get(T);
 const bands=(low?files.slice(2):files).map(file=>{
  if(!saved.has(file))saved.set(file,load(T,file).catch(error=>{
   saved.delete(file);
   console.warn('Alder stand detail unavailable',file.pathname,error);
   return null;
  }));
  return saved.get(file);
 });
 return Promise.all(bands).then(loaded=>availableCanopy(loaded,low));
}

export function availableCanopy(loaded,low){
 // Full quality needs a near/far pair to schedule LOD 1. Losing either
 // detail band is safe, but never instance a close mesh over the horizon.
 const levels=loaded.filter(Boolean);
 if(!loaded[loaded.length-1]||!low&&levels.length<2)return null;
 return stockNames.map((_,i)=>levels.map(level=>level[i]));
}

// The harvested margin favours light-demanding fir. The uncut drainages
// support a higher overstorey and a layer of shorter shade-tolerant hemlocks.
// Preserve the route's surveyed landing, water and road clearance masks.
export function stageStand(track,sites,surface,patch){
 for(const site of sites.conifers){
  const {x,z,height:h,width:w}=site;
  const grove=patch(.013*x+34,.017*z-5),tree=patch(.29*x+1,.28*z-2);
  const humidity=patch(.026*x-42,.023*z+7);
  const edge=site.community===2||site.community===4;
  const dominant=!edge&&(h>14||h>8.2&&tree>.6&&grove>.34);
  const rise=dominant?1.02+.29*grove+.19*tree:edge?.83+.32*tree:.94+.16*grove;
  site.height=Math.min(49,h*rise);
  const proximity=Math.abs(site.lateral??track.project(x,z).lateral)-track.width;
  const reach=w*(dominant?1.13+.20*grove:1.05+.17*tree);
  site.width=Math.max(w*.80,Math.min(reach,proximity*2.10));
  site.moistStand=humidity>.51&&grove>.25;
  site.release=tree;
  site.dominant=dominant;
  // Bury the downhill edge of the collar. Never raise a stock already
  // seated on a surveyed earth bench, including on the simplified preset.
  const r=site.width*.028;
  site.y=Math.min(site.y,surface(x+r,z)-.045,surface(x-r,z)-.045,
   surface(x,z+r)-.045,surface(x,z-r)-.045);
 }
 for(const site of sites.riparian){
  if(site.height<3.8||site.vineMaple)continue;
  const opening=patch(.039*site.x+14,.041*site.z-8);
  site.openAlder=opening>.52||site.edge;
  if(site.openAlder){
   site.height*=1.05+.42*opening;
   site.aspect*=.81;
  }
 }
}
