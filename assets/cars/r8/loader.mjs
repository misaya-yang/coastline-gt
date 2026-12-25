import {seatReverseOptics} from './reverse.mjs';
import meta from './meta.mjs';
import {createMeshCarLoader} from '../mesh-car-loader.mjs';
import {trimRearLouvers} from './louvers.mjs';
import {finishR8} from './finish.mjs';
import {fitAirInlets,inletMaterials} from './air-inlets.mjs';
import {fitUnderbody,floorMaterials} from './underbody.mjs';

// One cache per car; only the selected model's geometry is read.
export const loadCar=createMeshCarLoader({...meta,materials:{...meta.materials,...inletMaterials,...floorMaterials}},new URL('./model.bin.gz',import.meta.url),{
 finishMaterials:finishR8,
 finishBody(T,parts){
  seatReverseOptics(T,parts);
  for(const part of parts)if(part[1]==='black')part[0]=trimRearLouvers(T,part[0]);
  fitAirInlets(T,parts);
  fitUnderbody(T,parts);
 }
});
