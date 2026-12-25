import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';

const palette=new Set(),films=new Set(),seeds=new Set();
const compile=material=>{
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const program={uniforms:{},vertexShader,fragmentShader};
 material.onBeforeCompile(program,null);
 return program;
};
for(const circuitId of ['ginestre','alpine','desert','bayin','city','forest','akina']){
 const track=createTrack(T,new T.Scene(),{quickArt:true,circuitId});
 const rail=track.root.getObjectByName('W-beam / formed galvanized roadside barriers');
 assert.equal(track.root.getObjectsByProperty('name',rail.name).length,1,'one beam mesh without overlays');
 const {uv,position,railRunOrigin}=rail.geometry.attributes;
 assert.equal(railRunOrigin?.count,position.count,'existing vertices carry their actual run origin');
 const ranges=new Map();
 for(let i=0;i<position.count;i++){
  const origin=railRunOrigin.getX(i),station=uv.getX(i)/.53;
  const [lo,hi]=ranges.get(origin)??[Infinity,-Infinity];
  ranges.set(origin,[Math.min(lo,station),Math.max(hi,station)]);
 }
 for(const side of [-1,1])for(const [a,b] of track.railRanges[side]){
  const [lo,hi]=ranges.get(Math.fround(side*(a*track.length+1)))??[];
  assert(Math.abs(lo-a*track.length)<.002&&Math.abs(hi-b*track.length)<.002,'panel phase restarts at the matching physical beam run');
 }

 const material=rail.material,plainKey=material.customProgramCacheKey();
 assert.equal(compile(material).uniforms.railSheet,undefined);
 const wear=material.userData.railWear=new T.Texture();
 const program=compile(material);
 assert.notEqual(material.customProgramCacheKey(),plainKey);
 assert.equal(program.uniforms.railSheet.value,wear);
 assert(program.vertexShader.includes('railRun=railRunOrigin'));
 assert(program.fragmentShader.includes('-abs(railRun)+1.-5.8)/8.4'),'refinishing respects the positions of the physical seam fasteners');
 const film=[...program.uniforms.railFilm.value];
 assert(film[1]<.25&&film[2]<.36,'oxide and renewed panel highlights stay minority treatments');
 assert(material.metalness>.53&&material.roughness>=.58);
 if(['akina','forest'].includes(circuitId)){
  assert(material.color.g<.25&&material.roughness>=.76,'oxidised forest steel under the dipped beam');
  assert(program.fragmentShader.includes('zincValue*mix(1.,spangle'));
 }
 palette.add(material.color.getHex());
 films.add(film.map(n=>n.toFixed(2)).join(','));
 seeds.add(program.uniforms.railSeed.value);
}
assert.equal(palette.size,7);
assert.equal(films.size,7);
assert.equal(seeds.size,7);
console.log('PASS galvanized coating and localized weathering remain distinct on seven unchanged beam runs');
