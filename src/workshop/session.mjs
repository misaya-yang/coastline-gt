import {cleanBuild,library,preset,readStorage} from './build.mjs';
import {performanceFor,donorsFor} from './performance.mjs';
import {createWorkshopPanel} from './panel.mjs';
import {audition,stopAudition} from './sound.mjs';
import {estimate} from './estimate.mjs';

// Edits stay on the preview car. Saving a design and equipping it are
// separate transactions. Only an accepted, mounted build may go on track.
export function openSession({host,carId,factoryPaint,camera,mount,mountedBuild,onExit,onError}){
 const donors=donorsFor(carId),book=library(readStorage(),carId,donors);
 const {current:saved,saves}=book.read();
 // Cancel always returns to the working car, even if a saved kit is unavailable.
 const current=mountedBuild??saved;
 let ended=false,busy=false,revision=0,panel;
 function hide(){
  ended=true;host.inert=false;
  window.removeEventListener('pagehide',stopAudition);
  stopAudition();panel?.dispose();
 }
 function change(next){
  if(ended||busy)return;
  stopAudition();
  const serial=++revision;
  mount(cleanBuild(next,donors)).catch(err=>{if(!ended&&serial===revision)onError(err);});
 }
 async function leave(next){
  if(ended||busy)return;
  busy=true;revision++;
  host.inert=true;stopAudition();
  const build=next?cleanBuild(next,donors):current;
  try{
   await mount(build);
   if(ended)return;
   if(next)book.apply(build);
  }catch(err){
   busy=false;host.inert=false;
   if(!ended)onError(err);
   return;
  }
  hide();host.inert=false;
  onExit(build,performanceFor(carId,build));
 }
 panel=createWorkshopPanel({host,carId,factoryPaint,build:cleanBuild(current,donors),saves,
  save:book.save,remove:book.remove,change,apply:leave,cancel:()=>leave(),
  audition:b=>audition(carId,b,performanceFor(carId,b)),camera,
  performanceFor,donorsFor,preset,estimate});
 window.addEventListener('pagehide',stopAudition);
 return {dispose(){
  if(ended)return;
  hide();
  return mount(current).catch(onError);
 }};
}
