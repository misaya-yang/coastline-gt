// Physical eye and steering column coordinates in metres in the sprung shell.
// No timeline. Roll, lift, steering and gauges all come from the player's vehicle.
import {fitWindscreen} from './windscreen.mjs';

import {registerDriver} from '../vehicles/cabin-fit.mjs';

const limit=(n,k)=>Math.max(-k,Math.min(k,n));
function readDial(needle,reading){
 if(!needle||!Number.isFinite(needle.userData.range)||needle.userData.range<=0)return;
 const {sweep,range}=needle.userData;
 needle.rotation.z=sweep*Math.min(1,Math.max(0,reading/range));
}

// The vehicle probe is outside the glass and the leather was authored for
// the showroom. Capture a small amount of side-window fill on the hands and
// the rim. At night use the instrument cluster as the local spill source.
// Only these passenger-compartment materials receive this lighting.
function cabinLight(T,skin,wheel,speedo,vintage,night,rain){
 const lamps=[],rims=[],source={value:new T.Vector3()};
 const cold=!vintage;
 if(night)skin.traverse(o=>{
  if(!o.isMesh||!['Instrument graduations','Analogue parked needles'].includes(o.material.name))return;
  lamps.push([o.material,o.material.emissiveIntensity]);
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
  if(part.material?.name!=='Leather rim and horn skin')continue;
  const rim=part.material.clone();
  rim.onBeforeCompile=part.material.onBeforeCompile;
  rim.customProgramCacheKey=part.material.customProgramCacheKey;
  addLight(rim);
  rims.push([part,part.material,rim]);
 }
 return {
  set(on){
   for(const [mat,v] of lamps)mat.emissiveIntensity=on?(mat.name==='Instrument graduations'?.87:1.11):v;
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
 const speedo=skin.getObjectByName('driver-speedometer-needle');
 const tach=skin.getObjectByName('driver-tachometer-needle');
 const exteriorNear=camera.near,eye=new T.Vector3(),body=new T.Quaternion();
 // The donor glazing is lit for an exterior observer. In the cabin the dark
 // interior faces a laminated pane (Chiron has two skins). Keep its original
 // Fresnel at grazing angles, with the correct transmission per interface.
 const glass=skin.getObjectByName(config.glass)?.material;
 const windowLoss=glass?.opacity,windowLight=glass?.envMapIntensity,side=glass?.side;
 const lighting=cabinLight(T,skin,wheel,speedo,car.model==='f40',night,rain);
 const visor=rain?fitWindscreen(T,skin,car.model,config.pane,config.parked):null;
 let lateral=0,brake=0,heave=0,rest=null,turn=0,active=false,disposed=false,hands,gloves,mirror;
 // Extras load only for the installed car after the player asks to sit inside.
 // A late network response must never bring the driving rig into an exterior shot.
 const fitted=import('../vehicles/driver-hands.mjs').then(async({attachDriver})=>{
  if(disposed)return;
  const rig=await attachDriver(T,wheel);
  if(disposed){rig.dispose();return;}
  hands=rig;gloves=wheel.getObjectByName('driver-gloves');
  if(gloves){lighting.hands(gloves);gloves.visible=active;}
 }).catch(error=>console.warn('Driver rig unavailable',error.message));
 if(high)import('./driver-mirror.mjs').then(({fitMirror})=>{
  if(!disposed)mirror=fitMirror(T,skin,car.model,config.eye);
 }).catch(error=>console.warn('Driver mirror unavailable',error.message));
 function update(state,dt,cut,reduced){
  if(!active||cut){
   if(!active)kit?.show();
   active=true;lighting.set(true);
   if(glass?.transparent){
    glass.opacity=config.loss??(car.model==='f40'?.054:.028);glass.envMapIntensity=.29;
    if(glass.side!==T.DoubleSide){glass.side=T.DoubleSide;glass.needsUpdate=true;}
   }
   camera.userData.cockpit=true;
   rest=state.wheels?.map(w=>w.compression);
   lateral=brake=heave=turn=0;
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
  kit?.update?.(state,dt);
  hands?.update(turn);
  if(gloves)gloves.visible=true;
  visor?.update(dt,state.speed,reduced);
  skin.getWorldQuaternion(body);
  eye.fromArray(config.eye);
  eye.x+=lateral*.018;eye.z+=brake*.019;eye.y+=heave-.004*brake;
  camera.position.copy(eye).applyMatrix4(skin.matrixWorld);
  camera.quaternion.copy(body);
  camera.rotateY(Math.PI-(reduced?0:turn*.034));
  camera.rotateX((config.pitch??-.054)-brake*.011);
  camera.rotateZ(lateral*.012);
  lighting.aim(camera);
  const fov=config.fov+(camera.aspect<1.55?6:0);
  if(camera.near!==.045||camera.fov!==fov){
   camera.near=.045;camera.fov=fov;camera.updateProjectionMatrix();
  }
 }
 function hide(){
  if(!active)return;
  active=false;lighting.set(false);
  if(glass?.transparent){
   glass.opacity=windowLoss;glass.envMapIntensity=windowLight;
   if(glass.side!==side){glass.side=side;glass.needsUpdate=true;}
  }
  camera.userData.cockpit=false;
  camera.near=exteriorNear;camera.updateProjectionMatrix();
  if(gloves)gloves.visible=false;
  mirror?.hide();
  visor?.hide();kit?.hide();
 }
 function rearView(renderer,scene,dt){
  if(!active||!mirror||dt<=0)return;
  try{mirror.update(renderer,scene,dt,camera);}
  catch(error){mirror.dispose();mirror=null;console.warn('Using physical mirror surface',error.message);}
 }
 return {update,hide,fitted,rearView,snapshot:()=>active?{turn,eye:eye.toArray(),driver:!!gloves?.visible,
   mirrors:mirror?.snapshot?.()??null,
   speedNeedle:speedo?.rotation.z,tachNeedle:tach?.rotation.z,wiper:visor?.snapshot()??null}:null,
  dispose(){disposed=true;hide();lighting.dispose();hands?.dispose();visor?.dispose();mirror?.dispose();kit?.dispose();}};
}
