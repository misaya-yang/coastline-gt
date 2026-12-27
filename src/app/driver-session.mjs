import {retireShowroomCar} from '../../assets/lighting/garage-cache.mjs';
import {makeContactShadow} from '../../assets/lighting/automotive-light.mjs';
import {hasBook,hasWorkshop,readBook} from '../workshop/build.mjs';
import {createVehicle} from '../driving/physics.mjs';
import {createAudio} from '../presentation/audio.mjs';
import {CAR_CHARACTER} from '../catalog/tour-profile.mjs';
import {sectorBook} from '../race/sector-book.mjs';
import {markBrakeHardware} from '../render/optics.mjs';
import {closeCoachwork} from '../render/sun-shadow.mjs';
import {createCarHeatFX} from '../render/skill-props.mjs';

export async function selectedBuild(store,id){
 if(!hasBook(store,id))return null;
 const {donorsFor}=await import('../workshop/performance.mjs');
 const build=readBook(store,id,donorsFor(id)).current;
 return hasWorkshop(build)?build:null;
}

// Session ownership follows the car. The course, GPU targets and race rules
// live outside it, even when the newly installed build has a different engine.
export function driverFactory({T,catalog,providers,track,terrain,store,eventId,handling,weather,weatherSeed,
 assists,wheelDynamics,low,mesa,wet,optics,sunlight}){
 return async function prepare(car,build,{onStockFallback,retained=[]}={}){
  let rig=null,setup=null,beads=null,heat=null,audio=null;
  function dispose(keep){
   audio?.dispose();heat?.dispose();beads?.dispose?.();rig?.dispose();
   retireShowroomCar(car.root,keep);
  }
  try{
   car.setTrack(track);
   beads=await terrain.prepareCar?.(car);
   if(build){
    const [{performanceFor},{createRig}]=await Promise.all([import('../workshop/performance.mjs'),import('../workshop/rig.mjs')]);
    rig=createRig(T,car,{low});
    try{
     await rig.update(build);
     setup=performanceFor(car.model,build);
    }catch(error){
     if(!onStockFallback)throw error;
     rig.dispose();rig=null;build=null;onStockFallback(error);
    }
   }
   const tuned=setup?.stock===false;
   const parts=tuned?{performance:setup,build}:{};
   if(wet&&!beads)beads=(await import('../weather/rain-on-paint.mjs')).wetBodywork(car,weather);
   if(optics)markBrakeHardware(car.root);
   if(sunlight)closeCoachwork(T,car);
   const carEntry=catalog.car(car.model);
   const vehicle=createVehicle(track,{model:carEntry.physicsModel,handling,weather,weatherSeed,assists,
    wheelDynamics,roadsidePosts:true,...parts});
   const contactShadow=makeContactShadow(T,car,{lowValance:mesa&&car.model==='f40'});
   heat=createCarHeatFX(T,car,{shortBursts:mesa});
   audio=createAudio({model:car.model,arcade:true,recorded:true,weather,low,...parts,
    reflectionSurface:track.circuitId==='akina'?terrain.renderedGroundY:null});
   const rules={carId:car.model,handling,weather,weatherSeed,tuned,advanced:!!assists,wheelDynamics};
   const recordKey=catalog.recordKey({...rules,eventId:eventId('solo'),layout:track.layout});
   const createEvent=mode=>providers.createEvent(track,{...rules,eventId:eventId(mode),storage:store});
   return {car,carEntry,vehicle,assists,wheelDynamics,state:vehicle.state,contactShadow,beads,heat,audio,setup,tuned,equipment:build,
    cameraOffsets:CAR_CHARACTER[car.model]?.camera??[0,0],recordKey,sectors:sectorBook(store,recordKey),
    soloRace:createEvent('solo'),gridRace:createEvent('rivals'),practiceRace:createEvent('practice'),
    dispose,disposeRig:()=>rig?.dispose()};
  }catch(error){dispose(retained);throw error;}
 };
}

// The loader may offer a substitute silhouette on the very first boot. In
// the paddock a working car already exists, so a failure is never an upgrade.
export async function stageDriver(T,providers,prepare,id,build,previous){
 const staging=new T.Group();
 try{
  const car=await providers.createCar(T,staging,{progressive:true,carId:id});
  await car.visualsReady;
  if(car.fallback||car.model!==id)throw new Error('Selected model unavailable: '+id);
  car.root.removeFromParent();
  return await prepare(car,build,{retained:[previous.root]});
 }finally{
  for(const child of [...staging.children])retireShowroomCar(child,[previous.root]);
 }
}
