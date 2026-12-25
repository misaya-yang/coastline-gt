// Rain scattering is specified in world metres. Keep the rain and the
// photographic cloud ceiling in each course's own lighting frame.
import {banks,rainColumn,rainCeiling} from './rain-banks.mjs';
import {canyonAir} from './canyon-air.mjs';
import {coastalTexture} from '../../assets/terrain/coastal-scans.mjs';
import {alderAtmosphere,alderCloudCeiling,alderHorizon,buildAlderAirField} from '../../assets/terrain/alder-atmosphere.mjs';

const profile={
 // hemisphere, azimuth in turns, extinction, column scale, exposure, diffuse ground response
 ginestre:['ginestre-rain',.08,.00067,72,1.07,[.078,.087,.095]],
 alpine:  ['alpine-rain',.48,.00057,105,1.15,[.138,.139,.148]],
 bayin:   ['bayin-rain',.05,.00048,85,1.09,[.135,.109,.071]],
 haruna:  ['storm',.64,.00136,59,.93,[.065,.071,.056]],
 akina:   ['storm',.64,.00158,46,.166,[.021,.028,.039]],
 forest:  ['storm',.33,.00123,53,.63,[.047,.058,.041]],
 city:    ['city-rain',.80,.00089,62,1.04,[.077,.081,.088]],
 desert:  ['storm',.44,.00121,72,.99,[.13,.075,.046]]
};

export function regionalAir(id,low,options){
 if(id==='akina'&&options?.track?.day)id='haruna';
 if(id==='forest')return alderAtmosphere(low,options);
 const front=banks[id]?.front;
 const column=canyonAir('rain',low,{regional:true});
 const [,,density,scale]=profile[id];
 return {...column,key:'|storm-air-'+id+(low?'-low':''),
  code(source){
   if(front)return rainColumn(id,low)+source.replace('return mix(surface,air,f);',
     'return rainPath(mix(surface,air,f),ray);');
   // Below cloud base, keep the band's relative elevation in the local
   // road datum. A switchback at altitude must not start in solid cloud.
   return column.code(source).replace('float mistLayer(vec3 p){',
      'float mistLayer(vec3 p){p.y-=cameraPosition.y-3.;');
  },
  tune(U){
   U.coastAirRho.value=density;
   U.coastAirLayer.value.y=1/scale;
   U.coastAirLayer.value.z=.31;
   if(front)U.coastAirSky.value.setRGB(...banks[id].horizon);
   else U.coastAirSky.value.multiplyScalar(.76);
   U.coastAirLight.value.copy(U.coastAirSky.value).multiplyScalar(1.13);
   // Probe and lighting are now both overcast. Avoid blending in a second
   // grey hemisphere at every material, particularly under a closed canopy.
   U.coastWxIBL.value.x=0;
   U.coastAirSunK.value=.11;
  }
 };
}

export async function lightRain(T,renderer,scene,terrain,id,low,track){
 if(id==='akina'&&track?.day)id='haruna';
 const cloud=scene.getObjectByName('Weather / cloud ceiling');
 if(!cloud)return;
 const alder=id==='forest';
 if(alder&&track&&terrain.groundY&&terrain.air?.configure){
  const {alderRainCanopy}=await import('../../assets/terrain/alder-landscape.mjs');
  const surface=terrain.renderedGroundY??terrain.groundY.rendered??terrain.groundY;
  terrain.air.configure(T,buildAlderAirField(track,surface,alderRainCanopy(terrain.group),{low}));
 }
 const [plate,azimuth,,,intensity,soil]=profile[id];
 const map=await coastalTexture(T,'../lighting/sky/'+plate+'.sky.webp',false);
 map.colorSpace=T.NoColorSpace;
 map.wrapS=T.RepeatWrapping;
 map.magFilter=map.minFilter=T.LinearFilter;
 map.generateMipmaps=false;
 map.needsUpdate=true;
 const m=cloud.material;
 m.uniforms.wxCapture={value:map};
 m.uniforms.wxSun={value:new T.Vector3(azimuth,intensity,id==='akina'?.49:.76)};
 m.uniforms.wxGround={value:new T.Color().setRGB(...soil)};
 if(alder)m.uniforms.alderSkyHorizon={value:new T.Color().setRGB(...alderHorizon)};
 const bank=banks[id]?.front;
 // The mesa roads look down on the distant skyline. Keep those shallow
 // downward rays in the same overcast radiance as the obscured terrain.
 const groundFade=id==='desert'?'-0.22,-0.075':'-0.10,0.018';
 if(bank)m.uniforms.mesaWeatherClock=terrain.air.uniforms.mesaWeatherClock;
 const sea=terrain.sea?.material?.uniforms;
 if(id==='ginestre'&&sea?.coastShower){
  sea.coastPlate.value=map;
  sea.coastPlateOn.value=3;
  sea.coastShower.value.set(azimuth,intensity,...banks[id].wind);
  sea.coastFrontClock=m.uniforms.mesaWeatherClock;
  sea.coastRainHorizon.value.setRGB(...banks[id].horizon);
 }
 m.fragmentShader=alder?alderCloudCeiling:bank?rainCeiling(id,low):`uniform sampler2D wxCapture;uniform vec3 wxSun,wxGround;
 varying vec3 wxDir;uniform vec3 wxAir,wxTop;uniform float wxClock;
 void main(){
   vec3 d=normalize(wxDir);float h=max(0.,d.y);
   float u=atan(d.z,d.x)*.159154943+.5+wxSun.x;
   vec3 encoded=texture2D(wxCapture,vec2(u+wxClock*.00016,asin(clamp(h,0.,1.))*.63662)).rgb;
   vec3 cloud=(exp2(encoded*7.6)-1.)*.2;
   vec3 overcast=cloud*wxSun.y;
   // Preserve a blue night sky towards the summit without reintroducing
   // daytime specular peaks on the shaded forest floor.
   overcast=mix(overcast,overcast.b*vec3(.59,.81,1.12),.65*step(wxSun.y,.1));
   vec3 shell=mix(wxAir*wxSun.z,overcast,smoothstep(.02,.39,h));
   gl_FragColor=vec4(mix(wxGround,shell,smoothstep(${groundFade},d.y)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;
 m.toneMapped=true;m.needsUpdate=true;
 // Integrate identical angular radiance for the wet road and clearcoat.
 // A single small capture is sufficient. No per-frame reflection pass.
 function bake(){
  if(!renderer.extensions.has('EXT_color_buffer_float'))return;
  const sky=new T.Scene(),dome=cloud.clone();
  sky.add(dome);
  const gen=new T.PMREMGenerator(renderer);
  try{
   const probe=gen.fromScene(sky,0,.1,20,{size:low?64:128});
   if(scene.environment===terrain.rainProbe?.texture)scene.environment=null;
   terrain.rainProbe?.dispose();
   terrain.rainProbe=probe;
   scene.environment=probe.texture;
    scene.environmentIntensity=id==='akina'?1.48:id==='haruna'?1.24:alder?1.04:1.18;
  }finally{gen.dispose();}
 }
 terrain.refreshSky=bake;
 terrain.disposeSky=()=>{
  if(scene.environment===terrain.rainProbe?.texture)scene.environment=null;
  terrain.rainProbe?.dispose();
  terrain.rainProbe=null;
 };
 bake();
}
