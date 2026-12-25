import {skyGradation} from './gradation.mjs';
// Pre-rotated directions are measured in the source HDR, in local XZ degrees.
// The visible hemisphere, ground bounce, specular lobes and sun share a basis.
// Only the selected clear route requests its own exposure.
import {coastalTexture} from '../../terrain/coastal-scans.mjs';

const skies={
 ginestre:{azimuth:167.0361328125, altitude:19.1162109375, sun:0xffe5c6, energy:4.82,
  horizon:0xacc5db,ground:[.104,.091,.061],level:1,ibl:.81,fill:.29},
 city:{azimuth:126.0791015625, altitude:2.2412109375, sun:0xffb672,energy:3.72,
  horizon:0xdbbda3,ground:[.069,.056,.043],level:1.07,ibl:1.16,fill:.61},
 haruna:{azimuth:-114.9169921875,altitude:42.9345703125,sun:0xffecd5,energy:3.16,
  horizon:0xb4c9d8,ground:[.058,.071,.043],level:1.12,ibl:1.03,fill:.74},
 akina:{azimuth:-34.9365234375,altitude:17.0068359375, sun:0xc0d7ff,energy:.93,
  horizon:0x304564,ground:[.009,.011,.016],level:.115,ibl:1.82,fill:1.46}
};
export function celestialDirection(id){
 const sky=skies[id];
 if(!sky)return null;
 const a=sky.azimuth*Math.PI/180,h=sky.altitude*Math.PI/180;
 return [Math.cos(h)*Math.cos(a),Math.sin(h),Math.cos(h)*Math.sin(a)];
}

const vertex=`
 varying vec3 axis;
 void main(){
  axis=position;
  vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position=clip.xyww;
 }`;
const fragment=`
 ${skyGradation}
 uniform sampler2D radiance;
 uniform vec3 low,soil;
 uniform float level;
 varying vec3 axis;
 void main(){
  vec3 d=normalize(axis);
  vec2 polar=vec2(atan(d.z,d.x)*.159154943+.5,asin(clamp(d.y,0.,1.))*.636619772);
  vec3 encoded=skyCode(radiance,polar);
  vec3 sky=(exp2(7.6*encoded)-1.)*.2*level;
  // Angular width of the haze stays below the low sun on the docks.
  vec3 light=mix(low,sky,smoothstep(.0,.032,d.y));
  #ifdef DIFFUSE_CAPTURE
   // Direct sunlight belongs to the key, especially in deep shade. Don't
   // duplicate the solar disc in the irradiance map when building the lobes.
   light=mix(soil,min(light,vec3(2.35*level)),smoothstep(-.09,.035,d.y));
  #endif
  gl_FragColor=vec4(light,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

export async function installCelestial(T,renderer,scene,terrain,id,low=false){
 const info=skies[id];
 const texture=await coastalTexture(T,'../lighting/sky/'+id+(low?'.sky-low.webp':'.sky.webp'),false);
 texture.wrapS=T.RepeatWrapping;
 const graded=!low&&(id==='ginestre'||id==='haruna');
 texture.minFilter=graded?T.LinearMipmapLinearFilter:T.LinearFilter;
 texture.magFilter=T.LinearFilter;
 texture.generateMipmaps=graded;
 texture.needsUpdate=true;
 const uniforms={
  low:{value:new T.Color(info.horizon)},sdir:{value:new T.Vector3(...celestialDirection(id))},
  soil:{value:new T.Color().setRGB(...info.ground)},level:{value:info.level},radiance:{value:texture}
 };
 function dome(probe){
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
   vertexShader:vertex,fragmentShader:fragment,side:T.BackSide,depthTest:false,depthWrite:false,
   uniforms,blending:T.NoBlending,defines:{...(probe?{DIFFUSE_CAPTURE:1}:{}),...(graded?{CONTINUOUS_SKY:1}:{})}
  }));
  mesh.name='Atmosphere / '+id+' measured radiance';
  mesh.frustumCulled=false;mesh.renderOrder=-10000;mesh.userData.photographicSky=true;
  return mesh;
 }
 let env;
 function integrate(){
  const sphere=dome(true),world=new T.Scene(),generator=new T.PMREMGenerator(renderer);
  world.add(sphere);
  try{
   const next=generator.fromScene(world,0,.1,20,{size:low?64:128});
   scene.environment=next.texture;scene.environmentIntensity=info.ibl;
   env?.dispose();env=next;
  }finally{
   sphere.geometry.dispose();sphere.material.dispose();generator.dispose();
  }
 }
 integrate();
 terrain.refreshSky=integrate;
 const sea=terrain.sea?.material.uniforms;
 if(sea?.coastPlate){
  sea.coastPlate.value=texture;
  sea.coastPlateOn.value=2;
 }
 const hemi=terrain.group.getObjectByProperty('isHemisphereLight',true);
 if(hemi){
  hemi.intensity=info.fill;
  if(id!=='akina')hemi.color.setHex(0xb4cff3);
 }
 if(terrain.sky?.isMesh)terrain.sky.visible=false;
 terrain.sky=dome(false);terrain.group.add(terrain.sky);
 terrain.sun.color.setHex(info.sun);
 terrain.sun.intensity=info.energy;
 scene.fog.color.setHex(info.horizon);
 if(id==='city')scene.fog.density=.00077;
 if(id==='ginestre')scene.fog.density=.00052;
}
