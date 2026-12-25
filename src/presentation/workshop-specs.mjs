import {CAR_CHARACTER} from '../catalog/tour-profile.mjs';
import {readBook,hasBook} from '../workshop/build.mjs';
import {ENGINES} from '../workshop/performance-data.mjs';
import {donorsFor,performanceFor} from '../workshop/performance.mjs';

// Use the installed car for the current grid. Unloaded models can preview
// their applied build, never the first item in the saved design library.
export function savedSetup(storage,id){
 if(!hasBook(storage,id))return null;
 return performanceFor(id,readBook(storage,id,donorsFor(id)).current);
}

export function engineLabel(perf){
 if(perf.intake==='stock')return CAR_CHARACTER[perf.donorId]?.engine;
 return (perf.intake==='supercharger'?'机械增压 ':'涡轮增压 ')+ENGINES[perf.donorId].architecture;
}

export function fittedSpecs(id,perf){
 if(perf?.carId!==id||perf.stock!==false)return null;
 return {layout:perf.layout,engine:engineLabel(perf),kw:Math.round(perf.peakHp*.745699872),
  kg:perf.mass,red:perf.redline};
}
