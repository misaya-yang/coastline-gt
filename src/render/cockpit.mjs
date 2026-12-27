// Physical eye and steering column coordinates in metres in the sprung shell.
// No timeline. Roll, lift, steering and gauges all come from the player's vehicle.
import {linkCabin} from './cabin-programs.mjs';
import {fitWindscreen} from './windscreen.mjs';

import {raceSeat,raceFov,cornerGlance} from './race-seat.mjs';
import {registerDriver} from '../vehicles/cabin-fit.mjs';

const limit=(n,k)=>Math.max(-k,Math.min(k,n));
function readDial(needle,reading){
 if(!needle||!Number.isFinite(needle.userData.range)||needle.userData.range<=0)return;
 const {sweep,range}=needle.userData;
 needle.rotation.z=sweep*Math.min(1,Math.max(0,reading/range));
}

// Minimum emission of the actual scales, light pipes and needle inserts.
// A fitted cluster and the original car can share the same surface.
const panelLight=new Map([
 ['Instrument graduations',[.52,.94]],
 ['Analogue parked needles',[.95,1.35]],
 ['Tachometer redline',[.57,.83]],
 ['Silk-screened instrument numerals',[.52,.88]],
 ['Light-pipe readout needle',[.73,.93]],
 ['Instrument redline and marker',[.46,.72]],
 ['Ice blue TFT pixels',[.70,.79]],
 ['Dim backlit status readout',[.55,.66]]
]);

