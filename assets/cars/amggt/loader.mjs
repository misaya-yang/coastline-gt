import meta from './meta.mjs';
import {createMeshCarLoader} from '../mesh-car-loader.mjs';
import {finishAMG} from './finish.mjs';

// One cache per car; only the selected model's geometry is read.
export const loadCar=createMeshCarLoader(meta,new URL('./model.bin.gz',import.meta.url),{finishMaterials:finishAMG});
