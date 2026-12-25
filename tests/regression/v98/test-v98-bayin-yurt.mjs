import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {buildBayinYurtCamp} from '../../../assets/terrain/bayin-yurt.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'bayin',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
scene.updateMatrixWorld(true);
const camp=scene.getObjectByName('Bayin / seasonal herders’ camp');
const gers=camp.getObjectsByProperty('name','Bayin / terrain-seated felt and stitched roof panels');
assert.equal(gers.length,3);
const p=terrain.landmarks.summerYurtCamp,groundY=terrain.renderedGroundY;
assert(p.setback>track.width+p.radius+4);

// Reuse the measured launch chase position; the route supplies the forward aim.
const lens=new T.PerspectiveCamera(52.2875975,16/9,.12,2500);
lens.position.set(-382.4779588,24.3344191,-291.6831883);
const ahead=track.sample(17.8761354+19);
lens.lookAt(ahead.x,ahead.y+1.2,ahead.z);lens.updateMatrixWorld(true);
for(const ger of gers){
  const center=ger.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,1.7,0)).project(lens);
  assert(center.x>-.87&&center.x<-.25&&Math.abs(center.y)<.18);
  const geometry=ger.geometry,positions=geometry.attributes.position;
  geometry.computeBoundingBox();
  const size=geometry.boundingBox.getSize(new T.Vector3());
  assert(size.x>5.45&&size.x<6.9&&size.y<3.5);
  for(let i=0;i<=40;i++){
    const foot=new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(ger.matrixWorld);
    assert(Math.abs(groundY(foot.x,foot.z)-foot.y-.075)<.0001,'the irregular skirt sits inside the rendered terrain');
  }
  const openDoor=new T.Raycaster(ger.localToWorld(new T.Vector3(0,1,-5)),new T.Vector3(0,0,1)
    .transformDirection(ger.matrixWorld),0,4);
  assert.equal(openDoor.intersectObject(ger).length,0,'the close wooden door has a cut-out in the felt wall');
}

const wear=camp.getObjectByName('Bayin / occupied ground and worn threshold');
assert.equal(wear.geometry.attributes.color.itemSize,4,'worn earth fades into the existing grass');
const vp=wear.geometry.attributes.position;
for(let i=0;i<vp.count;i++){
  const point=wear.localToWorld(new T.Vector3().fromBufferAttribute(vp,i));
  assert(Math.abs(point.y-groundY(point.x,point.z)-.027)<.0001);
}
const low=buildBayinYurtCamp(T,{...p,yaw:camp.rotation.y},{groundY,low:true});
function stats(model){
  let draws=0,tris=0,casters=0;
  model.traverse(m=>{if(m.isMesh){draws++;casters+=m.castShadow?1:0;tris+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
  return {draws,tris,casters};
}
assert.equal(stats(camp).draws,5);
assert.equal(stats(camp).casters,1,'shadowed chimney and door frame share their hardware batch');
assert.equal(stats(low).casters,0);
assert(stats(low).tris<.62*stats(camp).tris);
console.log('Bayin camp: camera coverage, terrain-seated skirts and worn ground, open felt doorway, low LOD');
