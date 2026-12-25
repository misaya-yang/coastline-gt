/** Export the authored pre-sculpt course envelope for the offline Alpine scene. */
import {readFileSync, writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import {alpineCuts, alpineHeadwall, decodeAlpineSurvey} from '../../assets/terrain/alpine-survey.mjs';

const output = process.argv[2];
if (!output) throw new Error('Usage: node tools/alpine-survey/export-grade.mjs grade.bin');
const scene = new T.Scene();
const track = createTrack(T, scene, {circuitId: 'alpine'});
const field = createTerrain(T, scene, track).groundY;
const survey = gunzipSync(readFileSync(new URL('../../assets/terrain/alpine-galibier.elev.gz', import.meta.url)));
field.setAlpineSurvey(decodeAlpineSurvey(Uint8Array.from(survey).buffer), alpineCuts, alpineHeadwall);
const x0 = -744, z0 = -840, dx = 4, nx = 337, nz = 365;
const packed = Buffer.alloc(12 + nx * nz * 8);
packed.writeInt16LE(x0, 0);
packed.writeInt16LE(z0, 2);
packed.writeUInt16LE(nx, 4);
packed.writeUInt16LE(nz, 6);
packed.writeFloatLE(dx, 8);
for (let j = 0; j < nz; j++) {
  for (let i = 0; i < nx; i++) {
    const x = x0 + i*dx, z = z0 + j*dx;
    const at = 12 + (j*nx+i)*8;
    const footprint = track.project(x,z);
    packed.writeFloatLE(field(x,z),at);
    packed.writeFloatLE(Math.hypot(footprint.x-x,footprint.z-z),at+4);
  }
}
writeFileSync(output, packed);
