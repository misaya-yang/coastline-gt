import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {dressCanyonRoad} from '../../../assets/track/mesa-metal/roadside.mjs';

for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{quickArt:true,circuitId:'desert'});
 await track.furnitureReady;
 const original=track.sample(504);
 const contact=track.surfaceY(504,1.3);
 const barrier=track.hasRail(504,-1);
 const oldPlates=track.root.getObjectByName('Direction plaques and curve chevrons');
 const originalPlateIndexCount=oldPlates.geometry.index.count;
 const posts=track.root.getObjectsByProperty('name','Rolled C-section guardrail post');
 const matrix=new T.Matrix4(),topBefore=[];
 for(const mesh of posts){
  mesh.geometry.computeBoundingBox();
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   topBefore.push(matrix.elements[13]+mesh.geometry.boundingBox.max.y*matrix.elements[5]);
  }
 }
 const field={ground(x,z){
  const p=track.project(x,z),d=Math.abs(p.lateral);
  return p.y-.54-.13*Math.max(0,d-track.width-3)+.035*Math.sin(z*.17+x*.21);
 }};
 const finish=dressCanyonRoad(T,scene,{track,field,low});
 assert(finish&&finish===dressCanyonRoad(T,scene,{track,field,low}),'single scenic install per scene track');
 const {root,stats}=finish;
 assert.ok(stats.posts>900&&stats.drains.length===5&&stats.signs.length===4);
 assert.ok(stats.chips>52&&stats.chips<(low?500:1500));
 assert.equal(stats.signs[1].s-stats.signs[0].s,1609.344,'full statute mile interval');
 assert.ok(stats.signs[3].s<track.practiceSections[1].apex-75);
 const P=new T.Vector3();
 for(const mesh of root.children){
  if(mesh.name.startsWith('Fruita / filled')){
   const pts=mesh.geometry.attributes.position;
   for(let j=0;j<pts.count;j++){
    P.fromBufferAttribute(pts,j);
    const at=track.project(P.x,P.z);
    assert.ok(Math.abs(at.lateral)>track.width+.7,'a channel skirt must remain outside the carriageway');
    assert.ok(Number.isFinite(P.y));
   }
  }
 }
 for(const d of stats.drains){
  const p=track.sample(d.s),x=p.x+d.d*Math.cos(p.yaw),z=p.z-d.d*Math.sin(p.yaw);
  assert.ok(Math.abs(track.project(x,z).lateral)>track.width+2);
  assert.ok(d.y>field.ground(x,z)&&d.y-field.ground(x,z)<.38,'headwall seats on graded stone');
 }
 assert.ok(root.getObjectByName('Fruita / Recessed pipe liner').geometry.parameters.openEnded);
 const routeMarker=root.getObjectByName('Fruita / SR-24 Utah beehive route marker');
 assert.ok(routeMarker?.getObjectByName('Open galvanized U-channel post'));
 assert.equal(oldPlates.geometry.index.count,originalPlateIndexCount-6,'only the launch plaque is replaced');
 const sheet=routeMarker.getObjectByName('Reflective GS1-4a sign sheet');
 sheet.geometry.computeBoundingBox();
 const signSize=sheet.geometry.boundingBox.max.x-sheet.geometry.boundingBox.min.x;
 assert.ok(Math.abs(signSize-.6096)<.00001,'GS1-4a is 24 inches square');
 assert.ok(Math.abs(sheet.position.y-signSize*.5-1.524)<.00001,'rural mount provides five feet of clearance');
 assert.equal(track.root.getObjectByName('Culvert dark throat').visible,false);
 let at=0;
 for(const mesh of posts)for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,matrix);
  const top=matrix.elements[13]+mesh.geometry.boundingBox.max.y*matrix.elements[5];
  assert.ok(Math.abs(top-topBefore[at++])<.00001,'post foot may extend while the steel beam attachment stays fixed');
 }
 assert.equal(track.surfaceY(504,1.3),contact);
 assert.equal(track.hasRail(504,-1),barrier);
 assert.deepEqual(track.sample(504),original);
}
console.log('PASS Fruita roadside supports, open culvert throats, mileposts, terrain seats and driving clearance');
