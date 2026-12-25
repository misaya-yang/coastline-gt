import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {harunaExposureSites} from '../../../assets/terrain/haruna-geology/outcrops.mjs';
import {decodeHarunaStrata} from '../../../assets/terrain/haruna-geology/strata.mjs';
import {harunaStrataBeds} from '../../../assets/terrain/haruna-geology/strata-plan.mjs';
import {decodeHarunaWeirs,harunaWeirElevation} from '../../../assets/terrain/haruna-geology/weirs.mjs';
import {stoneWeirs} from '../../../assets/terrain/haruna-geology/forest-ravine-plan.mjs';

const geology=new URL('../../../assets/terrain/haruna-geology/',import.meta.url);
const compressed=name=>readFileSync(new URL(name,geology));
const unpack=name=>{
 const b=gunzipSync(compressed(name));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
};
const source=JSON.parse(compressed('sources.json'));
assert.equal(createHash('sha256').update(compressed('haruna-elevation.bin.gz')).digest('hex'),source.sha256);
const field=decodeHarunaElevation(unpack('haruna-elevation.bin.gz'));
assert.ok(source.notice.includes('Copernicus WorldDEM-30'));
assert.ok(field(-700,-350,{}).y-field(-700,810,{}).y>110,'Haruna volcanic ridgeline must span measured relief');

