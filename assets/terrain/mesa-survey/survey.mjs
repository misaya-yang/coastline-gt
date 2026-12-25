import {decodeApron} from './apron.mjs';

// Capitol Reef bare-earth survey. Coordinates are metres on both horizontal axes.
export const surveyBounds=Object.freeze({minX:-2300,minZ:-1200,maxX:1800,maxZ:3500});
export const surveyFrame=Object.freeze({
 epsg:26912,easting:477975,northing:4237900,x:-303,z:-170,heading:112
});

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const mix=(a,b,t)=>a+(b-a)*t;

export function decodeSurvey(buffer){
 const data=new DataView(buffer);
 if(data.byteLength<12||data.getUint32(0,false)!==0x4d534731)throw new Error('Invalid Fruita DEM header');
 const count=data.getUint16(4,true);
 if(count<1||count>5)throw new Error('Unexpected Fruita DEM level count');
 const levels=[];
 let offset=12;
 for(let level=0;level<count;level++){
  if(offset+20>data.byteLength)throw new Error('Truncated Fruita DEM level');
  const x=data.getFloat32(offset,true),z=data.getFloat32(offset+4,true),step=data.getFloat32(offset+8,true);
  const width=data.getUint32(offset+12,true),height=data.getUint32(offset+16,true);
  offset+=20;
  if(width<2||height<2||width>4096||height>4096||step<.5||step>32||!Number.isFinite(x+z+step)||
   offset+width*height*2>data.byteLength)throw new Error('Invalid Fruita DEM dimensions');
  const heights=new Int16Array(width*height);
  for(let j=0;j<height;j++){
   let h=0;
   for(let i=0;i<width;i++){
    h+=data.getInt16(offset,true);
    heights[j*width+i]=h;
    offset+=2;
   }
  }
  levels.push({x,z,step,width,height,heights});
 }
 if(offset!==data.byteLength)throw new Error('Unexpected data after Fruita DEM levels');

 function interpolate(level,x,z){
  const u=clamp((x-level.x)/level.step,0,level.width-1);
  const v=clamp((z-level.z)/level.step,0,level.height-1);
  const i=Math.min(Math.floor(u),level.width-2),j=Math.min(Math.floor(v),level.height-2);
  const k=j*level.width+i,f=u-i,g=v-j,h=level.heights;
  return mix(mix(h[k],h[k+1],f),mix(h[k+level.width],h[k+level.width+1],f),g)*.125;
 }
 function margin(level,x,z){
  return Math.min(x-level.x,z-level.z,level.x+level.step*(level.width-1)-x,
   level.z+level.step*(level.height-1)-z);
 }
 const [broad,detail,scarp,back,joints]=levels;
 function elevation(x,z){
  let base=interpolate(broad,x,z);
  if(back){
   const t=clamp(margin(back,x,z)/52,0,1);
   if(t>0)base=mix(base,interpolate(back,x,z),t*t*(3-2*t));
  }
  if(!detail)return base;
  const edge=margin(detail,x,z);
  if(edge<=0)return base;
  const t=Math.min(edge/16,1);
  return mix(base,interpolate(detail,x,z),t*t*(3-2*t));
 }
 // The ground correction is consumed only on the exposed rock behind the road cut.
 if(scarp)elevation.rimCorrection=(x,z)=>{
  const edge=margin(scarp,x,z);
  if(edge<=0)return 0;
  const t=Math.min(edge/5,1);
  return interpolate(scarp,x,z)*t*t*(3-2*t);
 };
 if(joints)elevation.returnCorrection=(x,z)=>{
  const t=clamp(margin(joints,x,z)/9,0,1);
  return t>0?interpolate(joints,x,z)*t*t*(3-2*t):0;
 };
 return elevation;
}

async function unpack(url){
 const response=await fetch(url,{signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error('Fruita survey HTTP '+response.status);
 const buffer=await response.arrayBuffer();
 const bytes=new Uint8Array(buffer);
 if(bytes[0]!==31||bytes[1]!==139)return buffer;
 const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).arrayBuffer();
}

let shared;
export function loadSurvey(){
 if(!shared)shared=Promise.all([
  unpack(new URL('./fruita-dem.bin.gz',import.meta.url)),
  unpack(new URL('./fruita-apron.bin.gz',import.meta.url))
 ]).then(([terrain,apron])=>Object.assign(decodeSurvey(terrain),{apron:decodeApron(apron)}))
  .catch(error=>{shared=undefined;throw error;});
 return shared;
}
