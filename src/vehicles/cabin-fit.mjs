// Load only the selected car after launch, with a lazy path for data savers.
// Explicit imports keep the static build's graph and the offline exporter in sync.
import {cabinIslands,cabinSubset} from '../../assets/cars/cabin-mesh-kit.mjs';

const fittings={
 '930':()=>import('../../assets/cars/cabins/porsche.mjs'),
 gt3:()=>import('../../assets/cars/cabins/porsche.mjs'),
 r8:()=>import('../../assets/cars/cabins/sport.mjs'),
 amggt:()=>import('../../assets/cars/cabins/sport.mjs'),
 gtr:()=>import('../../assets/cars/cabins/super.mjs'),
 svj:()=>import('../../assets/cars/cabins/super.mjs'),
 chiron:()=>import('../../assets/cars/cabins/chiron.mjs')
};
const f40={eye:[.332,.946,.064],fov:62,ratio:11.8,glass:'F40 / F40_Window'};

function f40Windshield(T,skin){
 const pane=skin.getObjectByName(f40.glass);
 if(!pane?.geometry.index)return null;
 const original=pane.geometry,retained=[];
 for(const island of cabinIslands(original).islands){
  const [x,y,z]=island.min,[u,v,w]=island.max;
  // The donor places a second pane directly over the upper windshield.
  // From the driver seat it double-blends the glass tint across its abrupt
  // lower edge. The complete pane continues behind that short overlay.
  const redundant=x<-.53&&u>.53&&y>1.055&&v<1.119&&z>.264&&w<.386;
  if(!redundant)retained.push(...island.triangles);
 }
 if(retained.length===original.index.count)return null;
 const single=cabinSubset(T,original,retained);
 const hide=()=>{if(pane.geometry===single)pane.geometry=original;};
 return {show(){pane.geometry=single;},hide,dispose(){hide();single.dispose();}};
}

export async function loadCabin(model){
 if(model==='f40')return {config:f40,mount:f40Windshield};
 if(!Object.hasOwn(fittings,model))throw Error('Missing seat fit for '+model);
 const {specs,mount}=await fittings[model]();
 if(!specs[model]?.eye||typeof mount!=='function')throw Error('Missing driver mount for '+model);
 return {config:specs[model],mount};
}

export function registerDriver(T,car,fitting){
 const {model}=car,skin=car.root.getObjectByName(model+' | coachwork');
 if(!skin||car.fallback)throw Error('Missing original vehicle shell');
 const {config,mount}=fitting;
 const kit=mount?.(T,skin,model);
 const wheel=skin.getObjectByName('driver-steering-wheel');
 if(!wheel?.getObjectByName('steering-grip-left')||!wheel.getObjectByName('steering-grip-right')){
  kit?.hide();kit?.dispose();throw new Error('Incomplete grip frame on '+model);
 }
 return {config,kit,skin,wheel};
}
