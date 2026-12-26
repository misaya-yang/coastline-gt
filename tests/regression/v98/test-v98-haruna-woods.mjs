import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import { createTrack } from '../../../src/world/track.mjs';
import { createTerrain } from '../../../src/world/terrain.mjs';
import { decodeHarunaElevation } from '../../../assets/terrain/haruna-geology/elevation.mjs';
import { clearHarunaPlanting } from '../../../assets/terrain/haruna-flora/reserves.mjs';
import { decodeHarunaWoods } from '../../../assets/terrain/haruna-flora/models.mjs';
import { planHarunaRidgeWoods, installHarunaRidgeWoods } from '../../../assets/terrain/haruna-ridge-woods.mjs';
import { planHarunaDuff } from '../../../assets/terrain/haruna-flora/duff.mjs';
import { harunaCedar, shadeHarunaCanopy } from '../../../assets/terrain/haruna-cedar.mjs';
import { lightFoliage } from '../../../src/render/foliage-light.mjs';

const base = new URL('../../../assets/terrain/', import.meta.url);
function binary(file) {
  const data = gunzipSync(readFileSync(new URL(file, base)));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
}

const full = decodeHarunaWoods(T, binary('haruna-flora/woods.bin.gz'));
const reduced = decodeHarunaWoods(T, binary('haruna-flora/woods-light.bin.gz'));
const tipMap=new T.Texture();
tipMap.harunaRelief=new T.Texture();
const keys=[];
for(const close of [true,false]){
  const leaf=new T.MeshStandardMaterial({map:tipMap,alphaToCoverage:close});
  lightFoliage(T,leaf);
  shadeHarunaCanopy(T,leaf,false,true);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  leaf.onBeforeCompile(shader,null);
  assert.equal(shader.uniforms.harunaLeafNormal?.value,close?tipMap.harunaRelief:undefined);
  assert.equal(shader.fragmentShader.includes('forkFrame*shootNormal'),close);
  keys.push(leaf.customProgramCacheKey());
}
assert.notEqual(...keys,'Detailed and reduced foliage do not alias their GLSL programs');
assert.equal(full.length, 5);
// All tree packs use folded sprays. The middle vertex of their first
// row lies on a real woody axis, including on the reduced hairpin trees.
// Check the closest surface, allowing for the radius of a primary limb.
const branch = new T.Triangle(), socket = new T.Vector3(), foot = new T.Vector3();
function checkSprays([wood, crown], low, name) {
  const { index, attributes: { position: stem } } = wood;
  const leaves = crown.attributes.position;
  const stride = low ? 6 : 9;
  assert.equal(leaves.count % stride, 0);
  for (let i = 1; i < leaves.count; i += stride) {
    socket.fromBufferAttribute(leaves, i);
    let gap = Infinity;
    for (let j = 0; j < index.count && gap > .01; j += 3) {
      branch.setFromAttributeAndIndices(stem, index.getX(j), index.getX(j+1), index.getX(j+2));
      gap = Math.min(gap, socket.distanceTo(branch.closestPointToPoint(socket, foot)));
    }
    assert.ok(gap <= .01, `${name} / reduced=${low} / unsupported spray ${i} at ${gap} tree heights`);
  }
}
for (const low of [false, true]) {
  for (const [k, parts] of (low ? reduced : full).entries()) checkSprays(parts, low, 'Haruna pack ' + k);
  for (let k = 0; k < 4; k++) checkSprays(harunaCedar(T, k, low), low, 'Hairpin sugi ' + k);
}
for (const [kind, [wood, leaves]] of full.entries()) {
  const [quickWood, quickLeaves] = reduced[kind];
  assert.ok(wood.boundingBox.min.y < -.034, 'Root flare penetrates the terrain');
  for(const form of [leaves,quickLeaves]){
    assert.ok(form.boundingBox.min.y>.015,'Hanging foliage must curl above the base of the trunk');
  }
  assert.ok(leaves.boundingBox.max.y > .92 && leaves.boundingBox.max.y < 1.13, 'Tree height follows the provided scale');
  assert.ok(Math.abs(leaves.boundingBox.max.y - quickLeaves.boundingBox.max.y) < .07, 'Both tiers retain the leader');
  const fullTri = (wood.index.count + leaves.index.count) / 3;
  const lowTri = (quickWood.index.count + quickLeaves.index.count) / 3;
  assert.ok(fullTri < 6000 && lowTri < fullTri * .40, 'Limit visible geometry and lower-tier work');
}
const protectedSites = [[60,-16], [71,18], [3235,-22], [3871,17]];
assert.ok(protectedSites.every(([s,d]) => !clearHarunaPlanting(s,d)));
assert.ok(clearHarunaPlanting(58,38));
assert.ok(clearHarunaPlanting(3871,-17));

const scene = new T.Scene();
const track = createTrack(T, scene, {circuitId:'akina', quickArt:true});
const terrain = createTerrain(T, scene, track);
const survey = decodeHarunaElevation(binary('haruna-geology/haruna-elevation.bin.gz'));
terrain.groundY.setSurvey(survey);
const surface = terrain.renderedGroundY;
const large = planHarunaRidgeWoods(track, surface);
const light = planHarunaRidgeWoods(track, surface, true);
assert.ok(large.length > 1600 && large.length < 8500, 'Ridge cover with bounded geometry');
assert.ok(light.length > 0 && light.length < large.length * .84, 'Low tier reduces upland cover cost');
assert.deepEqual(new Set(large.map(tree=>tree.kind)), new Set([0,1,2,3]), 'Four crown habits visible across the valley');
for (const p of large) {
  const at = track.project(p.x,p.z);
  assert.ok(Math.hypot(p.x-at.x,p.z-at.z)>113, 'Ridge atlas lies beyond the modeled corridor');
  assert.ok(p.y < surface(p.x,p.z) && surface(p.x,p.z)-p.y < .80, 'Outer forest follows the installed survey mesh');
}
const layer = new T.Group();
const ridge = installHarunaRidgeWoods(T, layer, large, false);
await ridge.ready;
assert.equal(ridge.count, large.length);
assert.equal(layer.children.reduce((sum, mesh) => sum + mesh.geometry.index.count/3, 0), large.length*8);
ridge.update({position:new T.Vector3(9000,0,9000)});
assert.ok(layer.children.every(m=>!m.visible));

const stems = [];
for (let s = 9; s < track.length; s += 28) {
  const p = track.sample(s);
  for (const d of [-17,17]) {
    const x = p.x + d*Math.cos(p.yaw), z = p.z - d*Math.sin(p.yaw);
    stems.push([x,surface(x,z),z,13,.89,d>0,0]);
  }
}
const datum = { near(x,z) { return { d: Math.abs(track.project(x,z).lateral) }; } };
const duff = planHarunaDuff(track,surface,datum,stems,false);
const reducedDuff = planHarunaDuff(track,surface,datum,stems,true);
const allLeaves = duff.flatMap(p=>p.leaves);
assert.ok(allLeaves.length > 2000 && reducedDuff.reduce((sum,p)=>sum+p.leaves.length,0) < allLeaves.length*.66);
assert.ok(allLeaves.every(([x,z])=>datum.near(x,z).d>track.width+3.5), 'Litter stays out of the tire path');
console.log('Haruna woodland tiers, root seating, woodland extent, protected structures and leaf litter', {
  dense:large.length, light:light.length, foliageTriangles:large.length*8, litter:allLeaves.length,
});
