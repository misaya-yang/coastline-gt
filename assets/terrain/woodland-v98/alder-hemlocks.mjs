import {canLoadCoastal,decodeCoastalGeometry} from '../coastal-scans.mjs';

export const eastForkNames=['East Fork western hemlock','East Fork Douglas-fir'];
export const hemlockNames=['sheltered hemlock','old hemlock'];
const far=new URL('./hemlock-far.bin.gz',import.meta.url),near=new URL('./hemlock-near.bin.gz',import.meta.url);
const eastFar=new URL('./east-fork-conifers-far.bin.gz',import.meta.url);
const eastNear=new URL('./east-fork-conifers-near.bin.gz',import.meta.url);
const eastMid=new URL('./east-fork-conifers-mid.bin.gz',import.meta.url);
const cache=new WeakMap();

export function decodeAlderHemlocks(T,buffer){
 const raw=new DataView(buffer);
 if(raw.byteLength<20||raw.getUint32(0,false)!==0x414c484d)throw Error('Invalid Alder hemlock pack');
 let at=20;
 return hemlockNames.map((_,stage)=>[0,1].map(part=>{
  const bytes=raw.getUint32(4+(stage*2+part)*4,true);
  if(bytes<12||at+bytes>raw.byteLength)throw Error('Invalid Alder hemlock fragment');
  const geometry=decodeCoastalGeometry(T,buffer.slice(at,at+bytes)),p=geometry.attributes.position;
  at+=bytes;
  const colors=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
   const y=Math.max(0,p.getY(i)),r=Math.hypot(p.getX(i),p.getZ(i));
   const tint=(.67+.29*y+.14*r)*(.91+.09*Math.cos(p.getX(i)*24.3+p.getZ(i)*16.8)**2);
   colors.set([tint*.93,tint,tint*(part?.86:.91)],3*i);
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  return geometry;
 }));
}

async function load(T,url){
 const response=await fetch(url,{signal:AbortSignal.timeout(4000)});
 if(!response.ok||!response.body)throw Error('Alder hemlock '+response.status);
 return decodeAlderHemlocks(T,await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export function loadAlderHemlocks(T,low,east=false){
 if(!canLoadCoastal()||typeof DecompressionStream!=='function')return Promise.resolve(null);
 if(!cache.has(T))cache.set(T,{});
 const saved=cache.get(T);
 const farKey=east?'eastFar':'far',nearKey=east?'eastNear':'near';
 saved[farKey]??=load(T,east?eastFar:far);
 let bands=[saved[farKey]];
 if(!low){
  const closest=saved[nearKey]??=load(T,east?eastNear:near);
  bands=east?[closest,saved.eastMid??=load(T,eastMid),saved[farKey]]:[closest,saved[farKey]];
 }
 return Promise.all(bands).then(tiers=>hemlockNames.map((_,i)=>tiers.map(t=>t[i]))).catch(error=>{
  cache.delete(T);
  console.warn('Alder hemlock unavailable',error);
  return null;
 });
}
