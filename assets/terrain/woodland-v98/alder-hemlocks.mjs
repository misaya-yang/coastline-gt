import {canLoadCoastal,decodeCoastalGeometry} from '../coastal-scans.mjs';

export const eastForkNames=['East Fork western hemlock','East Fork Douglas-fir'];
export const hemlockNames=['sheltered hemlock','old hemlock'];
const far=new URL('./hemlock-far.bin.gz',import.meta.url),near=new URL('./hemlock-near.bin.gz',import.meta.url);
const eastFar=new URL('./east-fork-conifers-far.bin.gz',import.meta.url);
const eastNear=new URL('./east-fork-conifers-near.bin.gz',import.meta.url);
const eastMid=new URL('./east-fork-conifers-mid.bin.gz',import.meta.url);
const alderNear=new URL('./red-alder-near.bin.gz',import.meta.url);
const alderMid=new URL('./red-alder-mid.bin.gz',import.meta.url);
const alderFar=new URL('./red-alder-far.bin.gz',import.meta.url);
const cache=new WeakMap();

// Paired forest meshes use the same ALHM container. Each form has its own
// wood and leaf buffers and keeps its native UVs at every distance.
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

function loadPair(T,low,key,nearFile,farFile,midFile){
 if(!canLoadCoastal()||typeof DecompressionStream!=='function')return Promise.resolve(null);
 if(!cache.has(T))cache.set(T,{});
 const saved=cache.get(T);
 const paths=low?[farFile]:[nearFile,midFile,farFile].filter(Boolean);
 const bands=paths.map(url=>saved[url.href]??=load(T,url).catch(error=>{
  delete saved[url.href];
  throw error;
 }));
 return Promise.all(bands).then(tiers=>hemlockNames.map((_,i)=>tiers.map(t=>t[i]))).catch(error=>{
  console.warn('Alder Mill '+key+' unavailable',error);
  return null;
 });
}

export function loadAlderHemlocks(T,low,east=false){
 return east?loadPair(T,low,'East Fork',eastNear,eastFar,eastMid):loadPair(T,low,'hemlock',near,far);
}
export function loadRedAlders(T,low){
 return loadPair(T,low,'red alder',alderNear,alderFar,alderMid);
}
