import * as T from '../../vendor/three/build/three.module.js';
import {buildAlpineConifer,coniferSeeds} from '../../assets/terrain/alpine-valley-stand.mjs';

const parts=['wood','needles'];
const models=[];
for(const [kind,seeds] of Object.entries(coniferSeeds))for(const [variant,seed] of seeds.entries()){
  for(const far of [false,true]){
    const kit=buildAlpineConifer(T,kind,8,seed,far);
    for(const [i,g] of kit.geometry.entries()){
      const array=name=>Array.from(g.getAttribute(name).array);
      models.push({name:`${kind}-${variant}-${far?'far':'near'}-${parts[i]}`,part:parts[i],
        position:array('position'),color:array('color'),uv:array('uv'),index:Array.from(g.index.array)});
    }
  }
}
console.log(JSON.stringify(models));
