import {donorsFor,performanceFor,rideHeightFor} from './performance.mjs';
import {readBook,stockBuild} from './build.mjs';

// Reconcile the selected cached model with its own saved parts. A failed
// load may have fitted wheels and moved the body before the aero fetch.
// Leave the saved book alone and expose only a completely mounted build.
export async function restoreShowroomBuild(entry,storage){
 const id=entry.car.model;
 const saved=readBook(storage,id,donorsFor(id)).current;
 if(JSON.stringify(entry.build)===JSON.stringify(saved))return;
 try{
  await entry.rig.update(saved);
 }catch(error){
  const stock=stockBuild();
  await entry.rig.update(stock);
  entry.build=stock;entry.performance=null;
  return error;
 }
 entry.build=saved;entry.performance=performanceFor(id,saved);
}

// The exact same hierarchy is used in the studio and on the start grid.
// Serialize optional geometry loads. Keep only the newest drag sample while
// the first parts download, then bind the paint to the finished assembly.
export function createRig(T,car,{low=false,draw=()=>{}}={}){
 const id=car.model,options={low};
 let aero,wheels,finish,pending=Promise.resolve(),disposed=false,serial=0,lastParts='';
 const shell=car.root.getObjectByName(id+' | coachwork')||car.root.getObjectByName('V3 | unmodified body shell');
 const datum=shell?.position.y??0;
 let originals;
 async function factoryPalette(){
  if(originals)return originals;
  const {finishRole}=await import('./finish-zones.mjs');
  originals={};
  car.root.traverse(node=>{
   if(!node.isMesh)return;
   const m=node.material,role=finishRole(id,node,m);
   if(!role||!m.color||role==='rims'&&id==='930')return;
   if(role==='shell'&&id==='chiron')return; // two-tone shell
   originals[role]??='#'+m.color.getHexString();
  });
  return originals;
 }
 function dispose(){
  disposed=true;
  finish?.dispose();wheels?.dispose();aero?.dispose();
  if(shell){shell.position.y=datum;car.updateLinks?.();}
 }
 async function dress(b,rev){
   if(disposed||rev!==serial)return;
   await car.visualsReady;
   if(disposed||rev!==serial)return;
   const code=[b.aero,b.exhaust,b.rims,b.brakes,b.tires,b.suspension,b.tune.rideHeight].join('/');
   const rebuild=code!==lastParts;
   if(rebuild){
    if(!wheels&&[b.rims,b.brakes,b.tires].some(k=>k!=='stock')){
     const {createWheels}=await import('./wheels.mjs');
     if(disposed)return;
     wheels=await createWheels(T,car,id,options);
     if(disposed){wheels.dispose();return;}
    }
    if(!aero&&(b.aero!=='stock'||b.exhaust!=='stock')){
     const {createAero}=await import('./aero.mjs');
     if(disposed)return;
     aero=await createAero(T,car,id,options);
     if(disposed){aero.dispose();return;}
    }
    if(disposed)return;
    // Restore stock paint references before any underlying part is replaced.
    finish?.dispose();finish=null;
    if(shell){shell.position.y=datum+rideHeightFor(b);car.updateLinks?.();}
    await wheels?.update(b);
    if(disposed)return;
    await aero?.update(b);
   }
   if(disposed||serial!==rev){if(rebuild)lastParts='';return;}
   if(!finish&&(Object.keys(b.paint).length||b.decals.length)){
    await factoryPalette();
    const {createFinish}=await import('./finish.mjs');
    if(disposed)return;
    finish=createFinish(T,car,id);
   }
   await finish?.update(b);
   if(disposed)return;
   lastParts=code;
   draw(rebuild);
 }
 function update(build){
  if(disposed)return Promise.resolve();
  // A superseded fetch may reject while cancel is waiting. Reject the
  // original request, but let the next request restore all previous parts.
  const rev=++serial;
  const request=pending.then(()=>dress(build,rev));
  pending=request.catch(()=>{lastParts='';});
  return request;
 }
 return {update,dispose,factoryPalette};
}
