import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {makeGinestreCape} from '../../../assets/terrain/ginestre-districts.mjs';
import {weatherGinestreCapes} from '../../../assets/terrain/ginestre-cape-weathering.mjs';
import {makeGinestreFieldHomes,makeGinestreHamlet,isGinestreHamletFootprint} from '../../../assets/terrain/ginestre-hamlet.mjs';
import {makeGinestreReefs} from '../../../assets/terrain/ginestre-reef.mjs';
import {placeTornantiMaquis} from '../../../assets/terrain/ginestre-verge.mjs';
import {ginestreErosion,recoverGinestreBanks,seatGinestreScarp} from '../../../assets/terrain/ginestre-hillside.mjs';
import {capeShallows} from '../../../assets/terrain/cape-shallows.mjs';

const scene = new T.Scene();
const track = createTrack(T,scene,{circuitId:'ginestre',quickArt:true});
const {renderedGroundY:bed} = createTerrain(T,scene,track,{quickArt:true,photographicSky:true});
const positions = t => t.geometry.getAttribute('position');
function clearance(mesh,margin) {
 const points = positions(mesh);
 for (let i=0;i<points.count;i++) {
  const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
  assert.ok(Number.isFinite(x+y+z));
  assert.ok(Math.abs(track.project(x,z).lateral) > track.width+margin);
 }
}

const shore = new T.Texture();
const reefParams = {
 bed, track, coast:z=>z<25?-246:z<176?-276:-265,
 shoreMaterial:Promise.resolve({userData:{shoreTile:shore}}),
};
const reefs = makeGinestreReefs(T,reefParams);
assert.equal(reefs.length,3);
await Promise.resolve();
for (const r of reefs) {
 clearance(r,8);
 const p=positions(r);
 let liftedDry=0, insideGround=0;
 for(let i=0;i<p.count;i++) {
  const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
  if (y>-16 && y>bed(x,z)+.45) liftedDry++;
  if (y<bed(x,z)-.15) insideGround++;
 }
 assert.ok(liftedDry>60&&insideGround>60,'ribs abut the land and give the surf a raised rock face');
 assert.ok(r.geometry.boundingSphere.radius<40&&r.geometry.index.count/3<=1400);
}
const low = makeGinestreReefs(T,{...reefParams,low:true});
assert.equal(low.length,reefs.length);
assert.ok(low[0].geometry.index.count < reefs[0].geometry.index.count*.34);
const rShader={...T.ShaderLib.standard,uniforms:{}};
reefs[0].material.onBeforeCompile(rShader);
assert.equal(rShader.uniforms.shoreMineral.value,shore);
const mask=capeShallows(T,reefs,-17).capeShelf.value.image.data;
assert.ok(mask.some(n=>n>128),'the very same rock geometry drives the waterline mask');

const planted=[];
const hamlet=makeGinestreHamlet(T,{bed,plant:(...args)=>planted.push(args)});
assert.equal(hamlet.userData.houseCount,8);
assert.ok(hamlet.userData.stairTreads>=15&&planted.length===6);
assert.equal(hamlet.children.length,4);
for (const o of hamlet.children) {
 clearance(o,26);
 assert.ok(o.geometry.index.count/3<1000&&o.geometry.boundingSphere.radius<25);
}
assert.ok(isGinestreHamletFootprint(-169,42));
assert.ok(!isGinestreHamletFootprint(-221,56));
const wall=positions(hamlet.children.at(-1));let grounded=0,treads=0;
for(let i=0;i<wall.count;i++){
 const over=wall.getY(i)-bed(wall.getX(i),wall.getZ(i));
 if(over<-.02)grounded++;
 if(over>.035)treads++;
}
assert.ok(grounded>40&&treads>100,'a run of laid treads and buried wall feet follows actual terrain');

