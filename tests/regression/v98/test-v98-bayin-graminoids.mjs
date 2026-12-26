import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {mountSward,swardBlocks,visitSward} from '../../../assets/terrain/bayin-sward.mjs';
import {bayinRiverFrame} from '../../../assets/track/routes.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinAlluvium,bayinPools,bayinPoolSpan} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {bayinGraminoidSites,decodeBayinGraminoids} from '../../../assets/terrain/bayin-graminoids.mjs';
import {installBayinRiverSurface} from '../../../assets/terrain/bayin-pools.mjs';
import {bayinReachPlantBands} from '../../../assets/terrain/bayin-reach.mjs';

const assets=new URL('../../../assets/terrain/bayin/',import.meta.url);
const buffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const file=name=>readFileSync(new URL(name,assets));
const kinds=['needle','fescue','meadow','sedge','rush','bank'];
const field=decodeBayinField(buffer(gunzipSync(file('tianshan-field.bin.gz'))),buffer(gunzipSync(file('east-wall.bin.gz'))));
field.measuredDrainage=true;
const track=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
const river=bayinRiverFrame(track),surfaceY=track.surfaceY;
const land=createTerrain(T,new T.Scene(),track);
const surface=land.renderedGroundY;
field.alluvium=bayinAlluvium(track,field);
land.groundY.setSurvey(field);
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const budgets=[];
const library=buffer(file('vegetation/tussocks.glb'));
const originalTurf=library.slice(0);
const scanned=decodeBayinGraminoids(T,library,false,['tussock']);
assert.deepEqual(new Uint8Array(library),new Uint8Array(originalTurf),'Decoding does not flip the source UVs in place');
for(const variant of [0,1]){
 const levels=['near','mid','far'].map(level=>scanned.get('tussock-'+variant+'-'+level));
 assert(levels[0].index.count>levels[1].index.count&&levels[1].index.count>levels[2].index.count);
 for(const mesh of levels){
  const {position,uv}=mesh.attributes;
  assert.equal(uv.count,position.count);
  let scannedLeaves=0;
  for(let i=0;i<uv.count;i++){
   if(uv.getX(i)===0)continue;
   assert(uv.getX(i)>.19&&uv.getX(i)<.82&&uv.getY(i)>0&&uv.getY(i)<.26);
   scannedLeaves++;
  }
  assert(scannedLeaves>0);
  if(mesh!==levels[2])assert(scannedLeaves<uv.count,'Geometric culms emerge from the photographed leaf bed');
 }
}

