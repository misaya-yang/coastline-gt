import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {pavementField} from '../../../assets/track/asphalt/aggregate.mjs';
import {surveyedFragments} from '../../../assets/track/asphalt/shoulder-grit.mjs';

const inputs=[
 ['asphalt-relief.webp',1081622,'ded0756a682af26518b5ba273b4352f664eacae9a2f6cf4135a1930e381dd8b4'],
 ['shoulder-stone.webp',591318,'b9cb78a6df941caf01f710b56cf2347ff157d051a4147f73da686850570209c9'],
 ['gravel-shapes.bin',624,'29575a60d0151a9dce3182333473f91bdc684c51cb6519dec87912977aa4e79c']
];
for(const [name,size,hash] of inputs){
 const bytes=await readFile(new URL('../../../assets/track/asphalt/'+name,import.meta.url));
 assert.equal(bytes.byteLength,size);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
 if(name.endsWith('.bin')){
  const forms=surveyedFragments(new Uint8Array(bytes).buffer);
  assert.equal(new Set(forms.map(f=>JSON.stringify(f))).size,16);
  for(const form of forms){
   assert.deepEqual(form[0],[0,0,1]);
   for(let i=0;i<6;i++){
    const lip=form[1+2*i],toe=form[2+2*i],next=form[2+2*((i+1)%6)];
    assert(lip[2]>0&&toe[2]<0,'the measured outer edge closes below the shoulder');
    assert(toe[0]*next[1]-next[0]*toe[1]>0,'facet winding');
    assert(Math.hypot(...toe.slice(0,2))<1.5);
   }
  }
  assert.throws(()=>surveyedFragments(new ArrayBuffer(621)));
 }
}
const field=pavementField(),temp=new T.Texture(),coarse=new T.Texture(),road=new T.Texture(),stone=new T.Texture();
const edge={map:{name:'shoulder-gravel.webp'},normalMap:temp},missing={normalMap:temp};
field.addShoulder(edge);field.addShoulder(missing);
const scan=()=>({uniforms:{pavementWearMap:{value:coarse}}});
const early=scan();field.attach(early);
assert.equal(early.uniforms.courseLarge.value,0);
field.surface(null);field.stones(null);
assert.equal(early.uniforms.pavementWearMap.value,coarse);
assert.equal(edge.normalMap,temp);
field.surface(road);field.stones(stone);
const late=scan();field.attach(late);
for(const shader of [early,late]){
 assert.equal(shader.uniforms.pavementWearMap.value,road);
 assert.equal(shader.uniforms.courseLarge.value,1);
 assert.equal(Object.values(shader.uniforms).filter(u=>u.value.isTexture).length,1);
}
assert.equal(edge.normalMap,stone);
assert.equal(missing.normalMap,temp);
assert.equal(field.gravel.value,1);
console.log('Surveyed shoulder silhouettes, seating, high-tier sampler handoff and missing asset fallback pass.');
