// A selectable art sample on Red Mesa's original driving line. This module
// replaces regional scenery before assembly. No second terrain below it.
import {skyDome} from '../../../assets/terrain/regional-landscape.mjs';
import {mountRegionalSky} from '../../../assets/lighting/sky/regional-sky.mjs';
import {coastalTexture} from '../../../assets/terrain/coastal-scans.mjs';
import {loadSurvey} from '../../../assets/terrain/mesa-survey/survey.mjs';
import {plantRiver} from '../../../assets/terrain/mesa-flora/riparian.mjs';
import {plantMesa} from '../../../assets/terrain/mesa-flora/index.mjs';
import {loadOutcrops} from '../../../assets/terrain/mesa-outcrops/loader.mjs';
import {weatherMesaMetal} from '../../../assets/track/mesa-metal/index.mjs';
import {dressCanyonRoad} from '../../../assets/track/mesa-metal/roadside.mjs';
import {installRanch} from '../../../assets/terrain/fruita-ranch/index.mjs';
import {resurfaceMesa} from '../../../assets/track/mesa-pavement/index.mjs';
import {followSun} from '../../render/sun-shadow.mjs';
import {canyonAir} from '../../weather/canyon-air.mjs';
import {skylineMask} from './skyline.mjs';
import {daylight,incidentMeter,installLight,loadLight} from './indirect.mjs';
import {loadScarps} from '../../../assets/terrain/mesa-survey/scarps.mjs';
import {mountScarps} from './scarps.mjs';
import {loadSouthernBeds,mountSouthernBeds} from './southern-beds.mjs';
import {mountUpperLedges} from './upper-ledges.mjs';
import {coatFragments} from './clast-surface.mjs';
import {placeTalus} from './talus.mjs';
import {buildField} from './field.mjs';
import {surfaceMaterial} from './surface.mjs';
import {bakeMesaDrainage} from './drainage.mjs';
import {cutStations,placeOutcrops,contactField} from './outcrops.mjs';
import {wetBodywork} from '../../weather/rain-on-paint.mjs';
import {localReflections} from '../../render/reflections.mjs';