for(const low of [false,true]){
 const glb=file(`vegetation/graminoids-${low?'low':'high'}.glb`);
 assert(glb.byteLength<(low?120000:300000));
 const meshes=decodeBayinGraminoids(T,buffer(glb),low);
 assert.equal(meshes.size,low?24:36);
 assert.throws(()=>decodeBayinGraminoids(T,buffer(glb.subarray(0,90)),low),/Invalid/);
 for(const kind of kinds)for(const i of [0,1]){
  const geometry=lod=>meshes.get(`${kind}-${i}-${lod}`);
  const mid=geometry('mid'),far=geometry('far');
  assert(far.index.count<.58*mid.index.count);
  if(!low)assert(mid.index.count<.69*geometry('near').index.count);
  for(const model of low?[mid,far]:[geometry('near'),mid,far]){
   const p=model.getAttribute('position'),n=model.getAttribute('normal'),pigment=model.getAttribute('color');
   assert.equal(p.count,n.count);assert.equal(p.count,pigment.count);
   assert(pigment.normalized&&pigment.array instanceof Uint16Array);
   model.computeBoundingBox();
   const box=model.boundingBox;
   assert(box.min.y<=.001&&box.min.y>-.027&&box.max.y>.13&&box.max.y<.93);
   assert(box.max.x-box.min.x>.23&&box.max.z-box.min.z>.22);
  }
 }
 // The grazed carpet follows the same triangles as the taller bank plants.
 const options={track,datum,surface,low,river,habitat:field.alluvium};
 const blocks=swardBlocks(track,low);
 for(const station of [295,2050,2895,4852,5960,6590,7560]){
  let count=0;
  for(const row of blocks){
   if(Math.abs(row.s-station)>14)continue;
   visitSward(row,options,(x,y,z,h)=>{
    const depth=surface(x,z)-y;
    assert(depth>0&&depth<.09&&h>depth,'Grass roots stay in the rendered surface');
    assert(datum.near(x,z).d>track.width+2.47,'Leave the gravel and running surface clear');
    const b=river.at(x,z);
    assert(Math.abs(b.u)>=712||Math.abs(b.d)>b.width+1.65);
    count++;
   });
  }
  assert(count>35,'Both quality levels have continuous short undergrowth');
 }
 const turfGroup=new T.Group(),turfMaterial=new T.MeshStandardMaterial();
 const turf=mountSward(T,turfGroup,meshes,turfMaterial,options);
 const move=s=>turf.update({position:track.sample(s)});
 move(6590);
 const initial=turfGroup.children.filter(b=>b.visible).map(b=>b.count).sort((a,b)=>a-b);
 assert(initial.length>1);
 for(const s of [295,2050,2895,4852,5960,6590])move(s);
 assert.deepEqual(turfGroup.children.filter(b=>b.visible).map(b=>b.count).sort((a,b)=>a-b),initial,
  'The same patch is restored after a distant camera jump');
 assert(turfGroup.children.length<40,'Only the active sectors own instance matrices');
 turf.dispose();
 assert.equal(turfGroup.children.length,0);
 const planted=mountSward(T,turfGroup,scanned,turfMaterial,options);
 planted.update({position:track.sample(295)});
 const tiers=new Set();
 for(const mesh of turfGroup.children){
  if(!mesh.visible)continue;
  assert(mesh.count<mesh.instanceMatrix.count);
  tiers.add(mesh.name.split('-').at(-1));
 }
 assert.deepEqual([...tiers].sort(),low?['far','mid']:['far','mid','near']);
 planted.dispose();
 turfMaterial.dispose();
 for(const mesh of meshes.values())mesh.dispose();
 const rows=bayinGraminoidSites(track,datum,surface,field.alluvium,{low});
 const classes=new Set(rows.map(row=>row.kind));
 assert.deepEqual([...classes].sort(),[...kinds].sort());
 const submerged=rows.filter(row=>row.depth>.035);
 const reachBanks=bayinReachPlantBands(low);
 assert(submerged.length>18,'the shoreline is planted in measured shallow water');
 for(const p of rows){
  assert(datum.near(p.x,p.z).d>track.width+5.89);
  assert(p.y<=surface(p.x,p.z)&&p.y>surface(p.x,p.z)-.25);
  if(p.depth<=.035)continue;
  assert.equal(p.kind,'rush');
  const r=river.at(p.x,p.z);
  const stream=Math.abs(r.u)<620&&Math.abs(r.d)<r.width+9&&Math.abs(r.wy-surface(p.x,p.z)-p.depth)<.001;
  const pool=bayinPools.some(pool=>bayinPoolSpan(pool,p.x,p.z)<1.14&&Math.abs(pool.y-surface(p.x,p.z)-p.depth)<.001);
  const reach=reachBanks.some(bank=>Math.hypot(bank.x-p.x,bank.z-p.z)<.002&&Math.abs(bank.stage-surface(p.x,p.z)-p.depth)<.001);
  assert(stream||pool||reach,'wet plants use the actual water datum');
  assert(p.depth<.25&&p.h>p.depth);
 }
 for(const [s0,s1] of [[260,382],[1316,1425],[3428,3565],[4680,4830],[7420,7650]]){
  assert(rows.filter(row=>{const s=track.project(row.x,row.z).s;return s>=s0&&s<=s1;}).length>(low?20:50));
 }
 assert.equal(track.surfaceY,surfaceY);
 budgets.push(rows.length);
 console.log({low,types:classes.size,sites:rows.length,shallowShoots:submerged.length,bytes:glb.byteLength});
}
for(const model of scanned.values())model.dispose();
assert(budgets[1]<.62*budgets[0]);
const classic=createTrack(T,null,{circuitId:'bayin'});
assert.deepEqual(bayinGraminoidSites(classic,datum,surface,field.alluvium),[]);
const riverGeometry=new T.PlaneGeometry(4,2).rotateX(-Math.PI/2).translate(0,.72,0);
const original=new T.MeshStandardMaterial();
const stream=new T.Mesh(riverGeometry,original);
const probes=riverGeometry.getAttribute('position').array.slice();
const riverSurface=installBayinRiverSurface(T,stream,x=>x<0?.58:.23,'rain');
assert.deepEqual(riverGeometry.getAttribute('position').array,probes);
const depth=riverGeometry.getAttribute('bayinRiverColumn');
assert(Math.abs(depth.getX(0)-.14)<1.e-6&&Math.abs(depth.getX(1)-.49)<1.e-6);
const {vertexShader,fragmentShader}=T.ShaderLib.standard;
const target={vertexShader,fragmentShader,uniforms:{}};
stream.material.onBeforeCompile(target);
assert.equal(stream.material.metalness,0);
assert(target.fragmentShader.includes('exp(-1.80*kaiduDepth)'));
riverSurface.update(1.2);
assert.equal(target.uniforms.bayinRiverTime.value,1.2);
riverSurface.dispose();
assert.equal(stream.material,original);
assert.equal(riverGeometry.hasAttribute('bayinRiverColumn'),false);
console.log('Bayanbulak editable mesh LODs, six habitats, measured water and intact route pass.');
