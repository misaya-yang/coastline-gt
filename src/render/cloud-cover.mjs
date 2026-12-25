// Reproject a measured sky onto a layer above the route, then move along
// the light ray to each shaded point. Blue skylight and optically thicker
// neutral clouds separate better by chromaticity than by luminance alone.
// This is an estimate of transmittance from the actual photograph.
const banks={
 bayin:[410,.56],alpine:[610,.46],forest:[345,.36],desert:[640,.18]
};
export function estimateCover(rgb){
 const [r,g,b]=rgb;
 const blue=(b-r)/Math.max(.08,b+g+r);
 const t=Math.min(1,Math.max(0,(.188-blue)/.141));
 return t*t*(3-2*t);
}
export function cloudCover(T,track,sky,direction){
 const climate=sky?.userData?.cloudLayer??banks[track.circuitId];
 const u=sky?.material?.uniforms,plate=u?.plate?.value??u?.radiance?.value,solar=u?.plateSolar?.value;
 if(!climate||!plate?.image||!solar||typeof document==='undefined')return;
 const w=768,h=w/4,n=256,width=2250;
 const c=document.createElement('canvas');
 c.width=w;c.height=h;
 const ctx=c.getContext('2d');
 if(!ctx)return;
 ctx.drawImage(plate.image,0,0,w,h);
 const rgba=ctx.getImageData(0,0,w,h).data;
 const decode=Float32Array.from({length:256},(_,i)=>(2**(7.6*i/255)-1)*.2);
 const [above,contrast]=climate,origin=track.sample(0);
 const shade=new Float32Array(n*n);
 const coordinates=new T.Vector2(direction.x/direction.y,direction.z/direction.y);
 let mean=0;
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  // Reference the vertical datum of the original dome and undo the
  // altitude remapping applied by skyDome to align the sun.
  const dx=((x+.5)/n-.5)*width+above*coordinates.x;
  const dz=((z+.5)/n-.5)*width+above*coordinates.y;
  const azimuth=Math.atan2(dz,dx)/(2*Math.PI)+.5+solar.x;
  const ratio=Math.atan2(above,Math.hypot(dx,dz))*2/Math.PI;
  const alt=ratio<solar.z?ratio*solar.y/solar.z:
   solar.y+(1-solar.y)*(ratio-solar.z)/(1-solar.z);
  const index=4*(Math.min(h-1,Math.floor((1-alt)*h))*w+Math.floor((azimuth-Math.floor(azimuth))*w));
  const optical=estimateCover([decode[rgba[index]],decode[rgba[index+1]],decode[rgba[index+2]]]);
  shade[x+n*z]=optical;mean+=optical;
 }
 // Integrate a finite penumbra instead of casting an aliased cloud boundary.
 const texels=new Uint8Array(n*n),k=[1,4,6,4,1];
 mean/=shade.length;
 const clamp=i=>Math.max(0,Math.min(i,n-1));
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  let sum=0;
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
   sum+=shade[clamp(x+i)+clamp(z+j)*n]*k[i+2]*k[j+2];
  }
  texels[x+n*z]=Math.round(Math.min(255,Math.max(0,255*(.5+.5*(sum/256-mean)))));
 }
 const texture=new T.DataTexture(texels,n,n,T.RedFormat);
 texture.magFilter=texture.minFilter=T.LinearFilter;texture.needsUpdate=true;
 texture.name=track.circuitId+' / projected cloud transmittance';
 const offset=new T.Vector4(.5+(origin.y*coordinates.x-origin.x)/width,.5+(origin.y*coordinates.y-origin.z)/width,1/width,contrast);
 return {texture,coordinates,offset};
}

// The alpine and steppe surface layers use every fragment texture slot.
// Project the stationary cloud layer once onto
// the shared DEM vertices with the same bilinear kernel as the live sampler.
export function projectSurveyClouds(T,root,cloud){
 const {offset,coordinates,texture}=cloud,{data,width:n}=texture.image;
 const fields=new Map(),materials=new Set();
 const clamp=p=>Math.max(0,Math.min(n-1,p));
 root.traverse(o=>{
  const g=o.geometry;
  if(!g?.attributes.basinHorizon&&!g?.attributes.alpineSurveyWeight)return;
  const points=g.attributes.position;
  if(!fields.has(points)){
   const out=new Uint8Array(points.count);
   for(let k=0;k<points.count;k++){
    const y=points.getY(k);
    const x=clamp(((points.getX(k)-coordinates.x*y)*offset.z+offset.x)*n-.5);
    const z=clamp(((points.getZ(k)-coordinates.y*y)*offset.z+offset.y)*n-.5);
    const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
    const ix=clamp(i+1),a=j*n,b=clamp(j+1)*n;
    out[k]=Math.round((data[a+i]*(1-u)+data[a+ix]*u)*(1-v)+(data[b+i]*(1-u)+data[b+ix]*u)*v);
   }
   fields.set(points,new T.Uint8BufferAttribute(out,1,true));
  }
  g.setAttribute('surveyCloud',fields.get(points));
  materials.add(o.material);
 });
 return materials;
}

export function applyCover(s,cloud,survey=false){
 Object.assign(s.uniforms,{cloudOpacity:{value:cloud.texture},
  cloudCentre:{value:cloud.offset},cloudSlope:{value:cloud.coordinates}});
 s.vertexShader=`
 ${survey?'attribute float surveyCloud;':'uniform sampler2D cloudOpacity;'}
 uniform vec4 cloudCentre;
 uniform vec2 cloudSlope;
 varying float cloudLight;
 `+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
 vec3 sampleWorld=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
 vec2 onLayer=(sampleWorld.xz-cloudSlope*sampleWorld.y)*cloudCentre.z+cloudCentre.xy;
 float coverage=${survey?'surveyCloud':'texture2D(cloudOpacity,onLayer).r'};
 cloudLight=clamp(1.-(coverage-.5)*2.*cloudCentre.w,.39,1.24);
 `);
 if(survey)delete s.uniforms.cloudOpacity;
 s.fragmentShader='varying float cloudLight;\n'+s.fragmentShader.replace(
  'return mix(1.,solar,siteSun);','return mix(1.,solar,siteSun)*cloudLight;');
}
