// Reproject a measured sky onto a layer above the route, then move along
// the light ray to each shaded point. Blue skylight and optically thicker
// neutral clouds separate better by chromaticity than by luminance alone.
// This is an estimate of transmittance from the actual photograph.
const banks={
 bayin:[775,.92],alpine:[610,.46],forest:[345,.36],desert:[640,.18]
};
export function estimateCover(rgb,clear=.188,opaque=.047){
 const [r,g,b]=rgb;
 const blue=(b-r)/Math.max(.08,b+g+r);
 const t=Math.min(1,Math.max(0,(clear-blue)/(clear-opaque)));
 return t*t*(3-2*t);
}
// Read the logarithmic photograph once, before preparing the world.
// Pre-registered domes already use scene azimuth and elevation.
export function readDaySky(sky){
 const u=sky?.material?.uniforms,plate=u?.plate?.value??u?.radiance?.value,solar=u?.plateSolar?.value;
 if(!plate?.image||(!solar&&!u.radiance)||typeof document==='undefined')return;
 const w=solar?768:256,h=w/4;
 const c=document.createElement('canvas');
 c.width=w;c.height=h;
 const ctx=c.getContext('2d');
 if(!ctx)return;
 ctx.drawImage(plate.image,0,0,w,h);
 const rgba=ctx.getImageData(0,0,w,h).data;
 const decode=Float32Array.from({length:256},(_,i)=>(2**(7.6*i/255)-1)*.2);
 const sheet=u.daySheet?{...u.dayCondensate.value.image,profile:u.daySheet.value,
  light:u.dayBeam.value,sun:u.sdir.value,level:u.level.value}:null;
 return {rgba,decode,w,h,solar,sheet};
}

// Same cloud plane sampled by the camera and by the route's light field.
// The CPU uses texel centres. The shadow raster is subsequently filtered
// over the angular width of the sun, and the dome uses trilinear filtering.
function sheetCell({width,height,profile},azimuth,elevation){
 const u=azimuth+profile.x;
 return 2*(Math.min(height-1,Math.floor(elevation*height))*width+Math.floor((u-Math.floor(u))*width));
}

// Each visibility ray represents one of two equal projected solid-angle
// rings and one of four azimuth quadrants. Integrate its share of the
// actual sky, excluding the direct disc as in the lighting probe. Only
// weight visibility here. The probe still supplies the full irradiance.
export function skySectors({rgba,decode,w,h,solar,sheet},views){
 const energy=[],rgb=[0,0,0];
 for(const {direction:v} of views.slice(1)){
  const centre=Math.atan2(v.z,v.x)/(2*Math.PI)+.5+(solar?.x??0);
  const top=v.y>Math.SQRT1_2;
  let light=0;
  for(let j=0;j<8;j++){
   const alt=Math.asin(Math.sqrt((top ? .5 : 0)+(j+.5)/16));
   let t=alt*2/Math.PI;
   const sheetHeight=sheet?Math.atan(Math.tan(alt)*sheet.profile.y)*2/Math.PI:0;
   if(solar)t=t<solar.z?t*solar.y/solar.z:solar.y+(1-solar.y)*(t-solar.z)/(1-solar.z);
   const y=Math.min(h-1,Math.floor((1-t)*h));
   for(let i=0;i<8;i++){
    const u=centre+((i+.5)/8-.5)/4;
    const offset=4*(y*w+Math.floor((u-Math.floor(u))*w));
    let r=decode[rgba[offset]],g=decode[rgba[offset+1]],b=decode[rgba[offset+2]];
    if(sheet){
     const azimuth=u-(solar?.x??0);
     const index=sheetCell(sheet,azimuth,sheetHeight);
     const phi=(azimuth-.5)*2*Math.PI,dir=sheet.sun;
     const mu=(dir.x*Math.cos(phi)+dir.z*Math.sin(phi))*Math.cos(alt)+dir.y*Math.sin(alt);
     const d=Math.min(1,Math.max(0,(mu-.972)/.027)),disc=d*d*(3-2*d);
     const parcel=sheet.data[index]/255;
     const a=sheet.profile.w*parcel*(1-disc*(1-sheet.light.w));
     const Y=2.4*(sheet.data[index+1]/255)**2;
     const fill=(.23+.52*(1-parcel))*(1-disc),k=1/sheet.level;
     r+=a*(fill*Math.min(r,k)+sheet.light.x*Y*k-r);
     g+=a*(fill*Math.min(g,k)+sheet.light.y*Y*k-g);
     b+=a*(fill*Math.min(b,k)+sheet.light.z*Y*k-b);
    }
    r=Math.min(2.35,r);g=Math.min(2.35,g);b=Math.min(2.35,b);
    rgb[0]+=r;rgb[1]+=g;rgb[2]+=b;
    light+=.2126*r+.7152*g+.0722*b;
   }
  }
  energy.push(light);
 }
 const mean=energy.reduce((a,b)=>a+b,0)/8;
 // Keep a broad component for light scattered between adjacent sectors.
 return {weights:energy.map(v=>mean>0 ? .25+.75*v/mean : 1),incident:rgb.map(v=>v*Math.PI/512)};
}

