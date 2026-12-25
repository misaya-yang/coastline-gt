// The canyon lighting bake and live directional light must see the same
// solar vector. Whole-column rotation in canyon.sky.json sets the bearing.
// The dome registers the 28.26° photograph to a 35.5° racing light.
const bearing=62.0068359375*Math.PI/180,altitude=35.5*Math.PI/180;
export const daylight={
 horizon:0xa3bfd5,zenith:0x416887,sun:0xffe0b9,energy:4.09,
 dir:[Math.cos(bearing)*Math.cos(altitude),Math.sin(altitude),Math.sin(bearing)*Math.cos(altitude)]
};
export const bounds={side:96,layers:12,width:960,height:192};
const source=new URL('../../../assets/terrain/mesa-survey/fruita-irradiance.bin.gz',import.meta.url);

export function unpackLight(T,buffer){
 const {side,layers}=bounds;
 if(buffer.byteLength!==4*side*side*layers)throw Error('Invalid Fruita irradiance field');
 const grid=new T.Data3DTexture(new Uint8Array(buffer),side,side,layers);
 grid.name='Fruita / diffuse return from illuminated slopes';
 grid.format=T.RGBAFormat;
 grid.minFilter=grid.magFilter=T.LinearFilter;
 grid.needsUpdate=true;
 return grid;
}
export async function loadLight(T){
 const response=await fetch(source);
 if(!response.ok)throw Error('Fruita irradiance HTTP '+response.status);
 const data=await response.arrayBuffer();
 const bytes=new Uint8Array(data);
 if(bytes[0]!==31||bytes[1]!==139)return unpackLight(T,data);
 const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
 return unpackLight(T,await new Response(stream).arrayBuffer());
}

// Integrate the first moments of incoming radiance against the normal at
// the visible pixel. The field has no road or sky in it. Contacts and material
// AO still apply, and transparent / emissive layers do not pick up a tint.
const sample=`
 vec3 canyonP=cameraPosition+mvPosition.xyz*mat3(viewMatrix);
 vec3 canyonCoord=canyonP.xzy/vec3(${bounds.width}.0,${bounds.width}.0,${bounds.height}.0)+vec3(.5,.5,0.);
 vec3 rim=abs(canyonCoord-.5);
 float fade=1.-smoothstep(.414,.50,max(max(rim.x,rim.y),canyonCoord.z-.5));
 vec4 energy=texture(rockLight,canyonCoord);
 canyonSH=fade*vec4(energy.x,energy.yz-vec2(128./255.),energy.w);
`;
const receive=`
 vec3 canyonN=normal*mat3(viewMatrix);
 // Truncated clamped cosine transfer with a floor for the narrowest lobes.
 float bounce=max(0.,.25*canyonSH.x+.5*dot(canyonSH.yzw,canyonN.xzy));
 reflectedLight.indirectDiffuse+=diffuseColor.rgb*bounce*vec3(1.,.547,.309);
`;
export function installLight(scene,texture){
 const installed=new WeakSet();
 function apply(m){
  if(!m?.isMeshStandardMaterial||installed.has(m)||m.transparent&&!m.depthWrite)return;
  installed.add(m);
  const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'|fruita-indirect';
  m.onBeforeCompile=function(s,r){
   compile.call(this,s,r);
   if(!s.vertexShader.includes('#include <project_vertex>')||!s.fragmentShader.includes('#include <aomap_fragment>'))return;
   s.uniforms.rockLight={value:texture};
   s.vertexShader='uniform highp sampler3D rockLight;varying vec4 canyonSH;\n'+
     s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+sample);
   s.fragmentShader='varying vec4 canyonSH;\n'+s.fragmentShader.replace('#include <aomap_fragment>',receive+'\n#include <aomap_fragment>');
  };
  m.needsUpdate=true;
 }
 return ()=>scene.traverse(o=>{
  if(Array.isArray(o.material))o.material.forEach(apply);
  else apply(o.material);
 });
}

// A centre-weighted incident meter on the actual terrain. Sample a corridor
// around the moving car rather than reacting to red paint, brake lights, sky
// pixels or the UI. No framebuffer readback or global change on other routes.
export function incidentMeter(field,exposure){
 const offsets=[[-1,0,.24],[3,-3,.10],[3,3,.10],[9,0,.14],[16,-4,.08],
  [16,4,.08],[26,0,.10],[36,-5,.05],[36,5,.05],[53,0,.06]];
 let ev=0,previous=-1;
 return (pose,clock)=>{
  if(!Number.isFinite(pose?.yaw))return exposure;
  const sn=Math.sin(pose.yaw),cs=Math.cos(pose.yaw);
  let deficit=0;
  for(const [d,side,weight] of offsets){
   const x=pose.x+sn*d+cs*side,z=pose.z+cs*d-sn*side;
   const covered=field.lightBoundary(x,z)-field.ground(x,z);
   const t=Math.max(0,Math.min(1,(covered-.11)*.44));
   deficit+=weight*t*t*(3-2*t);
  }
  const target=.89*deficit;
  // Adaptation is faster back into sunlight. Paused frames do not
  // integrate the same instant twice or change recorded camera position.
  const dt=Math.min(.15,Math.max(0,clock-previous));
  ev=previous<0||clock<previous?target:target+(ev-target)*Math.exp(-dt*(target>ev?2.05:5.6));
  previous=clock;
  return exposure*2**ev;
 };
}
