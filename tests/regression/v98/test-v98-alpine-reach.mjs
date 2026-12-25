import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {installAlpineReach,planAlpineForestBelts} from '../../../assets/terrain/alpine-reach.mjs';
import {alpineHeadwall} from '../../../assets/terrain/alpine-survey.mjs';

const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const ground=(x,z)=>27+.018*x-.012*z+.61*Math.sin(x*.051+z*.032);
const meadow=planAlpineForestBelts(track,ground,datum,{},false);
const eco=planAlpineForestBelts(track,ground,datum,{},true);
assert(eco.length>=90&&eco.length<meadow.length*.61);
assert.deepEqual(new Set(meadow.map(s=>s.kind)),new Set(['spruce','larch','juvenile','fir']));
for(const s of meadow){
  assert(datum.near(s.x,s.z).d>track.width+12.49);
  if(s.lastValley){
    assert(s.station>=8000&&s.station<=8510&&datum.near(s.x,s.z).d>track.width+45.99);
  }else if(s.returnMoraine){
    assert(s.station>=7260&&s.station<=7870&&datum.near(s.x,s.z).d>track.width+17.99);
  }else{
    assert(s.station<7720&&(s.station>6450||s.station<4940||s.shadeEligible&&(s.station<=5510||s.station>=6160)));
  }
  assert(Number.isInteger(s.variation)&&s.variation>=0&&s.variation<=2);
  assert(ground(s.x,s.z)-s.y>=.09-1e-7);
}
for(const [start,end] of [[250,920],[2730,3490],[3490,4260],[4270,4760],[6510,7020],[7030,7690]]){
  const grove=meadow.filter(s=>s.station>=start&&s.station<=end);
  assert(grove.length>=20&&new Set(grove.map(s=>s.variation)).size===3,
    `The visible forest belt at ${start}–${end}m contains all three crown patterns`);
}

const col=meadow.filter(s=>s.shadeEligible&&!s.lowerMoraine&&s.station<2760);
assert(col.some(s=>s.kind==='fir'&&s.station>2130)&&col.some(s=>s.kind==='fir'&&s.station<1980));
assert(col.every(s=>s.station>=1415&&s.station<=2680&&datum.near(s.x,s.z).d>track.width+17.99));
assert(new Set(col.filter(s=>s.kind==='fir').map(s=>s.variation)).size===3);
const refuge=meadow.filter(s=>s.shadeEligible&&s.station>=4470&&s.station<6000);
assert(refuge.every(s=>s.station<=5510&&datum.near(s.x,s.z).d>track.width+17.99));
assert(refuge.some(s=>s.station<4650&&s.kind==='fir')&&refuge.some(s=>s.station>5230&&s.kind==='fir'));
assert(new Set(refuge.filter(s=>s.kind==='fir').map(s=>s.variation)).size===3);
assert(refuge.some(s=>s.kind==='juvenile')&&refuge.some(s=>s.kind==='larch'));
for(const sites of [meadow,eco])for(const [lo,hi] of [[6160,6360],[6360,6570],[6570,6780]]){
  const stand=sites.filter(s=>s.shadeEligible&&s.station>=lo&&s.station<=hi);
  assert(stand.length>=7&&stand.some(s=>s.kind==='spruce')&&stand.some(s=>s.kind==='juvenile'),
    `Spruce edges and regeneration reach both wooded tiers above ${lo}m`);
  assert(stand.every(s=>datum.near(s.x,s.z).d>track.width+17.99));
}
for(const sites of [meadow,eco])for(const [lo,hi] of [[2810,3260],[3260,3740],[3740,4100],[4100,4427]]){
  const stand=sites.filter(s=>s.shadeEligible&&s.station>=lo&&s.station<hi);
  assert(stand.length>=12&&stand.some(s=>s.kind==='fir')&&stand.some(s=>s.kind==='juvenile'),
    `The near wood line should survive with mixed ages and gaps from ${lo}m to ${hi}m`);
  assert(stand.every(s=>datum.near(s.x,s.z).d>track.width+17.99));
}
for(const sites of [meadow,eco]){
  const terminal=sites.filter(s=>s.lastValley);
  assert(terminal.some(s=>s.kind==='spruce'&&s.station<8330)&&terminal.some(s=>s.kind==='juvenile'&&s.station>=8330),
    'Spruce and young stands continue to the finish in both tiers');
  assert(new Set(terminal.map(s=>Math.floor(s.station/110))).size>=3);
  const valley=sites.filter(s=>s.returnMoraine);
  assert(valley.some(s=>s.kind==='spruce'&&s.station<7670)&&valley.some(s=>s.kind==='juvenile'&&s.station>=7700));
  assert(new Set(valley.map(s=>Math.floor(s.station/150))).size>=4);
  const outwash=sites.filter(s=>s.outwash&&!s.lastValley);
  assert(outwash.length>=64,'Repeated spruce and larch stands remain visible in both valley tiers');
  assert(new Set(outwash.map(s=>Math.floor(s.x/115)+','+Math.floor(s.z/115))).size>=17);
  assert(outwash.some(s=>s.kind==='spruce')&&outwash.some(s=>s.kind==='juvenile'));
  assert(outwash.every(s=>datum.near(s.x,s.z).d>track.width+45.99));
  const foreland=sites.filter(s=>s.lowerMoraine);
  assert(foreland.every(s=>s.station>=590&&s.station<=1430&&datum.near(s.x,s.z).d>track.width+17.99));
  assert(foreland.some(s=>s.kind==='spruce'&&s.station<845)&&foreland.some(s=>s.kind==='juvenile'&&s.station>850));
  assert(new Set(foreland.map(s=>Math.floor(s.station/125))).size>=5);
}

