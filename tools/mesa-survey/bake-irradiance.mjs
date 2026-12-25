// First-order transfer from exposed rock to a diffuse receiver. Each horizon
// interval integrates exactly in d(sin elevation) d(azimuth). Higher samples
// can contribute only the sliver above the nearer silhouette.
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {daylight,bounds} from '../../src/world/mesa/indirect.mjs';
import {source,sun,field} from './game-surface.mjs';
const {side,layers,width,height}=bounds;
const volume=Buffer.alloc(side*side*layers*4);
const directions=40,step=2,limit=1060,count=limit*2/step+1;
const heights=new Float32Array(count*count),flux=new Float32Array(count*count);
const sat=x=>Math.min(1,Math.max(0,x));
for(let j=0;j<count;j++)for(let i=0;i<count;i++){
 const x=i*step-limit,z=j*step-limit;
 heights[j*count+i]=field.ground(x,z);
}
for(let j=1;j<count-1;j++)for(let i=1;i<count-1;i++){
 const k=j*count+i,x=i*step-limit,z=j*step-limit;
 const nx=heights[k-1]-heights[k+1],nz=heights[k-count]-heights[k+count],ny=2*step;
 const cos=Math.max(0,(nx*sun.x+ny*sun.y+nz*sun.z)/Math.sqrt(nx*nx+ny*ny+nz*nz));
 const lit=sat(1+(heights[k]-field.lightBoundary(x,z))*.65);
 // Linear red channel reflectance of the sandstone. Sky is included only
 // after reflection off the canyon, never integrated over the open sky.
 flux[k]=.294*(daylight.energy*cos*lit/Math.PI+.235);
}
const rays=[];
for(let i=0;i<directions;i++){
 const phi=(i+.341)*Math.PI*2/directions,x=Math.cos(phi),z=Math.sin(phi),steps=[];
 for(let d=6;d<=563;d+=Math.max(2,d*.0625)){
  const offset=Math.round(x*d/step)+Math.round(z*d/step)*count;
  steps.push({offset,d2:d*d,transfer:2/directions*Math.exp(-d*.00047)});
 }
 rays.push({x,z,steps});
}
const byte=x=>Math.round(255*sat(x));
for(let j=0;j<side;j++)for(let i=0;i<side;i++){
 const x=((i+.5)/side-.5)*width,z=((j+.5)/side-.5)*width;
 const origin=Math.round((x+limit)/step)+Math.round((z+limit)/step)*count;
 for(let k=0;k<layers;k++){
  // Extend the field underground at the local surface, avoiding a black
  // halo as the receiver moves across a grid cell on an inclined road.
  const y=Math.max(heights[origin]+1.1,(k+.5)*height/layers);
  let energy=0,mx=0,my=0,mz=0;
  for(const ray of rays){
   let horizon=0;
   for(const {offset,d2,transfer} of ray.steps){
    const index=origin+offset,rise=heights[index]-y;
    if(rise<=0)continue;
    const top=rise/Math.sqrt(d2+rise*rise);
    if(top<=horizon)continue;
    const up=(horizon+top)*.5;
    const lum=(top-horizon)*flux[index]*transfer;
    const h=lum*Math.sqrt(1-up*up);
    energy+=lum;mx+=ray.x*h;mz+=ray.z*h;my+=lum*up;
    horizon=top;
   }
  }
  const out=(i+side*(j+k*side))*4;
  volume[out]=byte(energy);volume[out+1]=byte(mx+128/255);
  volume[out+2]=byte(mz+128/255);volume[out+3]=byte(my);
 }
}
const packed=gzipSync(volume,{level:9});
writeFileSync(new URL('mesa-survey/fruita-irradiance.bin.gz',source),packed);
console.log('Fruita diffuse field bytes',packed.length);
