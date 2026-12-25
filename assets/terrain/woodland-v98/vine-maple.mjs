import {decodeCoastalGeometry,canLoadCoastal} from '../coastal-scans.mjs';

const far=new URL('./vine-maple-low.bin.gz',import.meta.url);
const near=new URL('./vine-maple-high.bin.gz',import.meta.url);
const creekFar=new URL('./cedar-creek-maple-low.bin.gz',import.meta.url);
const creekNear=new URL('./cedar-creek-maple-high.bin.gz',import.meta.url);
const cache=new WeakMap();

export function decodeVineMaple(T,buffer){
 const offset=new DataView(buffer).getUint32(0,true)+4;
 if(offset<16||offset>buffer.byteLength-12)throw Error('Invalid Alder vine maple mesh');
 const pair=[decodeCoastalGeometry(T,buffer.slice(4,offset)),decodeCoastalGeometry(T,buffer.slice(offset))];
 for(const [role,geo] of pair.entries()){
  const p=geo.attributes.position,colors=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
   const sun=Math.min(1,Math.max(0,p.getY(i)));
   const scatter=.88+.12*Math.sin(Math.floor(p.getX(i)*45)*8.36+Math.floor(p.getZ(i)*43)*5.17)**2;
   const tone=scatter*(.67+.34*sun);
   colors.set(role?[tone*1.28,tone*1.24,tone*.88]:[.67*tone,.66*tone,.54*tone],i*3);
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
 }
 return pair;
}

async function load(T,url){
 const response=await fetch(url,{signal:AbortSignal.timeout(3800)});
 if(!response.ok||!response.body)throw Error('Alder vine maple '+response.status);
 const decoded=response.body.pipeThrough(new DecompressionStream('gzip'));
 return decodeVineMaple(T,await new Response(decoded).arrayBuffer());
}

export function alderVineMaple(T,low,creek=false){
 if(!canLoadCoastal()||typeof DecompressionStream!=='function')return Promise.resolve(null);
 if(!cache.has(T))cache.set(T,{});
 const saved=cache.get(T);
 const f=creek?'creekFar':'far',n=creek?'creekNear':'near';
 saved[f]??=load(T,creek?creekFar:far);
 const options=low?[saved[f]]:[saved[n]??=load(T,creek?creekNear:near),saved[f]];
 return Promise.all(options).catch(error=>{
  cache.delete(T);
  console.warn('Alder vine maple unavailable',error);
  return null;
 });
}
