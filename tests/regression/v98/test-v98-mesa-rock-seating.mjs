import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';
import {rockEnvelope,rockSeater,talusTrace} from '../../../src/world/mesa/rock-seating.mjs';

const bytes=gunzipSync(readFileSync(new URL(
 '../../../assets/terrain/mesa-outcrops/boulder-02-far.geo.gz',import.meta.url)));
const scan=decodeOutcrop(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const envelope=rockEnvelope(scan);
const ground=(x,z)=>.23*x+.37*z+.34*Math.sin(z*.64);
const field={ground,near:(x,z)=>({d:Math.abs(z)})};
const seat=rockSeater(T,field);
const pose=new T.Object3D();
pose.position.set(4,ground(4,21)+.61,21);
pose.rotation.set(-.19,.96,.13,'YXZ');
pose.scale.set(2.5,2.9,2.65);
pose.updateMatrix();
const seated=seat(pose,envelope,{buried:.68});
assert(seated&&seated.highest>.13&&seated.footing>=.60&&seated.shift<-.24);
const point=new T.Vector3();
const support=envelope.floors.filter(p=>{
 point.fromArray(p).applyMatrix4(pose.matrix);
 return point.y<ground(point.x,point.z)-.006;
});
assert(support.length>=envelope.floors.length*.60,'the actual underside supports the scan');

pose.position.set(3,ground(3,10.2),10.2);
pose.updateMatrix();
assert.equal(seat(pose,envelope),null,'a rock cannot extend into the rail envelope');

const cliff=new T.Object3D();
cliff.position.set(0,0,20);
cliff.updateMatrix();
const ledge={
 radius:1.5,frontFloorZ:.15,
 floors:[[-.5,0,-.4],[0,0,-.4],[.5,0,-.4],[-.5,0,.4],[0,0,.4],[.5,0,.4]],
 crowns:[[-.5,1,.4],[0,1,.4],[.5,1,.4]]
};
const steepShelf={ground:(x,z)=>z>20?-.45:0,near:()=>({d:20})};
const placeLedge=rockSeater(T,steepShelf);
assert(placeLedge(cliff,ledge,{buried:.42,limitDown:.19}),'the uphill edge alone can look supported');
cliff.position.y=0;cliff.updateMatrix();
assert.equal(placeLedge(cliff,ledge,{buried:.42,limitDown:.19,maxFrontGap:.075}),null,
 'the road-facing ledge cannot visibly float over the slope');

const points=talusTrace(field,1,31,{steps:12,stride:3,minClearance:13});
assert(points.length>5);
for(let i=1;i<points.length;i++)assert(points[i].y<points[i-1].y-.03,'debris path follows downhill grade');
assert(points.every(p=>field.near(p.x,p.z).d>=13));
console.log('Fruita scanned boulder footing and downslope talus path passed.');