export async function createMesaScene(T,scene,track,weather,{low=false,model}={}){
 const wet=weather==='rain';
 const cl=wet?{...daylight,horizon:0x7f91a0,zenith:0x485866,sun:0xd9e2ed,dir:[.707,.48,.707]}:daylight;
 const air=canyonAir(weather,low);
 const group=new T.Group();
 group.name='Red Mesa Run / Fruita gorge';
 scene.add(group);
 const sky=skyDome(T,group,cl,'desert');
 // Sky vertices already project to the far plane. Draw after opaque
 // surfaces so a road, cliff or body panel can reject the sky fragment.
 sky.material.depthTest=true;
 sky.renderOrder=10000;
 if(wet)sky.material.defines.MESA_STORM=1;
 scene.background=new T.Color(cl.horizon);
 scene.fog=new T.FogExp2(cl.horizon,wet?.00175:.00034);
 const dir=new T.Vector3(...cl.dir).normalize();
 const sun=new T.DirectionalLight(cl.sun,wet?.64:weather==='fog'?2.23:daylight.energy);
 sun.castShadow=true;sun.position.copy(dir).multiplyScalar(124);
 const bounce=wet?new T.HemisphereLight(0xd4e3ef,0x827365,1.05):new T.HemisphereLight(0xb6d4ff,0xc48860,.47);
 if(weather==='fog')bounce.intensity=.86;
 group.add(sun,sun.target,bounce);
 const follow=followSun(T,sun,dir);
 const contacts=contactField(T,low);
 const f40Panels=()=>Promise.all([
   import('../../../assets/cars/f40/coachwork.mjs').then(m=>m.loadPanels(T)),
   import('../../../assets/cars/f40/plate.mjs').then(m=>m.mountFruitaPlate)
  ]);
 const [survey,material,rocks,scarps,reflectionField,body,southernBeds]=await Promise.all([
  loadSurvey(),
  surfaceMaterial(T,contacts,{low,wet}),loadOutcrops(T,{low}),loadScarps(low),
  weather==='clear'?loadLight(T):null,
  !low&&model==='f40'?f40Panels():null,
  low?null:loadSouthernBeds(),
  mountRegionalSky(T,sky,weather==='clear'?(low?'canyonLow':'canyon'):wet?'storm':'fruita',file=>coastalTexture(T,'../lighting/sky/'+file,false)),resurfaceMesa(T,track)
 ]);
 if(!low&&weather==='clear'){
  sky.userData.cloudLayer=[505,.51];
  const map=sky.material.uniforms.plate?.value;
  if(map){
   map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true;
   sky.material.defines.CONTINUOUS_SKY=1;
  }
 }
 const cuts=cutStations(track,rocks);
 const field=buildField(T,track,survey,dir,cuts,{low});
 const upper=mountUpperLedges(T,group,material,field,low);
 const previousFlow=material.userData.flow;
 material.userData.flow=bakeMesaDrainage(T,field,low);
 previousFlow.texture.dispose();
 await track.furnitureReady;
 await weatherMesaMetal(T,track);
 scene.environmentIntensity=wet?.96:weather==='clear'?.71:.86;
 if(wet){
  // Wet rock darkens without turning the cliff into a mirror.
  for(const material of new Set(rocks.map(scan=>scan.material))){
   material.color.setRGB(.62,.67,.72);material.roughness=.86;
  }
 }
 coatFragments(rocks,material,wet);
 const illuminate=wet?null:skylineMask(T,field.lightBoundary,low);
 const indirect=reflectionField?installLight(scene,reflectionField):null;
 field.mount(group,material);
 if(southernBeds)mountSouthernBeds(T,group,material,field,southernBeds);
 mountScarps(T,group,material,field,scarps);
 const setting={track,field,low,wet};
 dressCanyonRoad(T,group,setting);
 const farm=installRanch(T,group,setting);
 const talus=placeTalus(T,group,field,track,rocks,{low,contacts});
 const deposits=placeOutcrops(T,group,cuts,rocks,field,contacts,track,{low});
 const ecology={track,low,ground:field.ground,near:field.near};
 const [plants,river,ranch]=await Promise.all([plantMesa(T,group,ecology),plantRiver(T,group,ecology),farm,upper]);
 for(const {x,z,height,yaw} of [...plants.rows,...river.rows]){
  contacts.stamp(x,z,.28+height*.87,.26+height*.77,yaw,.71);
 }
 let probe;
 function refreshSky(renderer){
  if(!renderer.extensions.has('EXT_color_buffer_float'))return;
  // Integrate the visible hemisphere rather than lighting the paint with
  // another route's probe. The lower hemisphere is diffuse desert bounce.
  // Near glossy lobes use the moving world capture instead.
  const studio=new T.Scene(),dome=sky.clone();
  dome.material=sky.material.clone();
  dome.material.uniforms.plate=sky.material.uniforms.plate;
  dome.material.fragmentShader=dome.material.fragmentShader.replace('gl_FragColor=vec4(color,1.);',
    'color=mix(vec3(.144,.089,.058),min(color,vec3(2.35)),smoothstep(-.09,.04,v.y));gl_FragColor=vec4(color,1.);');
  studio.add(dome);
  const gen=new T.PMREMGenerator(renderer);
  try{
   probe?.dispose();
   probe=gen.fromScene(studio,0,.1,20,{size:low?64:128});
   scene.environment=probe.texture;
  }finally{gen.dispose();dome.material.dispose();}
 }
 let meter;
 function light(renderer){
  refreshSky(renderer);
  const shadow=sun.shadow;
  const pixels=low?1024:wet?1536:2560;
  shadow.mapSize.set(pixels,pixels);
  Object.assign(shadow.camera,{left:-62,right:62,bottom:-62,top:62,near:1,far:270});
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias=.026;shadow.bias=-.000129;
  renderer.toneMappingExposure=wet?.85:.91;
  if(weather==='clear'){
   const measure=incidentMeter(field,renderer.toneMappingExposure);
   meter=(pose,clock)=>{renderer.toneMappingExposure=measure(pose,clock);};
  }
 }
 return {group,sun,sky,air,climate:'desert',groundY:field.ground,renderedGroundY:field.ground,
  scansReady:Promise.resolve(material),light,refreshSky,
  disposeSky(){probe?.dispose();probe=null;},
  illuminate(){illuminate?.(scene,material);indirect?.();},
  groundVertexAt(x,z,site){
   site.y=field.ground(x,z);
   site.r=.211;site.g=.146;site.b=.098;
  },
  async prepareCar(car){
   if(!low&&car.model==='f40'){
    const panels=body??await f40Panels();
    panels[0](car);panels[1](T,car);
   }
   return wetBodywork(car,weather);
  },
  reflections:(renderer,car)=>localReflections(T,renderer,scene,car),
  update(clock,camera,pose,calm){
   if(!calm)meter?.(pose,clock);
   air.update(calm?0:clock);
   follow(camera);field.update(camera,pose);
   deposits.update(camera);talus.update(camera);plants.update(camera,pose);river.update(camera,pose);
   ranch?.update?.(camera);
  }
 };
}
