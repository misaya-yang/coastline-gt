import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {decodeHarunaBiomes,planHarunaBiomes} from '../../../assets/terrain/haruna-flora/biomes.mjs';
import {clearHarunaPlanting} from '../../../assets/terrain/haruna-flora/reserves.mjs';
import {planHarunaWoods} from '../../../assets/terrain/haruna-woods.mjs';

function packed(file){
 const url=new URL('../../../assets/terrain/'+file,import.meta.url);
 const bytes=gunzipSync(readFileSync(url));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}

const full=decodeHarunaBiomes(T,packed('haruna-flora/biomes-high.bin.gz'));
const low=decodeHarunaBiomes(T,packed('haruna-flora/biomes-low.bin.gz'));
assert.equal(full.length,2);
for(const [i,mesh] of full.entries()){
 assert.ok(mesh.attributes.position.array.every(Number.isFinite));
 assert.ok(mesh.boundingBox.min.y<-.07&&mesh.boundingBox.max.y>.70,'Culms root below grade and carry recognizable foliage');
 assert.ok(low[i].index.count<.53*mesh.index.count,'The reduced mesh saves triangles per plant');
 assert.ok(Math.abs(mesh.boundingBox.max.y-low[i].boundingBox.max.y)<.24,'Low tier retains the height of the colony');
}

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
const terrain=createTerrain(T,scene,track);
terrain.groundY.setSurvey(decodeHarunaElevation(packed('haruna-geology/haruna-elevation.bin.gz')));
const surface=terrain.renderedGroundY;
const datum={near(x,z){const p=track.project(x,z);return {d:Math.hypot(p.x-x,p.z-z),y:p.y};}};
const plan=planHarunaBiomes(track,surface,datum);
const shade=plan.filter(p=>p.kind==='bamboo'), meadow=plan.filter(p=>p.kind==='grass');
assert.ok(shade.some(p=>p.station<800)&&shade.some(p=>p.station>3400));
assert.ok(meadow.length>70&&meadow.every(p=>p.station>2350),'The planted descent and open meadow use distinct understories');
assert.ok(plan.filter(p=>p.economy).length<plan.length*.82);
for(const p of plan){
 const trackPoint=track.project(p.x,p.z);
 assert.ok(datum.near(p.x,p.z).d>track.width+3.35+p.spread,'All crowns clear the driving and drainage shoulders');
 assert.ok(clearHarunaPlanting(trackPoint.s,trackPoint.lateral,p.spread),'Roadside landmarks stay accessible');
 assert.ok(p.y<surface(p.x,p.z)&&surface(p.x,p.z)-p.y<.09,'Each bamboo or grass colony touches the rendered terrain');
}
const maples=planHarunaBiomes(track,surface,datum,[],true);
assert.ok(maples.some(p=>p.station<700)&&maples.some(p=>p.station>3650));
for(const p of maples)assert.ok(datum.near(p.x,p.z).d>track.width+5.4+p.spread);
const woods=planHarunaWoods(track,surface,datum).stems;
assert.ok(woods.some(([x,y,z,h,,deciduous,,,form])=>!deciduous&&h>14&&form===5&&track.project(x,z).s<465));
assert.ok(woods.some(([x,y,z,,,deciduous,,,form])=>deciduous&&form===1&&track.project(x,z).s>3650));
