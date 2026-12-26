import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import { createTrack } from '../../../src/world/track.mjs';
import { createTerrain } from '../../../src/world/terrain.mjs';
import { harunaCedar, harunaCedarAge, HARUNA_CEDAR_AGES } from '../../../assets/terrain/haruna-cedar.mjs';
import { harunaFloorField, installHarunaFloor, harunaRootClearance } from '../../../assets/terrain/haruna-floor.mjs';
import { harunaGroveRoots } from '../../../assets/terrain/haruna-roots.mjs';
import { decodeSurvey95 } from '../../../assets/terrain/survey-relief.mjs';

const silhouettes = new Set();
for (let i = 0; i < HARUNA_CEDAR_AGES.length; i++) {
  const [bole, crown] = harunaCedar(T, i);
  const [farBole, farCrown] = harunaCedar(T, i, true);
  assert.ok(bole.userData.deadBranchHeights.length >= 4);
  assert.deepEqual(bole.userData.deadBranchHeights, farBole.userData.deadBranchHeights);
  assert.ok(bole.boundingBox.min.y < -.045);
  assert.ok(Math.abs(crown.boundingBox.min.y - farCrown.boundingBox.min.y) < .015, 'Lowest live limb stays in the same tier');
  assert.ok(Math.abs(crown.boundingBox.max.y - farCrown.boundingBox.max.y) < .015, 'Leader stays attached through LOD');
  assert.ok(farCrown.index.count + farBole.index.count < .37 * (crown.index.count + bole.index.count));
  assert.ok(crown.index.count + bole.index.count < 9000);
  silhouettes.add(crown.boundingBox.min.y.toFixed(2) + ':' + crown.boundingBox.max.y.toFixed(2));
}
assert.equal(silhouettes.size, 4, 'Four distinct crown start/leader profiles');
assert.equal(harunaCedarAge(8.13, 62.33, 8.8), 1);
assert.equal(new Set(Array.from({ length: 100 }, (_, i) => harunaCedarAge(3.71 * i, 8.31 * i, 16.0 + 9.4 * Math.sin(.59 * i)))).size, 4);
assert.ok(harunaCedar(T, 1)[1].boundingBox.min.y < .17, 'Young basal crown');
assert.ok(harunaCedar(T, 2)[1].boundingBox.min.y > .38, 'Crowded open bole');

const scene = new T.Scene();
const track = createTrack(T, scene, { circuitId: 'akina', quickArt: true });
const view = createTerrain(T, scene, track);
const survey = gunzipSync(readFileSync(new URL('../../../assets/terrain/regions/akina-survey95.bin.gz', import.meta.url)));
view.groundY.setSurvey(decodeSurvey95(survey.buffer.slice(survey.byteOffset, survey.byteOffset + survey.byteLength)));
const datum = { near: (x, z) => ({ d: Math.abs(track.project(x, z).lateral) }) };
const ground = view.renderedGroundY;
// A loose scan obscured the trunk joint in the 1438 m chase view.
const clear=harunaRootClearance([[-159.159,53.729,64.660,18.643]]);
assert.equal(clear({x:-159.396,z:65.309,w:2.72}),false);
assert.equal(clear({x:-159.009,z:62.368,w:1.30}),true);
const rootRings=harunaGroveRoots(T,ground,new T.MeshStandardMaterial(),false);
rootRings.add(153.4,93.6,17.8,18.9,1.32);
const rootGeometry=rootRings.mesh('Haruna lateral root fixture').geometry;
const rootPositions=rootGeometry.getAttribute('position');
let exposed=0,buried=0;
for(let i=0;i<rootPositions.count;i++){
 const h=rootPositions.getY(i)-ground(rootPositions.getX(i),rootPositions.getZ(i));
 assert(h<.40,'a buttress cannot bridge the cut as a raised sheet');
 if(h>.10)exposed++;
 if(h<-.035)buried++;
}
assert(exposed>=6&&buried>rootPositions.count*.25,'roots show their ridge but taper into soil');
function pointAt(s, d) {
  const { x, z, yaw } = track.sample(s);
  return [x + Math.cos(yaw) * d, z - Math.sin(yaw) * d];
}
const rootPoint = pointAt(48, -21);
const stems = [[rootPoint[0], 0, rootPoint[1], 27, .82, false, 1.1]];
for (const low of [false, true]) {
  const field = harunaFloorField(track, ground, datum, stems, low);
  function rgba(p) {
    const [x, z] = p;
    const i = Math.floor((x + 440) * field.size / 920) + field.size * Math.floor((z + 370) * field.size / 920);
    return field.data.slice(i * 4, i * 4 + 4);
  }
  for (const station of [17.99, 42.89, 921, 965, 1280, 1345, 1678, 3218.18, 3286.97]) {
    for (const d of [-track.width, 0, track.width]) {
      assert.equal(rgba(pointAt(station, d))[3], 0, 'Albedo layer never crosses the original paved envelope');
    }
    assert.ok(rgba(pointAt(station, -22))[3] > 100, 'Material variation reaches the capture station');
  }
  const plant = rgba(rootPoint);
  assert.ok(plant[0] > 38 && plant[1] > 60, 'Cedar root pocket changes colour and contact shading');
  const exposures = [18, 42, 95, 141, 3218, 3287, 3360].flatMap(s => [-29, -20, -15, 15, 20, 29].map(d => rgba(pointAt(s, d))[2]));
  assert.ok(Math.min(...exposures) < 30 && Math.max(...exposures) > 227, 'Separate duff and ash slope patches');
}

