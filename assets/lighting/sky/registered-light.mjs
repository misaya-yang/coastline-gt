import {skyGradation} from './gradation.mjs';
import {loadDaySheet,pairSky,sheetSource} from './cloud-sheet.mjs';
import {regionalPlateFile,solarRegistration} from './regional-sky.mjs';
// Directions are measured from +X toward +Z. Plate rotations are shared
// by the visible dome, cloud projection and the filtered environment.
// The visible hemisphere, ground bounce, specular lobes and sun share a basis.
// A clear route loads its own exposure and, where needed, a CC0 cloud field.
import {coastalTexture} from '../../terrain/coastal-scans.mjs';

// The port capture was metered on the horizon. At 2.24 degrees the
// direct sun barely illuminates a horizontal surface. Meter open shade
// against a diffuse 18% card instead of using the noon sky/ground split.
// Integral of min(decoded sky, 2.35) * cos(theta) dOmega in linear Y:
// city.sky.webp .66639, city.sky-low.webp .66631. Lower 4.5 degrees of
// that photograph before disc removal give the horizon chromaticity.
const portLevel=1.30,portProbe=1.82;
const portDiffuse=.151*Math.PI/.18-.6664*portLevel*portProbe;
const skies={
 alpine:{azimuth:68,altitude:53.1298828125,sun:0xfff2dd,energy:3.83,
  horizon:0x8fb1da,ground:[.093,.105,.109],level:.91,ibl:1.22,fill:.51,
  plate:'galibier',lowPlate:'galibierLow'},
 bayin:{azimuth:210,altitude:47.8564453125,sun:0xfff1e1,energy:3.58,plate:'alpine',
  horizon:0xaec6d9,ground:[.070,.082,.044],level:.89,ibl:.965,fill:.43},
 forest:{azimuth:61.0400390625,altitude:28.5205078125,sun:0xffead1,energy:5.31,plate:'alder',lowPlate:'alderLow',
  horizon:0x96b4cc,ground:[.049,.063,.037],level:.89,ibl:1.16,fill:.53},
 desert:{azimuth:126,altitude:34.5,sun:0xffe5c5,energy:4.23,plate:'canyon',lowPlate:'canyonLow',
  horizon:0xa9b9c4,ground:[.173,.085,.046],level:.90,ibl:1.38,fill:.54},
 ginestre:{azimuth:131.0009765625, altitude:40.8251953125, sun:0xffedce, energy:4.24,
  horizon:0x94b6d0,ground:[.082,.072,.046],level:1,ibl:1.19,fill:.51},
 city:{azimuth:126.0791015625, altitude:2.2412109375, sun:0xffa960,energy:5.16,
  horizon:0xdbbda3,ground:[.069,.056,.043],level:portLevel,ibl:portProbe,fill:portDiffuse},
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
 ${sheetSource}
 uniform sampler2D radiance;
 #ifdef REGIONAL_PLATE
  uniform vec3 plateSolar,layerHaze,solarHaze;
  uniform float forwardHaze;
 #endif
 uniform vec3 low,soil,sdir;
 #ifdef ESTUARY
  uniform vec3 seaHaze,solarHaze;
 #endif
 uniform float level;
 varying vec3 axis;
 void main(){
  vec3 d=normalize(axis);
  vec2 polar=vec2(atan(d.z,d.x)*.159154943+.5,asin(clamp(d.y,0.,1.))*.636619772);
  #ifdef REGIONAL_PLATE
   polar.x+=plateSolar.x;
   polar.y=polar.y<plateSolar.z ? polar.y*plateSolar.y/plateSolar.z :
     mix(plateSolar.y,1.,(polar.y-plateSolar.z)/(1.-plateSolar.z));
  #endif
  vec3 encoded=skyCode(radiance,polar);
  vec3 sky=(exp2(7.6*encoded)-1.)*.2*level;
  #ifdef HIGH_PASS
   // Pizzo above the valley inversion. Replace some of the diffuse
   // aerosol return away from the disc with the spectral response of
   // molecular scattering. Bright cloud and direct sunlight stay neutral.
   float sunCos=dot(d,sdir);
   float blueRatio=(sky.b-sky.r)/max(.006,sky.b+sky.r);
   float openAir=smoothstep(.027,.29,blueRatio)*
    (1.-smoothstep(.59,.97,sunCos))*smoothstep(.02,.31,d.y);
   vec3 rayleigh=vec3(.46,.922,1.82);
   sky*=mix(vec3(1.),rayleigh,.81*openAir);
  #endif
  #ifdef FOREST_BASIN
   // Mist in the capture is in front of the blue sky, not a violet
   // skydome. Subtract only the broad nearly achromatic veil at altitude.
   float lum=dot(sky,vec3(.2126,.7152,.0722));
   float rimLight=smoothstep(.55,.96,dot(d,sdir));
   float opening=(1.-smoothstep(.98,2.32,lum))*smoothstep(.015,.30,d.y);
   vec3 highTint=vec3(.40,.79,1.38)*(1.-.57*rimLight)+vec3(.56,.43,.13)*rimLight;
   sky*=mix(vec3(1.),highTint,opening*.88);
  #endif
  #ifdef SCATTERED_CLOUD
   sky=scatterCloud(sky,d,sdir);
  #endif
  // Angular width of the haze stays below the low sun on the docks.
  #ifdef ESTUARY
   // At sea level a cold bank of cloud faces away from the setting sun.
   // Let the optical-depth limit and the dome converge to the same RGB.
   float mu=max(0.,dot(sdir,d)),m4=mu*mu*mu*mu;
   vec3 horizon=mix(seaHaze,solarHaze,.32*m4*(.48+.52*m4));
   // Longer path through the cool marine layer near the docks. Preserve
   // the original sun centre, cap the aureole short of the upper sky.
   float sunRim=exp(-8.6*(1.-mu))*exp(-3.4*max(0.,d.y-sdir.y));
   float clearance=smoothstep(.0,.32,d.y);
   vec3 extinction=mix(vec3(.77,.80,.93),vec3(1.13,.76,.47),m4);
   // Blue light is extinguished first along a shallow path through
   // the marine boundary layer. Keep high clouds lit on the far side.
   vec3 trans=mix(extinction,vec3(.76,.91,1.),clearance);
   float shallow=exp(-4.8*max(0.,d.y-sdir.y))*m4;
   trans*=exp(-vec3(.04,.51,1.53)*shallow);
   sky=sky*trans+vec3(2.3,.53,.085)*sunRim;
   float thickness=mix(.129,.029,m4*m4);
   vec3 light=mix(horizon,sky,smoothstep(-.004,thickness,d.y));
  #elif defined(REGIONAL_PLATE)
   // Use the far limit of the height integral across the lower sky.
   float mu=max(0.,dot(sdir,d)),m4=mu*mu*mu*mu;
   vec3 horizon=mix(layerHaze,solarHaze,forwardHaze*m4*(.48+.52*m4));
   vec3 light=mix(horizon,sky,smoothstep(-.012,.14+.055*m4,d.y));
  #else
   vec3 light=mix(low,sky,smoothstep(.0,.032,d.y));
  #endif
  #ifdef DIFFUSE_CAPTURE
   // Direct sunlight belongs to the key, especially in deep shade. Don't
   // duplicate the solar disc in the irradiance map when building the lobes.
   light=mix(soil,min(light,vec3(2.35*level)),smoothstep(-.09,.035,d.y));
  #endif
  gl_FragColor=vec4(light,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

export async function installCelestial(T,renderer,scene,terrain,id,low=false,layout='classic'){
 const estuary=id==='city';
 const info=skies[id];
 const source=(low&&info.lowPlate)||info.plate;
 const marine=id==='ginestre';
 const suffix=low&&!source?'.sky-low.webp':'.sky.webp';
 const sunDir=new T.Vector3(...celestialDirection(id));
 const [texture,sheet]=await pairSky(
  coastalTexture(T,'../lighting/sky/'+(source?regionalPlateFile(source):id+suffix),false),
  accept=>loadDaySheet(T,id,low,sunDir,info.sun,info.energy,accept)
 );
 texture.wrapS=T.RepeatWrapping;
 const graded=!low&&(id==='city'||id==='ginestre'||id==='haruna'||!!source);
 texture.minFilter=graded?T.LinearMipmapLinearFilter:T.LinearFilter;
 texture.magFilter=T.LinearFilter;
 texture.generateMipmaps=graded;
 texture.needsUpdate=true;
 const uniforms={
  ...sheet,
  ...(estuary?{seaHaze:{value:new T.Color(0x788795)},solarHaze:{value:new T.Color(0xdcb48b)}}:{}),
  low:{value:new T.Color(estuary?0x788795:info.horizon)},sdir:{value:sunDir},
  soil:{value:new T.Color().setRGB(...info.ground)},level:{value:info.level},radiance:{value:texture}
 };
 if(source||marine)Object.assign(uniforms,{
  // The Ligurian dome is already registered in the bake. Only the
  // common optical horizon varies with view direction.
  plateSolar:{value:source?solarRegistration(T,source,uniforms.sdir.value):new T.Vector3(0,.5,.5)},
  layerHaze:{value:uniforms.low.value.clone()},solarHaze:{value:uniforms.low.value.clone()},
  forwardHaze:{value:0}
 });
 function dome(probe){
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
   vertexShader:vertex,fragmentShader:fragment,side:T.BackSide,depthTest:false,depthWrite:false,
   uniforms,blending:T.NoBlending,defines:{...(id==='forest'?{FOREST_BASIN:1}:{}),...(id==='alpine'?{HIGH_PASS:1}:{}),...(sheet?{SCATTERED_CLOUD:1}:{}),...((source||marine)?{REGIONAL_PLATE:1}:{}),...(estuary?{ESTUARY:1}:{}),...(probe?{DIFFUSE_CAPTURE:1}:{}),...(graded?{CONTINUOUS_SKY:1}:{})}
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
 try{integrate();}catch(error){texture.dispose();uniforms.dayCondensate?.value.dispose();throw error;}
 terrain.refreshSky=integrate;
 terrain.disposeSky=()=>{env?.dispose();env=null;uniforms.dayCondensate?.value.dispose();};
 const sea=terrain.sea?.material.uniforms;
 if(sea?.coastPlate){
  sea.coastPlate.value=texture;
  sea.coastPlateOn.value=2;
 }
 const hemi=terrain.group.getObjectByProperty('isHemisphereLight',true);
 if(hemi){
  hemi.intensity=info.fill;
  if(id==='city'){
   hemi.color.setRGB(1.225,.937,.963);
   hemi.groundColor.copy(uniforms.soil.value).multiplyScalar(Math.PI/info.fill);
  }else if(id!=='akina')hemi.color.setHex(0xb4cff3);
  if(source)hemi.groundColor.setRGB(...info.ground).multiplyScalar(2.1);
 }
 if(terrain.sky?.isMesh)terrain.sky.visible=false;
 terrain.sky=dome(false);terrain.group.add(terrain.sky);
 terrain.sun.color.setHex(info.sun);
 terrain.sun.intensity=info.energy;
 scene.fog.color.copy(uniforms.low.value);
 if(id==='city')scene.fog.density=.00077;
 if(marine)scene.fog.density=.000373;
 if(id==='forest')scene.fog.density=.00054;
}
