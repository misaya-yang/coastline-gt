import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {load930} from '../../../assets/cars/930/loader.mjs';
import {loadRival,mountRival} from '../../../assets/rivals/loader.mjs';
import roster from '../../../assets/rivals/manifest.mjs';

// X is the driver's left. The right-front mounting site is painted metal
// right across the old socket. A cut that also deletes the wing fails here.
function checkWing(body,shell,x,z,deck,roof){
 body.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(body,true);
 assert.ok(Math.abs(bounds.max.y-roof)<.0001,shell+' must set the highest point');
 const down=new T.Raycaster(undefined,new T.Vector3(0,-1,0),0,1.3);
 for(const dx of [-.006,0,.006])for(const dz of [-.006,0,.006]){
  down.ray.origin.set(x+dx,1.8,z+dz);
  const hit=down.intersectObject(body,true)[0];
  assert.equal(hit?.object.name,shell);
  assert.ok(Math.abs(hit.point.y-deck)<.004);
 }
}

for(const progressive of [true,false]){
 const body=new T.Group();
 (await load930(T,{progressive})).mount('body',body);
 checkWing(body,'930 / Silver metallic enamel',-.733,.808,.8234,1.2777);
}
const source=await loadRival(T,'930'),trim=source.gs.trim;
const [vertices,indices]=roster['930'].parts.trim;
assert.equal(trim.index.count,indices-81*3,'both disconnected lower and upper LOD sections');
for(const attribute of Object.values(trim.attributes))assert.equal(attribute.count,vertices-94);
assert.ok(trim.index.array.every(i=>i<vertices-94));
assert.ok(trim.attributes.normal.normalized&&trim.attributes.surfaceMR.normalized);
const rival=mountRival(T,source);
checkWing(rival.body,'930 / skin',-.646,.754,.7454,1.15867);
rival.dispose();
console.log('930 driving, garage and rival shells retain an uninterrupted right wing without the aerial');
