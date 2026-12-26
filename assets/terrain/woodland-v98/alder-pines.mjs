import {canLoadCoastal,decodeCoastalGeometry} from '../coastal-scans.mjs';

export const alderPines=['seedling','young pine','shelter pine','mature pine'];
export const alderTrees=[...alderPines,'red alder','alder regrowth'];
const farFile=new URL('./pine-far.bin.gz',import.meta.url);
const detailFile=new URL('./pine-detail.bin.gz',import.meta.url);
const cache=new WeakMap();

export function decodeAlderPines(T,buffer,tiers,forms=alderTrees){
 const data=new DataView(buffer);
 if(data.byteLength<12||data.getUint32(0,false)!==0x414c504e)throw Error('Invalid Alder pine pack');
 const blocks=data.getUint32(4,true),payload=data.getUint32(8,true);
 let offset=12+blocks*4,index=0;
 if(blocks!==forms.length*tiers*2||offset+payload!==data.byteLength)throw Error('Invalid Alder tree layout');
 function read(){
  const size=data.getUint32(12+index++*4,true);
  if(size<12||offset+size>data.byteLength)throw Error('Invalid Alder pine mesh');
  const geometry=decodeCoastalGeometry(T,buffer.slice(offset,offset+size));
  offset+=size;
  return geometry;
 }
 return forms.map(()=>Array.from({length:tiers},()=>{
  const pair=[read(),read()];
  for(const [role,geometry] of pair.entries()){
   const p=geometry.attributes.position,colors=new Float32Array(p.count*3);
   for(let i=0;i<p.count;i++){
    const sun=Math.max(0,Math.min(1,p.getY(i)));
    const tone=role?.68+.26*sun:.72+.15*sun;
    colors.set([tone*.97,tone,tone*(role?.91:.92)],i*3);
   }
   geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  }
  return pair;
 }));
}

async function load(T,file,tiers){
 const response=await fetch(file,{signal:AbortSignal.timeout(3800)});
 if(!response.ok||!response.body)throw Error('Alder pine geometry '+response.status);
 const compressed=response.body.pipeThrough(new DecompressionStream('gzip'));
 return decodeAlderPines(T,await new Response(compressed).arrayBuffer(),tiers);
}

export function loadAlderPines(T,low){
 if(!canLoadCoastal()||typeof DecompressionStream!=='function')return Promise.resolve(null);
 if(!cache.has(T))cache.set(T,{});
 const saved=cache.get(T);
 saved.far??=load(T,farFile,1).catch(error=>{
  delete saved.far;
  console.warn('Alder pine geometry unavailable',error);
  return null;
 });
 if(low)return saved.far;
 saved.detail??=load(T,detailFile,2).catch(error=>{
  delete saved.detail;
  console.warn('Alder pine detail unavailable',error);
  return null;
 });
 return Promise.all([saved.far,saved.detail]).then(([far,detail])=>
  far&&detail?far.map((tiers,i)=>[...detail[i],...tiers]):null);
}