const shot=track.sample(1810),camera={position:new T.Vector3(shot.x,shot.y,shot.z)};
const scene=new T.Group();
const upper=installAlpineReach(T,scene,{track,ground,datum,low:false});
const ecoScene=installAlpineReach(T,new T.Group(),{track,ground,datum,low:true});
const shapes=upper.group.children.filter(o=>o.geometry?.userData.alpineReach);
const smaller=ecoScene.group.children.filter(o=>o.geometry?.userData.alpineReach);
const triangles=meshes=>meshes.reduce((sum,mesh)=>sum+mesh.geometry.index.count/3,0);
assert(shapes.length>=8&&shapes.length===smaller.length&&triangles(smaller)<triangles(shapes)*.44);
let substantial=0;
for(const o of shapes){
  const {geometry:g}=o,{position}=g.attributes;
  const valid=new Set(g.index.array);
  let crest=0,low=0;
  for(const i of valid){
    const x=position.getX(i),z=position.getZ(i),lift=position.getY(i)-ground(x,z);
    assert(datum.near(x,z).d>track.width+5.64);
    crest=Math.max(crest,lift);low=Math.min(low,lift);
  }
  assert(crest>0&&low<-.99,'Each relief profile continues into a buried perimeter');
  if(crest>6.0)substantial++;
}
assert(substantial>=8,'The saddle and traverse corridors need visible ridge relief at driving scale');
upper.update(camera);
assert(shapes.some(o=>o.visible)&&shapes.some(o=>!o.visible));
const hamlet=upper.group.getObjectByName('Haut du Col / refuge and maintenance terraces');
assert(hamlet.userData.alpineRefugeLots.length>=2&&hamlet.visible===false);
for(const house of hamlet.userData.alpineRefugeLots){
  assert(house.foot>house.gradeMax&&house.base<house.gradeMin);
}

const planar=()=>171;
const ribs=Array.from({length:28},(_,i)=>alpineHeadwall(planar,865+i*4,-751,171,286));
assert(Math.max(...ribs)>4&&Math.min(...ribs)<-4,'The high snowfield contains actual rock ribs and narrow eroded chutes');
assert.equal(alpineHeadwall(planar,919,-751,171,22),0,'The headwall relief excludes the passage at the road');
assert.equal(alpineHeadwall(planar,625,-362,171,286),0,'The high snowfield geometry is local to its measured slope');
console.log(`Alpine reach: ${shapes.length} grounded formations, ${meadow.length}/${eco.length} high/low forest sites, ${hamlet.userData.alpineRefugeLots.length} furnished terrace lots`);
