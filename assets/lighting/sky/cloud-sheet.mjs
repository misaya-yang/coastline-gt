// The clear domes retain their measured direct disc. Estimate the optical
// thickness and brightness of broken cloud from a second CC0 exposure.
// Project one *finite* cloud layer for the dome, the PMREM and the shadow
// field. Its apparent position changes with the camera, the sun does not.
import {coastalTexture} from '../../terrain/coastal-scans.mjs';
import {regionalPlateFile,solarCentre,solarRegistration} from './regional-sky.mjs';

// source, base altitude in metres, vertical aspect, opacity, direct contrast
const layers={
 alpine:['alpine',2390,1.04,.22,.38],
 forest:['alpine',1420,1.21,.57,.41],
 ginestre:['alpine',2050,1.10,.66,.54],
 haruna:['bayin',1570,1.15,.73,.43],
 desert:['squall',2510,1.15,.45,.37],
 city:['bayin',2380,1.28,.31,0]
};
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

// L is linear luminance and B the blue excess (b-r)/(r+g+b). The lower
// envelope of B varies with elevation even for clear air. Subtract that
// gradient *before* estimating opacity, or a flat, white horizon results.
// Suppress the captured solar disc: a donor must never add a second sun.
export function cloudOptics(rgba,w,h,centre,warm){
 const data=new Uint8Array(2*w*h);
 const decode=Float32Array.from({length:256},(_,i)=>(2**(7.6*i/255)-1)*.2);
 for(let j=0;j<h;j++){
  const alt=(j+.5)/h;
  const blueLimit=(warm ? .235 : .359)*smooth(alt/(warm ? .26 : .18));
  const band=smooth((alt-.035)/.097)*(1-smooth((alt-.74)/.245));
  const dy=(alt-centre.y)*.25;
  for(let i=0;i<w;i++){
   const k=4*((h-1-j)*w+i);
   const r=decode[rgba[k]],g=decode[rgba[k+1]],b=decode[rgba[k+2]];
   const lum=.2126*r+.7152*g+.0722*b;
   const blue=(b-r)/Math.max(.03,r+g+b);
   const dx=((i+.5)/w-centre.x)*.7;
   const disc=smooth((dx*dx+dy*dy-.0004)/.0011);
   const a=band*disc*smooth((blueLimit-blue-.038)/.22);
   const dest=2*(j*w+i);
   data[dest]=Math.round(255*a);
   data[dest+1]=Math.round(255*Math.sqrt(Math.min(1,lum/2.4)));
  }
 }
 return data;
}

// Start both photos together. Only the main light is required for launch.
// Stop waiting for the optional field shortly after the primary arrives,
// without scheduling a later shader recompile or cubemap refresh.
export async function pairSky(primary,makeLayer,graceMs=380){
 let open=true,timer;
 const layer=makeLayer(()=>open).catch(error=>{
  if(open)console.warn('Cloud field unavailable, using the registered clear sky',error);
 });
 try{
  const sky=await primary;
  const guard=new Promise(resolve=>{timer=setTimeout(resolve,graceMs);});
  return [sky,await Promise.race([layer,guard])];
 }catch(error){
  layer.then(sheet=>sheet?.dayCondensate?.value.dispose());
  throw error;
 }finally{
  open=false;
  clearTimeout(timer);
 }
}

export async function loadDaySheet(T,id,low,sun,tint,energy,accept=()=>true){
 const config=layers[id];
 if(!config||typeof document==='undefined')return;
 const [plate,height,aspect,opacity,contrast]=config;
 const source=await coastalTexture(T,'../lighting/sky/'+regionalPlateFile(plate),false);
 try{
  if(!accept())return;
  const w=Math.min(low?1024:3072,source.image.width),h=w/4;
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.drawImage(source.image,0,0,w,h);
  const registration=solarRegistration(T,plate,sun);
  const centre=solarCentre(plate);
  const data=cloudOptics(ctx.getImageData(0,0,w,h).data,w,h,centre,plate==='bayin');
  const texture=new T.DataTexture(data,w,h,T.RGFormat);
  texture.name=id+' / cloud attenuation and radiance';
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.wrapS=T.RepeatWrapping;texture.generateMipmaps=true;texture.needsUpdate=true;
  // A bright rim sees the direct key. In the core, the blue upper
  // hemisphere contributes most of the light scattered back down.
  const beam=new T.Color(tint).multiplyScalar(energy*(.22+.78*Math.sqrt(sun.y))/Math.PI);
  return {dayCondensate:{value:texture},daySheet:{value:new T.Vector4(registration.x,aspect,height,opacity)},
   dayBeam:{value:new T.Vector4(beam.r,beam.g,beam.b,contrast)}};
 }finally{source.dispose();}
}

export const sheetSource=`
 #ifdef SCATTERED_CLOUD
  uniform sampler2D dayCondensate;
  uniform vec4 daySheet;
  uniform vec4 dayBeam;
  vec3 scatterCloud(vec3 sky,vec3 d,vec3 sun){
   // Intersect with y=daySheet.z and cancel the division by d.y.
   float altitude=max(0.,d.y);
   vec2 xz=d.xz*(daySheet.z-cameraPosition.y)+cameraPosition.xz*altitude;
   float h=altitude*daySheet.z*daySheet.y;
   vec2 uv=vec2(atan(xz.y,xz.x)*.159154943+.5+daySheet.x,atan(h,length(xz))*.636619772);
   vec2 dx=dFdx(uv),dy=dFdy(uv);
   dx.x-=round(dx.x);dy.x-=round(dy.x);
   vec2 parcel=textureGrad(dayCondensate,uv,dx,dy).rg;
   float disc=smoothstep(.972,.999,dot(d,sun));
   // At the registered solar disc keep exactly the beam transmission
   // used to illuminate the corresponding point on the terrain.
   float alpha=parcel.r*daySheet.w*mix(1.,dayBeam.w,disc);
   float Y=parcel.g*parcel.g*2.4;
   // In a translucent fringe the measured luminance includes the
   // *source* sky. Return the local sky contribution before blending,
   // otherwise dark blue outlines form at sunset.
   vec3 light=min(sky,vec3(1.))*(.23+.52*(1.-parcel.r))*(1.-disc)+dayBeam.rgb*Y;
   return mix(sky,light,alpha);
  }
 #endif
`;
