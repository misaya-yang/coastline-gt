import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {alpineValleySites,buildAlpineConifer,coniferSeeds,decodeAlpineConifers,installAlpineValleyStand} from '../../../assets/terrain/alpine-valley-stand.mjs';

const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const ground=(x,z)=>.21*x-.14*z;
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const sites=alpineValleySites(track,ground,datum,{});
const eco=alpineValleySites(track,ground,datum,{},true);
assert(sites.length>=20&&eco.length>=10&&eco.length<sites.length*.65);
assert.deepEqual(new Set(sites.map(s=>s.kind)),new Set(['spruce','larch','juvenile']));
assert.deepEqual(alpineValleySites({...track,layout:'classic'},ground,datum,{}),[]);
const anchor=sites[0];
assert(!alpineValleySites(track,ground,datum,{wall:{x:anchor.x,z:anchor.z,radius:3}}).some(s=>s.seed===anchor.seed&&s.station===anchor.station));
for(const s of sites){
  assert(datum.near(s.x,s.z).d>=track.width+10.6);
  assert(ground(s.x,s.z)>s.y&&ground(s.x,s.z)-s.y<.14);
}
for(const s of sites.filter(s=>s.station<7943&&s.station>7916&&s.offset>0))assert(s.height<=3.4);

const mature=buildAlpineConifer(T,'spruce',8,87);
const larch=buildAlpineConifer(T,'larch',8,28);
const flagged=buildAlpineConifer(T,'spruce',8,503);
assert(flagged.broken>1.45*mature.broken&&flagged.live<mature.live,
  'Windward loss and crown asymmetry remove branches in the newly authored tree');
const young=buildAlpineConifer(T,'juvenile',8,19);
assert(mature.broken>0&&mature.bare>young.bare&&young.broken===0);
assert(larch.broken>0&&larch.crownRadius<young.crownRadius);
assert(mature.geometry[0].boundingSphere.radius!==young.geometry[0].boundingSphere.radius);

for(const [kind,seeds] of Object.entries(coniferSeeds)){
  const farCrown=buildAlpineConifer(T,kind,8,seeds[0],true).geometry[1];
  const outwashCrown=buildAlpineConifer(T,kind,8,seeds[0],true,true).geometry[1];
  assert(outwashCrown.index.count<farCrown.index.count*.52,'Valley crowns have their own lighter triangle budget');
  assert(outwashCrown.boundingSphere.radius>farCrown.boundingSphere.radius*.71,
    'Valley crowns retain a mature silhouette at the same world scale');
}

const read=mode=>{
  const bytes=gunzipSync(readFileSync(new URL(`../../../assets/terrain/alpine-biome/${mode}.geo.gz`,import.meta.url)));
  return decodeAlpineConifers(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
};
const hi=read('near'),lo=read('far');
let nearFaces=0,farFaces=0;
for(const kind of Object.keys(hi))for(let i=0;i<coniferSeeds[kind].length;i++){
  for(let part=0;part<2;part++){
    const detailed=hi[kind][i].geometry[part],distant=lo[kind][i].geometry[part];
    assert(distant.index.count<detailed.index.count);
    assert(detailed.attributes.normal.normalized&&detailed.attributes.uv.normalized);
    for(const mesh of [detailed,distant]){
      const {color,position}=mesh.attributes;
      assert(color?.normalized&&color.count===position.count,'Vertex-lit conifers carry branch color at both scales');
      assert(color.getX(0)>.28&&color.getY(0)>.26,'Baked albedo shading is present, not WebGL zero fallback');
    }
    const tolerance=part?.21:.025;
    assert(detailed.boundingBox.min.distanceTo(distant.boundingBox.min)<tolerance);
    assert(detailed.boundingBox.max.distanceTo(distant.boundingBox.max)<tolerance);
    nearFaces+=detailed.index.count/3;
    farFaces+=distant.index.count/3;
  }
  assert(hi[kind][i].geometry[0].boundingBox.min.y<-.35,'Trunk extends into the verified floor');
  for(const model of [hi,lo]){
    const [trunk,leaves]=model[kind][i].geometry;
    assert(leaves.boundingBox.min.y>.3,'Hanging whorls stay above the root collar');
    if(kind!=='spruce'||i!==2){
      assert(leaves.boundingBox.max.y>trunk.boundingBox.max.y,
        'Healthy conifers have a foliated leader in both LODs');
    }
  }
}

const result=installAlpineValleyStand(T,new T.Group(),{track,ground,datum,landmarks:{}});
result.group.traverse(o=>{
  if(o.isMesh)assert(o.geometry.getAttribute('position')?.count>0,'Rain reflection traversal sees only complete meshes');
});
await result.ready;
const camera={position:new T.Vector3(anchor.x,anchor.y,anchor.z)};
result.update(camera);
const mesh=result.group.children[0].children[0];
const near=mesh.geometry;
camera.position.x+=91;
result.update(camera);
assert(mesh.geometry.index.count<near.index.count);
camera.position.x+=200;
result.update(camera);
assert(!result.group.children[0].visible);
console.log(`Alpine multi-elevation conifers, terrain clearance and Blender LODs (${nearFaces}/${farFaces} triangles)`);
