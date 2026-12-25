import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeGinestreTour,retireReplacedRidgeHomes} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {replacedRidgeHomes,fontiRebuild,inFontiWood,shapeFontiFlanks} from '../../../assets/terrain/ginestre-fonti-plan.mjs';

const [start,end]=fontiRebuild.reach;
assert.ok(end-start>=500,'cover the whole north shoulder between the two villages');
assert.deepEqual(new Set(fontiRebuild.houses.map(surface=>surface.at(-1))),
 new Set(['casale','intonaco','ballatoio','cantina','doppia']),'villa roofs and wall thicknesses vary by house family');
assert.ok(inFontiWood(376,879)&&inFontiWood(397,642)&&!inFontiWood(572,671),
 'reserve separate woodland belts and leave the outer escarpment clear');
assert.equal(shapeFontiFlanks(376,879,86,15,6.2),86,'keep the road shoulder unchanged');
assert.ok(Math.abs(shapeFontiFlanks(370,896,86,64,6.2)-86)>2,'the bank is folded in the ground datum');

const track=createTrack(T,null,{circuitId:'ginestre',layout:'grand'});
const canopyCounts=[];
for(const low of [false,true]){
 const file=new URL(`../../../assets/terrain/ginestre-tour-cala${low?'-low':''}.bin.gz`,import.meta.url);
 const data=Uint8Array.from(gunzipSync(readFileSync(file)));
 const model=decodeGinestreTour(T,data.buffer);
 const district=model.children.filter(mesh=>mesh.userData.ginestreTourSite==='fonti');
 const roofCells=district.filter(mesh=>mesh.name.endsWith('scanned roof pans'));
 assert.equal(roofCells.length,2,'the two old settlements each have physically rebuilt tiled roofs');
 assert.ok(roofCells.every(mesh=>mesh.geometry.index.count>=160));
 assert.ok(roofCells.some(mesh=>mesh.geometry.boundingBox.min.z>899));
 assert.ok(roofCells.some(mesh=>mesh.geometry.boundingBox.max.z<790));
 const root=new T.Group();
 for(const name of replacedRidgeHomes)for(const prefix of ['Ginestre / ','Ginestre / stone alley network at ']){
  const old=new T.Group();old.name=prefix+name;
  const nested=new T.Group(),wall=new T.Mesh();
  nested.add(wall);old.add(nested);root.add(old);
 }
 retireReplacedRidgeHomes(root,{children:roofCells.slice(0,1)},roofCells[0].material);
 root.traverse(o=>assert.ok(o.visible&&o.layers.isEnabled(0),'leave both fallbacks active until both roofs arrive'));
 retireReplacedRidgeHomes(root,model,roofCells[0].material);
 for(const old of root.children){
  assert.equal(old.visible,false);
  old.traverse(o=>assert.ok(!o.layers.isEnabled(0),'the retired village must not cast a second shadow'));
 }
 assert.ok(roofCells.every(o=>o.visible&&o.layers.isEnabled(0)));
 const land=district.filter(mesh=>mesh.name.endsWith('bedrock'));
 assert.ok(land.length>=2&&land.some(mesh=>mesh.geometry.boundingBox.min.z<670),
  'rock benches continue from the inhabited slopes past the south bend');
 for(const mesh of district.filter(mesh=>!mesh.isInstancedMesh)){
  const points=mesh.geometry.getAttribute('position');
  for(let i=0;i<points.count;i+=13){
   const p=track.project(points.getX(i),points.getZ(i));
   assert.ok(Math.abs(p.lateral)>track.width+6,'walls, terraces and ledges stay out of the road verge');
  }
 }
 const trees=district.filter(mesh=>mesh.isInstancedMesh).reduce((n,mesh)=>n+mesh.count,0);
 assert.ok(trees>160,'several vegetation zones are delivered in each quality preset');
 canopyCounts.push(trees);
}
assert.ok(canopyCounts[0]>canopyCounts[1],'low quality retains lighter woodlands');
console.log('PASS Le Fonti village replacement, ground folds, landscape continuity, clear verge and high/low woodlands');