const strataTriangles=[];
const weirTriangles=[];
const eastRibTriangles=[];
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
 const world=createTerrain(T,scene,track,{low});
 const ground=world.renderedGroundY;
 const datum={near(x,z){
  const {lateral,y}=track.project(x,z);
  return {d:Math.abs(lateral),y};
 }};
 const probes=[];
 for(let s=0;s<track.length;s+=5){
  const p=track.sample(s);
  for(const d of [-track.width-2,-track.width,0,track.width,track.width+2]){
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   probes.push({x,z,before:ground(x,z)});
  }
 }
 const slope=[
  [-245,321],[201,122],[419,102],[307,310],[397,387],[493,333],[620,221],
 ].map(([x,z])=>[x,z,ground(x,z)]);
 world.groundY.setSurvey(field);
 await world.scansReady;
 for(const {x,z,before} of probes){
  assert.equal(ground(x,z),before,'Haruna cut and DEM do not alter driveable ground');
 }
 const changes=slope.map(([x,z,before])=>ground(x,z)-before);
 assert.ok(changes.some(d=>d<-4)&&changes.filter(d=>Math.abs(d)>.2).length>=3,'The visible middle slope uses the new earthwork');
 assert.ok(ground(310,440)<152,'The surveyed saddle remains open above the east ridge road');
 // The full-face survey cliff blocked the western closing bend in the
 // chase view. Keep the actual rendered saddle and its lower ravine open.
 assert.ok(ground(-421,343)<150,'The west return has an open saddle behind the lower road');
 const spurRelief=ground(-417,333)-ground(-395,308);
 assert.ok(spurRelief>17&&spurRelief<30,'Incised material separates the intact western spur from the ravine');
 // The channels must lie below the side of the slope and continue uphill
 // from the existing east outlet. Sample the actual triangle-interpolated
 // ground so this also catches insufficient incision on the cheaper grid.
 for(const [x,z,acrossX,acrossZ,depth] of [
  [286.6,-36.9,.60,.80,4.8],[299.3,9.5,.62,.78,1.9],[405.3,192.3,-.60,.80,2.0],
 ]){
  const bank=(ground(x-acrossX*9,z-acrossZ*9)+ground(x+acrossX*9,z+acrossZ*9))*.5;
  assert.ok(bank-ground(x,z)>depth,'Surveyed gully cuts below the adjacent banks');
 }
 const gradient=[[377.9,169.4],[387.7,177.1],[395.2,184.9],[405.3,192.3],[416.1,200.3]]
   .map(([x,z])=>ground(x,z));
 assert.ok(gradient.slice(1).every((y,i)=>y>gradient[i]+1.0),'Drainage falls continuously to the east culvert');
 // The two legs of the long hairpin used to touch tall continuous cuts.
 // Keep the incised approach and the new shared crest between the roads.
 for(const [s,d,min,max] of [[1378,37,9,24],[1438,37,2,8],[1584,-32,11,16],[1630,-32,8,15]]){
  const p=track.sample(s);
  const y=ground(p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d)-p.y;
  assert.ok(min<y&&y<max,`Hairpin bank cross-section at station ${s}`);
 }
 // The lower road sees the same intervening ridge through successive
 // bends. Check separate incisions and the cutback in the actual triangles.
 const gullyDepth=(x,z)=>(ground(x-10,z)+ground(x+10,z))*.5-ground(x,z);
 if(!low){
  for(const x of [-61,-16]){
   assert.ok(gullyDepth(x,30)>2.25,`Lower hairpin runoff remains below its rock shoulders at x=${x}`);
  }
 }
 assert.ok(ground(37,30)<65.0,'The east end of the shared ridge recedes in both detail tiers');
 for(const [s,d,ceiling] of [[260,-35,134],[1060,-35,84]]){
  const p=track.sample(s);
  const y=ground(p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d);
  assert.ok(y<ceiling,'The upper bore has an incised native terrain cross-section in both quality tiers');
 }
 // Two different side valleys carry their sculpt into the DEM blend.
 // Check the landform in the actual coarse and fine terrain triangles.
 assert.ok(ground(-162,-253)-ground(-135,-272)>1.0,
   'The western side valley lies below its intact forest shoulder');
 assert.ok(ground(277,-364)-ground(267,-353)>7.1,
   'The lower traverse drainage has a distinct bank above the eroded bowl');
 for(const [x,z,dx,dz,relief] of [
  [82,-129,11.37,-8.46,3.4],[-124,-240,11.74,-7.75,3.5],
  [154,-344,13.45,10.76,5.4],[409,-196,-10.92,7.83,4.4],
 ]){
  const rim=(ground(x-dx,z-dz)+ground(x+dx,z+dz))*.5;
  assert.ok(rim-ground(x,z)>relief,`Lower traverse catchment is cut into both terrain tiers at ${x},${z}`);
 }
 for(const [x,z,dx,dz,relief] of [
  [215,339,9.95,-7.74,2.9],[-96,450,-12.40,-7.89,4.2],
  [-332,433,-9.65,-9.65,7.3],[-336,244,9.67,-6.32,6.6],
 ]){
  const rim=(ground(x-dx,z-dz)+ground(x+dx,z+dz))*.5;
  assert.ok(rim-ground(x,z)>relief,`West ravine has a channel below the surveyed banks at ${x},${z}`);
 }
 for(const [x,z,dx,dz,relief] of [
  [293,-95,-3.25,-8.87,2.9],[289,34,-8.92,-12.98,6.8],
  [411,223,-13.29,8.46,3.2],[281,305,-7.37,-15.10,4.6],
 ]){
  const rim=(ground(x-dx,z-dz)+ground(x+dx,z+dz))*.5;
  assert.ok(rim-ground(x,z)>relief,`The new east cut passes below its side banks at ${x},${z}`);
 }
 // A reflected tangent frame in the Blender conversion used to turn
 // every lava formation inside out. Check the actual seated normals against
 // the bank. Concave rock noses may point inward, an entire sector cannot.
 for(const part of ['east-ribs','upper-hairpin-ribs','pine-valley-ribs']){
  const ribs=decodeHarunaStrata(T,unpack(part+(low?'-low':'-high')+'.bin.gz'),ground,{contact:true});
  if(part==='east-ribs')eastRibTriangles.push(ribs.reduce((sum,g)=>sum+g.index.count/3,0));
  assert.ok(ribs.length>0);
  let outward=0,seen=0;
  for(const {attributes:{position,normal,seam}} of ribs){
   let buried=false,exposed=false,orientation=0;
   for(let i=0;i<position.count;i+=17){
    const x=position.getX(i),z=position.getZ(i),dy=position.getY(i)-ground(x,z);
    if(dy<-.15)buried=true;
    if(dy>.12){
     exposed=true;
     assert.ok(datum.near(x,z).d>track.width+9.9,'Exposed rock clears the ditch and sealed apron');
     const dx=(ground(x+1,z)-ground(x-1,z))*.5,dz=(ground(x,z+1)-ground(x,z-1))*.5;
     const alignment=(normal.getY(i)-dx*normal.getX(i)-dz*normal.getZ(i))/Math.hypot(dx,1,dz);
     orientation+=alignment;
     if(alignment>0)outward++;
     seen++;
    }
   }
   assert.ok(buried&&exposed,'Lava formations have both buried shoulders and exposed relief');
   assert.ok(orientation>0,part+' faces out from the surveyed slope');
   for(let i=0;i<position.count;i+=37){
    const gap=position.getY(i)-ground(position.getX(i),position.getZ(i));
    assert.ok(Math.abs(seam.getX(i)-gap)<.00005,'Contact blend uses the rendered terrain');
   }
  }
  assert.ok(outward>seen*.8,part+' has consistent winding in the exposed faces');
 }
 const weirs=decodeHarunaWeirs(T,unpack(low?'west-weirs-low.bin.gz':'west-weirs-high.bin.gz'));
 weirTriangles.push(weirs.reduce((sum,geometry)=>sum+geometry.index.count/3,0));
 for(const [i,geometry] of weirs.entries()){
  const site=stoneWeirs[i],base=harunaWeirElevation(site,geometry,ground,low);
  const c=Math.cos(site.angle),s=Math.sin(site.angle),{position}=geometry.attributes;
  let buried=0,exposed=0;
  for(let j=0;j<position.count;j+=13){
   const u=position.getX(j),v=position.getZ(j),x=site.x+c*u+s*v,z=site.z-s*u+c*v;
   const rise=base+position.getY(j)-ground(x,z);
   assert.ok(datum.near(x,z).d>track.width+9.5,'The weir and runoff apron stay behind the roadside ditch');
   if(rise<-.16)buried++;
   if(rise>.18)exposed++;
  }
  assert.ok(buried>position.count*.017&&exposed>position.count*.016,'The stone course grips both terrain tiers');
 }
 const layers=decodeHarunaStrata(T,unpack(low?'strata-low.bin.gz':'strata-high.bin.gz'),ground);
 assert.equal(layers.length,harunaStrataBeds.length,'All surveyed compartments are present in both tiers');
 let triangles=0;
 for(const tile of layers){
  let sunk=0,exposed=0;
  const positions=tile.attributes.position;
  for(let i=0;i<positions.count;i+=5){
   const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
   assert.ok(datum.near(x,z).d>track.width+10.75,'Modelled lava remains behind the lane and inlet');
   const offset=y-ground(x,z);
   if(offset<-.12)sunk++;
   if(offset>.28)exposed++;
  }
  assert.ok(sunk>positions.count/12&&exposed>positions.count/200,'Each sector exposes rock and retains its buried footing');
  triangles+=tile.index.count/3;
 }
 strataTriangles.push(triangles);
 const sites=harunaExposureSites(track,ground,datum);
 assert.ok(sites.length>20&&new Set(sites.map(site=>site.form)).size===3);
 assert.ok(sites.every(({x,z,size})=>datum.near(x,z).d>track.width+5.8+2.1*size));
 console.log(low?'Low detail':'High detail',changes.map(x=>Math.round(x*100)/100),sites.length,'grounded outcrop candidates');
}

assert.ok(strataTriangles[1]<strataTriangles[0]*.43,'Low quality keeps the beds at substantially reduced geometry');
assert.ok(weirTriangles[1]<weirTriangles[0]*.44,'Low quality uses shorter stone geometry');
assert.ok(eastRibTriangles[1]<eastRibTriangles[0]*.41,'Low quality keeps the sculpted lips with fewer triangles');

for(const form of ['split','brow','broken']){
 const high=decodeCoastalGeometry(T,unpack(form+'-high.geo.gz'));
 const low=decodeCoastalGeometry(T,unpack(form+'-low.geo.gz'));
 assert.ok(low.index.count<high.index.count*.57);
 const bounds=new T.Vector3().subVectors(low.boundingBox.max,low.boundingBox.min);
 assert.ok(bounds.x>1.7&&bounds.y>.85&&bounds.z>1.0,'Packed LOD retains rock relief on all axes');
}