const sites=[{x:78.3,z:311.74,w:5.42,d:7.60,az:1.18},{x:11.91,z:360.27,w:6.10,d:9.58,az:-1.09}];
const farms=makeGinestreFieldHomes(T,{bed,sites});
assert.equal(farms.userData.houseCount,sites.length);
const [shortFarm,tower]=farms.children;
shortFarm.geometry.computeBoundingBox();
tower.geometry.computeBoundingBox();
assert.ok(tower.geometry.boundingBox.max.y-bed(sites[1].x,sites[1].z)>
 shortFarm.geometry.boundingBox.max.y-bed(sites[0].x,sites[0].z)+1.2,'field houses retain visibly different rooflines');
for(const farm of farms.children){
 clearance(farm,7);
 const p=positions(farm);
 let below=0;
 for(let i=0;i<p.count;i++)if(p.getY(i)<bed(p.getX(i),p.getZ(i))-.03)below++;
 assert.ok(below>20&&farm.geometry.index.count/3<650,'foundations follow the slope inside the local geometry budget');
}
assert.equal(ginestreErosion(262,270,track.width+6,track.width),0);
assert.ok(ginestreErosion(269,241,46,track.width)<-3);
const banks=[];
recoverGinestreBanks(track,(x,z)=>banks.push([x,z]));
assert.ok(banks.filter(([x,z])=>x>245&&z>160&&z<255).length>20);
assert.ok(banks.filter(([x,z])=>x>220&&z>-320&&z< -225).length>20);
assert.ok(banks.every(([x,z])=>Math.abs(track.project(x,z).lateral)>=track.width+7));
const scarp=[];
seatGinestreScarp(track,(x,z,az,sx,sy,sz,embed)=>scarp.push({x,z,az,sx,sy,sz,embed}));
assert.ok(scarp.some(p=>p.z>=0&&p.z<120));
assert.ok(scarp.every(p=>Math.abs(track.project(p.x,p.z).lateral)>track.width+13&&p.embed>0));

const pine=[];
const lowPine=[];
const plantedCount=placeTornantiMaquis(track,(x,z,k,h)=>pine.push({x,z,k,h}));
const lowCount=placeTornantiMaquis(track,(x,z,k,h)=>lowPine.push({x,z,k,h}),{low:true});
assert.ok(plantedCount>=45&&plantedCount<=105&&lowCount<plantedCount);
for(const p of pine) {
 const hit=track.project(p.x,p.z);
 assert.equal(p.k,'scrub');
 assert.ok(p.h<2.2&&hit.lateral<-(track.width+5.1)&&hit.s>900&&hit.s<1080);
}

const capes = [[-410,724,155,151,77,2],[-669,1058,342,236,136,16],[-832,1410,445,299,171,4],
 [-584,-744,216,174,89,5],[-866,-1162,371,266,136,11]]
 .map(([cx,cz,w,d,height,id])=>makeGinestreCape(T,{cx,cz,w,d,height,id}));
const before = capes.map(c=>positions(c).array.slice());
const beforeMask = capeShallows(T,capes,-17).capeShelf.value.image.data;
const checks = capes.map(c=>c.geometry.index.count);
weatherGinestreCapes(T,capes,-17);
capes.forEach((c,i)=>{
 let change=0;
 const p = positions(c);
 assert.equal(c.geometry.index.count,checks[i]);
 for(let j=0;j<p.count;j++){
  const a=before[i][j*3+1],y=p.getY(j);
  assert.ok(Math.abs(y-a)<2);
  assert.equal(p.getX(j),before[i][j*3]);
  assert.equal(p.getZ(j),before[i][j*3+2]);
  if(a<=-16.45)assert.equal(a,y);
  if(Math.abs(y-a)>.24)change++;
 }
 assert.ok(change>12,'exposed bed relief must alter more than a handful of vertices');
});
assert.deepEqual(capeShallows(T,capes,-17).capeShelf.value.image.data,beforeMask);
console.log('PASS Ginestre coupled survey and tidal ledges, grounded hamlet and staggered uphill maquis');
