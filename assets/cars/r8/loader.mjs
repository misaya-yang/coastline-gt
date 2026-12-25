import meta from './meta.mjs';
import {createMeshCarLoader} from '../mesh-car-loader.mjs';
import {trimRearLouvers} from './louvers.mjs';
import {finishR8} from './finish.mjs';

// One cache per car; only the selected model's geometry is read.
export const loadCar=createMeshCarLoader(meta,new URL('./model.bin.gz',import.meta.url),{
 finishMaterials:finishR8,
 finishBody(T,parts){
  for(const part of parts)if(part[1]==='black')part[0]=trimRearLouvers(T,part[0]);
 }
});