// The vehicle probe is outside the glass and the leather was authored for
// the showroom. Capture a small amount of side-window fill on the hands and
// the rim. At night use the instrument cluster as the local spill source.
// Only these passenger-compartment materials receive this lighting.
function cabinLight(T,skin,wheel,speedo,vintage,night,rain){
 const lamps=[],rims=[],source={value:new T.Vector3()};
 const cold=!vintage;
 skin.traverse(o=>{
  const mat=o.material,levels=panelLight.get(mat?.name);
  if(!levels||lamps.some(([m])=>m===mat))return;
  lamps.push([mat,mat.emissiveIntensity,Math.max(mat.emissiveIntensity,levels[Number(!!night)])]);
 });
 function addLight(mat){
  const build=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|window-fill-v1-'+[night,cold,rain].join('-');
  mat.onBeforeCompile=function(shader,renderer){
   build.call(this,shader,renderer);
   shader.uniforms.clusterEye=source;
   const spill=night?`
    vec3 toCluster=clusterEye+vViewPosition;
    float panelDist=max(dot(toCluster,toCluster),.002);
    float backLight=max(.0,dot(normal,toCluster*inversesqrt(panelDist)));
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*
     ${cold?'vec3(.51,.77,1.)':'vec3(1.,.48,.19)'}*(.019+.061*backLight)/(.052+panelDist);
   `:'';
   shader.fragmentShader='uniform vec3 clusterEye;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    float windowFill=max(0.,dot(normal,vec3(-.64,.72,.27)));
    float edgeLight=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
    reflectedLight.indirectDiffuse*=1.+(.32+1.26*windowFill+.78*edgeLight)*${rain?'1.34':'0.46'};
    ${spill}
   `);
  };
 }
 for(const part of wheel.children){
  if(!['Leather rim and horn skin','Perforated leather rim'].includes(part.material?.name))continue;
  const rim=part.material.clone();
  rim.onBeforeCompile=part.material.onBeforeCompile;
  rim.customProgramCacheKey=part.material.customProgramCacheKey;
  addLight(rim);
  rims.push([part,part.material,rim]);
 }
 return {
  set(on){
   for(const [mat,original,lit] of lamps)mat.emissiveIntensity=on?lit:original;
   for(const [o,old,rim] of rims)o.material=on?rim:old;
  },
  hands(root){
   const seen=new Set();
   root.traverse(o=>{
    if(o.material&&!seen.has(o.material)){seen.add(o.material);addLight(o.material);}
   });
  },
  aim(camera){
   if(!night||!speedo)return;
   camera.updateMatrixWorld();
   speedo.getWorldPosition(source.value).applyMatrix4(camera.matrixWorldInverse);
  },
  dispose(){for(const [, ,rim] of rims)rim.dispose();}
 };
}

export function createCockpit(T,car,camera,rain,high,night,fitting){
 const {config,kit,skin,wheel}=registerDriver(T,car,fitting);
 const racing=raceSeat(car.model,config);
 const speedo=skin.getObjectByName('driver-speedometer-needle');
 const tach=skin.getObjectByName('driver-tachometer-needle');
 const eye=new T.Vector3(),body=new T.Quaternion();
 // On the F40 and Chiron the wheel and gauges belong to the real exterior
 // shell. A cached shell must not carry the last turn or RPM into the garage.
 const parked=[wheel,speedo,tach].filter(Boolean).map(part=>[part,part.rotation.z]);
 let exteriorNear,exteriorFov;
 // The donor glazing is lit for an exterior observer. In the cabin the dark
 // interior faces a laminated pane (Chiron has two skins). Keep its original
 // Fresnel at grazing angles, with the correct transmission per interface.
 const glass=skin.getObjectByName(config.glass)?.material;
 const windowLoss=glass?.opacity,windowLight=glass?.envMapIntensity,windowSpec=glass?.specularIntensity,side=glass?.side;
 const lighting=cabinLight(T,skin,wheel,speedo,car.model==='f40',night,rain);
 const visor=rain?fitWindscreen(T,skin,car.model,config.pane,config.parked):null;
 let seat=config,glance=0,level=0;
 let lateral=0,brake=0,heave=0,rest=null,turn=0,active=false,disposed=false,hands,gloves,mirror;
 // Prepare only the selected car. It stays in the exterior configuration.
 // A late network response must never bring the driving rig into an exterior shot.
 const fitted=import('../vehicles/driver-hands.mjs').then(async({attachDriver})=>{
  if(disposed)return;
  const rig=await attachDriver(T,wheel);
  if(disposed){rig.dispose();return;}
  hands=rig;gloves=wheel.getObjectByName('driver-gloves');
  if(gloves){lighting.hands(gloves);gloves.visible=active;}
 }).catch(error=>console.warn('Driver rig unavailable',error.message));
 const reflected=high?import('./driver-mirror.mjs').then(({fitMirror})=>{
  if(!disposed)mirror=fitMirror(T,skin,car.model,seat.eye);
 }).catch(error=>console.warn('Driver mirror unavailable',error.message)):null;
 // The HUD samples the physics state less often than the interpolated
 // steering and needle poses. Latch just the two numerical readouts at
 // that instant, including the frame on which the HUD itself is painted.
 const digits={speed:0,gear:0,rpm:0,redline:0};
 let latched=false;
 function syncInstruments(state){
  if(!active||disposed)return;
  latched=true;
  digits.speed=state.speed;digits.gear=state.gear;
  digits.rpm=state.rpm;digits.redline=state.redline;
  kit?.update?.(digits,0);
 }
 function update(state,dt,cut,reduced,driver=false,fovSetting){
  if(disposed)return;
  const next=driver?racing:config;
  if(next!==seat){
   seat=next;cut=true;
   mirror?.align(seat.eye);
  }
  if(!active||cut){
   if(!active){exteriorNear=camera.near;exteriorFov=camera.fov;kit?.show();}
   active=true;lighting.set(true);
   if(glass?.transparent){
    // The exterior probe sees the road, not the inside of the dashboard.
    // Retain grazing tint without projecting a second centre line onto it.
    glass.opacity=config.loss??(car.model==='f40'?.054:.028);glass.envMapIntensity=.080;
    if(windowSpec!==undefined)glass.specularIntensity=windowSpec*.22;
    if(glass.side!==T.DoubleSide){glass.side=T.DoubleSide;glass.needsUpdate=true;}
   }
   camera.userData.cockpit=true;
   rest=state.wheels?.map(w=>w.compression);
   lateral=brake=heave=turn=glance=level=0;
  }
  const smooth=cut?1:-Math.expm1(-Math.max(0,dt)*12);
  const accel=reduced?0:limit(state.lateralAccel*.102,1.5);
  lateral+=(accel-lateral)*smooth;
  brake+=((reduced?0:limit(-state.longitudinalAccel*.102,1.5))-brake)*smooth;
  let loadDelta=0;
  if(rest&&!reduced)for(let i=0;i<4;i++)loadDelta+=(state.wheels[i].compression-rest[i])*.25;
  const rise=reduced?0:limit(loadDelta*.20-(state.suspensionTravel||0)*.12,.009);
  heave+=(rise-heave)*smooth;
  // +Z faces forward. Positive steering turns the top of the rim towards -X.
  // Compress only the visible rim travel outside the usual steering range.
  // A full hand-over-hand turn would block the vanishing point at this eye.
  const angle=1.10*Math.tanh(state.steer*config.ratio/1.10);
  turn+=(angle-turn)*(cut?1:-Math.expm1(-dt*36));
  wheel.rotation.z=turn;
  readDial(speedo,Math.abs(state.speed)*3.6);readDial(tach,state.rpm||0);
  visor?.update(dt,state.speed,reduced,state.precipitation);
  if(latched){digits.rpm=state.rpm;digits.redline=state.redline;}
  kit?.update?.(latched?digits:state,dt);
  hands?.update(turn);
  if(gloves)gloves.visible=true;
  skin.getWorldQuaternion(body);
  eye.fromArray(seat.eye);
  // Share a damped glance across seats. Opposite lock should not kick the
  // stock camera from one A-pillar to the other during a slide.
  const grade=car.roadPlane?-car.roadPlane.rotation.x:(state.roadPitch||0);
  level+=(limit((driver?.255:.17)*grade,.053)-level)*(cut||reduced?1:-Math.expm1(-dt*9));
  glance+=((reduced?0:cornerGlance(state,turn)*(driver?1:.62))-glance)*(cut?1:-Math.expm1(-dt*7.4));
  if(driver){
   // Leave room under the header at full brake and on compressions. Keep
   // suspension pitch through the shell transform, not a second road tilt.
   eye.x+=lateral*.009;eye.z+=brake*.010;eye.y+=heave*.50-.002*brake;
  }else{
   eye.x+=lateral*.018;eye.z+=brake*.019;eye.y+=heave-.004*brake;
  }
  camera.position.copy(eye).applyMatrix4(skin.matrixWorld);
  camera.quaternion.copy(body);
  camera.rotateY(Math.PI+(reduced?0:glance));
  camera.rotateX((seat.pitch??-.054)-level-brake*(driver?.005:.011));
  camera.rotateZ(lateral*(driver?.007:.012));
  lighting.aim(camera);
  const fov=driver?raceFov(fovSetting):config.fov+(camera.aspect<1.55?6:0);
  if(camera.near!==.045||camera.fov!==fov){
   camera.near=.045;camera.fov=fov;camera.updateProjectionMatrix();
  }
 }
 function hide(){
  if(!active)return;
  active=false;latched=false;lighting.set(false);
  if(glass?.transparent){
   glass.opacity=windowLoss;glass.envMapIntensity=windowLight;
   if(windowSpec!==undefined)glass.specularIntensity=windowSpec;
   if(glass.side!==side){glass.side=side;glass.needsUpdate=true;}
  }
  camera.userData.cockpit=false;
  camera.near=exteriorNear;camera.fov=exteriorFov;camera.updateProjectionMatrix();
  for(const [part,angle] of parked)part.rotation.z=angle;
  if(gloves)gloves.visible=false;
  mirror?.hide();
  visor?.hide();kit?.hide();
 }
 function rearView(renderer,scene,dt){
  if(!active||!mirror||dt<=0)return;
  try{mirror.update(renderer,scene,dt,camera);}
  catch(error){mirror.dispose();mirror=null;console.warn('Using physical mirror surface',error.message);}
 }
 // Linked GLSL alone does not exercise the actual vertex layouts, MSAA and
 // blend/depth state. Some drivers defer that last step to the first draw.
 // Draw inside the countdown frame, before the real exterior clears and
 // paints the target. Keep the player's view, viewport and shadow cache.
 function primeView(renderer,scene,optics){
  const shadow=renderer.shadowMap,auto=shadow.autoUpdate,due=shadow.needsUpdate;
  const probe=new T.PerspectiveCamera(config.fov,camera.aspect,.045,camera.far);
  skin.updateWorldMatrix(true,true);
  probe.position.fromArray(config.eye).applyMatrix4(skin.matrixWorld);
  skin.getWorldQuaternion(probe.quaternion);
  probe.rotateY(Math.PI);probe.rotateX(config.pitch??-.054);
  probe.userData.cockpit=true;
  const glassSide=glass?.side,wasVisible=gloves?.visible;
  try{
   shadow.autoUpdate=shadow.needsUpdate=false;
   kit?.show();lighting.set(true);
   if(gloves)gloves.visible=true;
   if(glass?.transparent&&glassSide!==T.DoubleSide){glass.side=T.DoubleSide;glass.needsUpdate=true;}
   mirror?.update(renderer,scene,1/60,probe);
   if(optics?.active)optics.withWorldTarget(()=>renderer.render(scene,probe));
   else if(!renderer.getRenderTarget()&&renderer.autoClear){
    // Use the actual canvas format and MSAA configuration even on phones.
    // The scissor restricts raster work without rebuilding a second target.
    const box=renderer.getScissor(new T.Vector4()),clip=renderer.getScissorTest();
    try{
     renderer.setScissor(0,0,1,1);renderer.setScissorTest(true);
     renderer.render(scene,probe);
    }finally{renderer.setScissor(box);renderer.setScissorTest(clip);}
   }
  }finally{
   shadow.autoUpdate=auto;shadow.needsUpdate=due;
   if(gloves)gloves.visible=wasVisible;
   if(glass?.transparent&&glass.side!==glassSide){glass.side=glassSide;glass.needsUpdate=true;}
   mirror?.hide();kit?.hide();lighting.set(false);
  }
 }
 async function prepare(renderer,scene,optics){
  if(disposed||active)return;
  function submit(){
   lighting.set(true);
   const old=glass?.side;
   if(glass?.transparent)glass.side=T.DoubleSide;
   try{return linkCabin(renderer,camera,scene,skin,optics,()=>disposed);}
   finally{
    if(glass?.transparent)glass.side=old;
    lighting.set(false);
   }
  }
  const first=submit();
  await Promise.all([fitted,reflected]);
  await Promise.all([first,(gloves||mirror)&&!disposed?submit():null]);
  if(!disposed&&!active)return ()=>{if(!disposed&&!active)primeView(renderer,scene,optics);};
 }
 return {update,syncInstruments,hide,fitted,prepare,rearView,snapshot:()=>active?{seat:seat===racing?'race':'standard',glance,turn,eye:eye.toArray(),driver:!!gloves?.visible,
   mirrors:mirror?.snapshot?.()??null,
   speedNeedle:speedo?.rotation.z,tachNeedle:tach?.rotation.z,wiper:visor?.snapshot()??null}:null,
  dispose(){
   if(disposed)return;
   disposed=true;hide();
   lighting.dispose();hands?.dispose();visor?.dispose();mirror?.dispose();kit?.dispose();
  }};
}
