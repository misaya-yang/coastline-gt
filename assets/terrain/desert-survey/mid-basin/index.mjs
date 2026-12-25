import {loadWaterTowerCliffs} from '../water-tower/index.mjs';

// Blender-baked height changes and facies in the surveyed Red Mesa frame.
const header=24,stride=4;
const chalk=new URL('./fan-field.bin.gz',import.meta.url);
const copper=new URL('../mine-basin/copper-cut.bin.gz',import.meta.url);
const juniper=new URL('../early-basin/juniper-valley.bin.gz',import.meta.url);
const waterTower=new URL('../water-tower/relief.bin.gz',import.meta.url);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

function shoulderFade(d,edge){
 const t=clamp((d-edge)/9,0,1);
 return t*t*(3-2*t);
}

export function decodeBasinField(buffer,{low=false}={}){
 const edge=low?22:18.5;
 const data=new DataView(buffer);
 if(data.byteLength<header||data.getUint32(0)!==0x4346414e)throw Error('Invalid Chalk Narrows field');
 const x0=data.getInt32(4,true),z0=data.getInt32(8,true),step=data.getInt32(12,true);
 const width=data.getUint32(16,true),height=data.getUint32(20,true);
 if(step<=0||width<2||height<2||width*height>200000||header+width*height*stride!==data.byteLength){
  throw Error('Invalid Chalk Narrows grid');
 }
 function sample(x,z,out){
  const u=(x-x0)/step,v=(z-z0)/step;
  if(u<0||v<0||u>=width-1||v>=height-1)return false;
  const i=Math.floor(u),j=Math.floor(v),p=u-i,q=v-j;
  const a=header+stride*(i+j*width),b=a+stride,c=a+stride*width,d=c+stride;
  const interpolate=(n00,n10,n01,n11)=>(1-q)*(n00*(1-p)+n10*p)+q*(n01*(1-p)+n11*p);
  out.lift=.01*interpolate(data.getInt16(a,true),data.getInt16(b,true),data.getInt16(c,true),data.getInt16(d,true));
  out.runoff=interpolate(data.getUint8(a+2),data.getUint8(b+2),data.getUint8(c+2),data.getUint8(d+2));
  out.gravel=interpolate(data.getUint8(a+3),data.getUint8(b+3),data.getUint8(c+3),data.getUint8(d+3));
  return true;
 }
 const hit={};
 function sculpt(x,z,y,d){
  return d>edge&&sample(x,z,hit)?y+hit.lift*shoulderFade(d,edge):y;
 }
 function tint(axis,clearance,channels){
  const n=axis.length;
  for(let j=0;j<n;j++){
   const z=axis[j];
   if(z<z0||z>=z0+(height-1)*step)continue;
   for(let i=0;i<n;i++){
    const k=i+j*n,d=clearance[k],x=axis[i];
    if(d<=edge||!sample(x,z,hit))continue;
    const scale=shoulderFade(d,edge);
    channels[2*k]=Math.max(channels[2*k],Math.round(hit.runoff*scale));
    channels[2*k+1]=Math.max(channels[2*k+1],Math.round(hit.gravel*scale));
   }
  }
 }
 return {sculpt,tint,shoulder:edge};
}

async function readField(file,low){
 const response=await fetch(file,{signal:AbortSignal.timeout(8000)});
 if(!response.ok||!response.body)throw Error('Red Mesa relief HTTP '+response.status);
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
 return decodeBasinField(await new Response(stream).arrayBuffer(),{low});
}

async function supplementalField(file,label,low){
 try{return await readField(file,low);}
 catch(error){console.warn(label+' relief unavailable',error);}
}

async function waterTowerField(low){
 try{
  const [field]=await Promise.all([readField(waterTower,low),loadWaterTowerCliffs(low)]);
  return field;
 }catch(error){console.warn('Water Tower section unavailable',error);}
}

export async function loadBasinField(low){
 const [narrows,mine,early,west]=await Promise.all([
  readField(chalk,low),
  supplementalField(copper,'Copper Cut',low),
  supplementalField(juniper,'Juniper and Ferry',low),
  waterTowerField(low),
 ]);
 const fields=[narrows,mine,early,west].filter(Boolean);
 if(fields.length===1)return narrows;
 return {
  shoulder:narrows.shoulder,
  juniper:!!early,
  waterTower:!!west,
  sculpt(x,z,y,d){
   for(const field of fields)y=field.sculpt(x,z,y,d);
   return y;
  },
  tint(axis,clearance,channels){
   for(const field of fields)field.tint(axis,clearance,channels);
  },
 };
}
