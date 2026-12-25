import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import { createTrack } from '../../../src/world/track.mjs';
import { createTerrain } from '../../../src/world/terrain.mjs';
import { readHarunaStructures } from '../../../assets/terrain/haruna-architecture/structures.mjs';
import { harunaRoadsideSites } from '../../../assets/terrain/haruna-architecture/sites.mjs';
import { harunaPanelSites } from '../../../assets/terrain/haruna-architecture/furniture.mjs';
import { installPracticals } from '../../../src/render/practical-light.mjs';

const dir = new URL('../../../assets/terrain/haruna-architecture/', import.meta.url);
function read(tier) {
  const bytes=gunzipSync(readFileSync(new URL('structures-'+tier+'.bin.gz',dir)));
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const high=readHarunaStructures(T,read('high'));
const low=readHarunaStructures(T,read('low'));
const triangles = parts => parts.reduce((sum,part)=>sum+part.geometry.index.count/3,0);
for (let i=0;i<high.length;i++) {
  assert.ok(triangles(low[i])<triangles(high[i])*.62, 'Reduced tier simplifies the same Blender asset');
  assert.ok(high[i].every(({geometry})=>geometry.attributes.normal.normalized&&geometry.attributes.color.count===geometry.attributes.position.count));
}
assert.ok(readFileSync(new URL('structures-high.bin.gz',dir)).byteLength < 350_000, 'Keep the optional download small');
assert.ok(readFileSync(new URL('structures-low.bin.gz',dir)).byteLength < 100_000);
const corrupt=read('low');
new DataView(corrupt).setUint32(0,0);
assert.throws(()=>readHarunaStructures(T,corrupt),/Invalid Haruna mesh pack/);

const scene=new T.Scene();
const track=createTrack(T,null,{circuitId:'akina'});
const terrain=createTerrain(T,scene,track,{quickArt:true});
const datum={near(x,z){const p=track.project(x,z);return {d:Math.abs(p.lateral),y:p.y};}};
const sites=harunaRoadsideSites(track,datum,terrain.renderedGroundY);
for(const [i,site] of sites.entries()) {
  const co=Math.cos(site.yaw),si=Math.sin(site.yaw);
  for (const {geometry} of high[i]) {
    const {position} = geometry.attributes;
    for(let v=0;v<position.count;v+=7) {
      const x=position.getX(v),z=position.getZ(v);
      assert.ok(datum.near(site.x+x*co+z*si,site.z-x*si+z*co).d>track.width+4,'Published mesh clears road');
    }
  }
}
const signSites=harunaPanelSites(track,terrain.renderedGroundY);
assert.equal(signSites.filter(site=>site.kind==='chevron').length,10);
assert.ok(signSites.slice(0,2).every(site=>site.hand<0),'U1 warns drivers to turn left');
assert.equal(signSites.filter(site=>site.kind==='winding').length,3);
for (const {x,y,z} of signSites) {
  assert.equal(y,terrain.renderedGroundY(x,z));
  assert.ok(datum.near(x,z).d>track.width+1.7);
}
// An Akina daylight build preserves the fixture silhouettes and does not
// allocate glints or bind the per-vertex receiver lighting.
let patchTouched=false;
const mat=new T.MeshStandardMaterial();
mat.customProgramCacheKey=()=>{patchTouched=true;return 'unlit-day-test';};
const road=new T.Mesh(new T.BoxGeometry(1,1,1),mat);scene.add(road);
installPracticals(T,scene,terrain,track,{stats(){return {fixtures:[]};}},'clear',{day:true});
const masts=terrain.group.getObjectByName('Haruna / approach and outer bend lanterns');
assert.ok(masts.children.length>3);
assert.ok(masts.children.every(mesh=>mesh.isInstancedMesh&&mesh.material.isMeshStandardMaterial));
assert.equal(patchTouched,false);
console.log('Cut-specific signs, Haruna building clearance, Blender LODs and switched-off daylight fixtures');