const groundMaterial = new T.MeshStandardMaterial();
groundMaterial.onBeforeCompile = shader => { shader.fragmentShader = '#include <common>\nvoid main(){diffuseColor.rgb=terrainBase*.8;\n#include <aomap_fragment>\n}'; };
const layer = installHarunaFloor(T, scene, { track, groundY: view.groundY, datum, stems, groundMaterial });
const shader = { uniforms: {}, fragmentShader: '' };
groundMaterial.onBeforeCompile(shader);
assert.equal(shader.uniforms.harunaFloorMap.value, layer.map);
assert.match(shader.fragmentShader, /reflectedLight.indirectDiffuse\*=/);
assert.ok(!shader.fragmentShader.includes('reflectedLight.directDiffuse*='));
assert.ok(layer.plan.rocks.some(({ x }) => x < -200) && layer.plan.rocks.some(({ x }) => x > 335));
assert.ok(layer.plan.logs.some(({ station }) => station < 55) && layer.plan.logs.some(({ station }) => station > 3200));
for (const log of layer.plan.logs) {
  let lo = Infinity, hi = -Infinity;
  for (const [i,[x,y,z]] of log.points.entries()) {
    assert.ok(datum.near(x,z).d > track.width + 4);
    assert.ok(y - ground(x,z) <= log.radius * .72, 'Fallen wood rests against the rendered slope');
    if (i > 0) {
      const [a,b,c] = log.points[i - 1];
      assert.ok(Math.abs(b-y) < Math.hypot(a-x,c-z)*.68, 'A fallen bole cannot align to a near-vertical wall');
    }
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  const [a,,c] = log.points[0], [x,,z] = log.points.at(-1);
  assert.ok(hi - lo < Math.hypot(x-a,z-c)*.38);
}
scene.updateMatrixWorld(true);
const matrix = new T.Matrix4(), vertex = new T.Vector3();
for (const mesh of layer.root.children.filter(o => o.isInstancedMesh)) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    let buried = 0;
    for (let j = 0; j < p.count; j++) {
      vertex.fromBufferAttribute(p,j).applyMatrix4(matrix);
      if (vertex.y < ground(vertex.x,vertex.z) - .01) buried++;
      assert.ok(datum.near(vertex.x,vertex.z).d > track.width + 3.0);
    }
    assert.ok(buried > p.count * .48, 'Every new andesite form is seated below the visible slope');
  }
}
// Reconstruct the rain hood view. These white fragments previously hit an
// overlay at 64–72 m. The actual setback bank must be the first hit now.
const camera = new T.PerspectiveCamera(53.225, 16 / 9, .1, 2100);
camera.position.set(365.31035, 97.04198, 309.91770);
camera.lookAt(365.27 + 22*Math.sin(.03775), 97.553, 308.786 + 22*Math.cos(.03775));
camera.updateMatrixWorld();
const bank = view.group.children.filter(o => o.isMesh && o.name.startsWith('Volcanic cedar ridge'));
const ray = new T.Raycaster();
for (const [px,py] of [[853,66],[870,121],[889,271],[686,124]]) {
  ray.setFromCamera(new T.Vector2(px/720-1,1-py/405),camera);
  const [hit] = ray.intersectObjects([...bank,...layer.root.children]);
  assert.ok(hit?.distance > 80 && bank.includes(hit.object), 'Hood view has only the rolled-back physical bank at the clipped overlay pixels');
}
layer.update({ position: new T.Vector3(3000, 60, 3000) });
assert.ok(layer.root.children.every(mesh => !mesh.visible));
const launch = track.sample(18);
layer.update({ position: new T.Vector3(launch.x, launch.y + 2, launch.z) });
assert.ok(layer.root.children.some(mesh => mesh.visible));
await Promise.all([view.scansReady, layer.ready]);
console.log('Haruna ages, rooted wood, exposed ash and wet duff, and bounded verge lighting');