export function cloudCover(T,track,sky,direction,daySky=readDaySky(sky)){
 const climate=sky?.userData?.cloudLayer??banks[track.circuitId];
 const sheet=daySky?.sheet;
 if(sheet ? !sheet.light.w : !climate||!daySky?.solar)return;
 const basin=!sheet&&track.circuitId==='bayin';
 const {w,h,solar,rgba,decode}=daySky,n=256,width=sheet?2860:basin?4280:2250;
 const [above,contrast]=sheet?[sheet.profile.z,sheet.light.w]:climate;
 const origin=sheet||basin?{x:0,y:0,z:0}:track.sample(0);
 const shade=new Float32Array(n*n);
 const coordinates=new T.Vector2(direction.x/direction.y,direction.z/direction.y);
 let mean=0;
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  // Reference the vertical datum of the original dome and undo the
  // altitude remapping applied by skyDome to align the sun.
  const dx=((x+.5)/n-.5)*width+above*coordinates.x;
  const dz=((z+.5)/n-.5)*width+above*coordinates.y;
  const bearing=Math.atan2(dz,dx)/(2*Math.PI)+.5;
  if(sheet){
   const elev=Math.atan2(above*sheet.profile.y,Math.hypot(dx,dz))*2/Math.PI;
   const opacity=sheet.data[sheetCell(sheet,bearing,elev)]/255*sheet.profile.w;
   // This is an absolute attenuation, unlike the original sky's
   // chromaticity residual. Gaps keep the measured clear-sun intensity.
   shade[x+n*z]=opacity;
   continue;
  }
  const azimuth=bearing+solar.x;
  const ratio=Math.atan2(above,Math.hypot(dx,dz))*2/Math.PI;
  const alt=ratio<solar.z?ratio*solar.y/solar.z:
   solar.y+(1-solar.y)*(ratio-solar.z)/(1-solar.z);
  const index=4*(Math.min(h-1,Math.floor((1-alt)*h))*w+Math.floor((azimuth-Math.floor(azimuth))*w));
  const rgb=[decode[rgba[index]],decode[rgba[index+1]],decode[rgba[index+2]]];
  // The high summer plate has a blue fraction near .36 in clear gaps.
  // Leave the circumsolar aureole open and taper saturation nearer the
  // horizon, where atmospheric haze would otherwise cast a false shadow.
  const optical=basin?estimateCover(rgb,.267+.108*ratio,.078)*
   Math.min(1,(width/above)**2*((x+.5-n/2)**2+(z+.5-n/2)**2)/(n*n*.15)):estimateCover(rgb);
  shade[x+n*z]=optical;mean+=optical;
 }
 // Integrate a finite penumbra instead of casting an aliased cloud boundary.
 const texels=new Uint8Array(n*n),k=[1,4,6,4,1];
 // Thin cirrus still transmits less than a clear beam. Do not lift the
 // direct light in proportion to the area of the overcast basin.
 mean=basin?.044:mean/shade.length;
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

// The sunlit surface in the one-time bounce capture must see the
// same cloud at the same world position as the main daylight pass.
export function cloudUniforms(cloud,survey=false){
 return {...(survey?{}:{cloudOpacity:{value:cloud.texture}}),
  cloudCentre:{value:cloud.offset},cloudSlope:{value:cloud.coordinates}};
}

export const cloudProjection=(survey=false)=>`
 ${survey?'attribute float surveyCloud;':'uniform sampler2D cloudOpacity;'}
 uniform vec4 cloudCentre;
 uniform vec2 cloudSlope;
 float cloudBeam(vec3 sampleWorld){
  vec2 onLayer=(sampleWorld.xz-cloudSlope*sampleWorld.y)*cloudCentre.z+cloudCentre.xy;
  float coverage=${survey?'surveyCloud':'texture2D(cloudOpacity,onLayer).r'};
  return clamp(1.-(coverage-.5)*2.*cloudCentre.w,.39,1.24);
 }`;

export function applyCover(s,cloud,survey=false){
 Object.assign(s.uniforms,cloudUniforms(cloud,survey));
 s.vertexShader=cloudProjection(survey)+'\nvarying float cloudLight;\n'+s.vertexShader.replace(
  '#include <project_vertex>',`#include <project_vertex>
  cloudLight=cloudBeam(cameraPosition+mvPosition.xyz*mat3(viewMatrix));`);
 s.fragmentShader='varying float cloudLight;\n'+s.fragmentShader;
}
