// The runs, real lane widths and flared spur must fit both Blender bakes.
// Check the actual indexed surface, including the join between two lanes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {decodeBasin} from '../../../assets/terrain/yunling/basin.mjs';
import {forestPlan,keepClear} from '../../../assets/terrain/yunling/forest.mjs';
import {waterways} from '../../../assets/terrain/yunling/water.mjs';
import {rockShelves} from '../../../assets/terrain/yunling/verge.mjs';

const track=createTrack(T,null,{circuitId:'yunling'});
const lanes=[track,...track.branches];
assert.equal(lanes.length,5);
const clearance=keepClear(track);
const passes=[];
for(const low of [false,true]){
 const url=new URL('../../../assets/terrain/yunling/basin'+(low?'-low':'')+'.bin.gz',import.meta.url);
 const bytes=Uint8Array.from(gunzipSync(readFileSync(url))).buffer;
 const group=new T.Group(),mat=new T.MeshStandardMaterial();
 assert.throws(()=>decodeBasin(T,bytes.slice(0,-1),group,mat),/Corrupt/);
 const basin=decodeBasin(T,bytes,group,mat);
 const water=waterways(T,group,basin,'clear',low);
 let highest=-Infinity,lowest=Infinity;
 const sampled=[];
 for(const lane of lanes){
  for(let s=0;s<lane.length;s+=.83){
   const p=lane.sample(s),w=lane.halfWidthAt?.(s)??lane.width;
   for(const d of [-w-1.95,-w,-.5*w,0,.5*w,w,w+1.95]){
    const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
    const h=basin.groundY(x,z),road=lane.surfaceY(s,d);
    assert.ok(h>0&&Number.isFinite(h),'No missing triangle underneath '+(lane.id??'main'));
    assert.ok(!water.flooded(x,road,z),'Water crosses a driveable road');
    const delta=h-road;
    highest=Math.max(highest,delta);lowest=Math.min(lowest,delta);
    sampled.push(h);
   }
  }
 }
 assert.ok(highest<-.009,'A cut must not protrude into the lane or rail foundation: '+highest);
 assert.ok(lowest>-1.1,'An exposed gap beneath the shoulder: '+lowest);
 const stands=forestPlan(basin,clearance,water,low);
 const shelves=rockShelves(track,basin,clearance,water);
 assert.ok(stands.length&&shelves.length);
 for(const t of stands)assert.ok(clearance(t.x,t.z)>4.69+.33*t.height);
 for(const t of shelves)assert.ok(clearance(t.x,t.z)>=4+10.95*t.size);
 const g=basin.tiles[0].geometry;
 for(const tile of basin.tiles)assert.equal(tile.geometry.attributes.normal,g.attributes.normal);
 const side=new T.Vector3(),peak=new T.Box3();
 for(const o of basin.tiles)peak.union(o.geometry.boundingBox);
 assert.ok(peak.max.y>760&&peak.getSize(side).x>5300,'Measured outer divides are missing');
 passes.push({sampled,vertices:g.attributes.position.count});
 console.log(low?'Low':'Full',sampled.length,'deck/shoulder contacts; ground offset',lowest.toFixed(3),highest.toFixed(3));
}
assert.ok(passes[1].vertices<passes[0].vertices);
const a=passes[0].sampled,b=passes[1].sampled;
for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<.09,'Pavement support moves with quality tier');
