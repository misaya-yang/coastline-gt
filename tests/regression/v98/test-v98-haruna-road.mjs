import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {harunaEdgeOffset,paintHarunaSpeedLimit} from '../../../assets/track/haruna/road-section.mjs';
import {decodeHarunaHardware,mountHarunaHardware} from '../../../assets/track/haruna/road-hardware.mjs';
import {scatterHarunaLitter} from '../../../assets/track/haruna/verge-litter.mjs';
import {buildWaterField,installWaterFilm} from '../../../src/weather/water-film.mjs';

const scene = new T.Scene();
const track = createTrack(T,scene,{circuitId:'akina',quickArt:true});
const bytes = readFileSync(new URL('../../../assets/track/haruna/hardware.bin', import.meta.url));
const parts = decodeHarunaHardware(T, Uint8Array.from(bytes).buffer);
assert(bytes.length < 36_000, 'share three short in-memory meshes off the critical route path');
assert.throws(() => decodeHarunaHardware(T, Uint8Array.from(bytes.subarray(0, bytes.length-1)).buffer));
const built = mountHarunaHardware(T, track.root, track, parts);
assert.equal(track.harunaHardware.grates.length, 10);
assert(track.harunaHardware.reflectors.length > 170 && track.harunaHardware.reflectors.length < 400);
for (const {s,d,y} of track.harunaHardware.grates) {
  const q = track.gutterAt(s);
  assert(q.depth > .08 && d === q.center);
  assert(Math.abs(y-track.surfaceY(s,d)) < .004);
}
for (const {s,d} of track.harunaHardware.reflectors) {
  assert(track.hasRail(s,Math.sign(d)));
  assert(d > track.width || d < -track.width);
}
const reflectors = [];
built.traverse(child => {
  if (child.name.startsWith('Glass studs')) reflectors.push(child);
});
assert(reflectors.length > 16);
for (const child of reflectors) assert.equal(child.material.emissive.getHex(),0);
for (const q of track.gutterRanges) {
  const before = Math.abs(harunaEdgeOffset(track,q.start-14,q.side));
  const alongside = Math.abs(harunaEdgeOffset(track,q.apex,q.side));
  assert(alongside > before + .6 && alongside < Math.abs(q.center)-q.width*.5);
  assert.equal(Math.abs(harunaEdgeOffset(track,q.apex,-q.side)),before);
}
const ink = {pos:[],uv:[],col:[],idx:[]};
paintHarunaSpeedLimit(T,track,ink,414,1);
const a = new T.Vector3().fromArray(ink.pos,ink.idx[0]*3);
const b = new T.Vector3().fromArray(ink.pos,ink.idx[1]*3).sub(a);
const c = new T.Vector3().fromArray(ink.pos,ink.idx[2]*3).sub(a);
assert(b.cross(c).y > 0,'speed limit paint faces upward in left-traffic lane');
const litter = scatterHarunaLitter(T,track.root,track,null,true);
assert(litter > 2000 && litter < 7000);
for (const object of track.root.children.filter(o=>o.isLOD)) {
  const normals = object.children[0].geometry.attributes.normal;
  assert(normals.getY(0) > .75);
}
for (const low of [true,false]) {
  const field = buildWaterField(track,{low});
  assert(field.pass && field.pondFraction < .019 && field.meanPorousWetness > .45);
  const q = track.gutterRanges[2];
  const channel = field.sample(q.apex,q.center,[]);
  const across = field.sample(q.apex,-q.center,[]);
  assert(channel[3] > across[3] + .22,'an active inner gutter carries runoff on its own side');
}
const controller = installWaterFilm(T,track,{low:false});
const asphalt = track.root.children.find(o=>o.userData.drivingSurface==='asphalt');
const channel = track.root.children.find(o=>o.userData.drivingSurface==='channel');
const shader = {...T.ShaderLib.standard,uniforms:{}};
channel.material.onBeforeCompile(shader,null);
assert(shader.fragmentShader.includes('float drainWater=') && shader.fragmentShader.includes('float mortar='));
assert(shader.uniforms.harunaConcretePeriod && shader.uniforms.mesaDrainage);
const asphaltShader = {...T.ShaderLib.standard,uniforms:{}};
asphalt.material.onBeforeCompile(asphaltShader,null);
assert(asphaltShader.fragmentShader.includes('harunaRivulet'));
assert(asphaltShader.fragmentShader.includes('harunaOpening=passWetAperture'));
assert(asphaltShader.fragmentShader.includes('harunaCrevices=mix(mesaPebble,harunaChips'));
assert(!shader.fragmentShader.includes('harunaCrevices'),'the slotted concrete drain must not use asphalt grain');
controller.dispose();
console.log('PASS Haruna painted road width, seated slotted grates, reflector optics, roadside litter, and slope-aware runoff.');
