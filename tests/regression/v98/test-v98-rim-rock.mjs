import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {buildWaterField} from '../../../src/weather/water-film.mjs';
import {solarCentre,regionalPlateFile} from '../../../assets/lighting/sky/regional-sky.mjs';

for(const layout of ['classic','grand'])for(const mesaSample of [false,true]){
 const track=createTrack(T,new T.Scene(),{circuitId:'desert',layout,mesaSample,quickArt:true});
 const {uv}=track.root.getObjectByName('Reflective gypsum-white paint and dotted grit').geometry.attributes;
 const target=mesaSample?5.57:3.86;
 let stripes=0;
 for(let i=0;i<uv.count;i+=2){
  const d=Math.abs(uv.getX(i)+uv.getX(i+1))/3,s=uv.getY(i)/1.5;
  if(s<40||s>track.length-40)continue;
  assert(Math.abs(target-d)<.024,'keep the regular Rim Rock edge and the dedicated Fruita survey distinct');
  stripes++;
 }
 assert(stripes>track.length*.7&&track.width===6.2);
 for(const low of [true,false]){
  const water=buildWaterField(track,{low,regional:!mesaSample});
  function flow(x){
   let total=0,n=0;
   for(let s=0;s<track.length;s+=4)for(const side of [-1,1]){
    total+=water.sample(s,x*side,[])[3];n++;
   }
   return total/n;
  }
  const [a,b,dry]=mesaSample?[1.66,4.03,2.72]:[1.13,2.72,4.03];
  assert(Math.min(flow(a),flow(b))>flow(dry)+.2);
 }
}
const base=new URL('../../../assets/lighting/sky/',import.meta.url);
const {squall}=JSON.parse(await readFile(new URL('squall.sky.json',base)));
assert.equal(squall.file,regionalPlateFile('squall'));
const {x,y}=solarCentre('squall');
assert(Math.abs(x-squall.worldAzimuthDeg/360-.5)<1e-8&&Math.abs(y*90-squall.sourceElevationDeg)<1e-8);
assert.equal(createHash('sha256').update(await readFile(new URL(squall.file,base))).digest('hex'),squall.sha256);
console.log('Rim Rock surfacing, cloud donor, separate Fruita alignment and rain fields verified');
