// Verifies the actual rendered road triangles, not a second copy of their formula.
import assert from 'node:assert/strict';import * as T from '../../../vendor/three/build/three.module.js';import {createTrack} from '../../../src/world/track.mjs';import {createTerrain} from '../../../src/world/terrain.mjs';import{bayinRiverFrame} from '../../../assets/track/routes.mjs';
const down=new T.Vector3(0,-1,0),r=new T.Raycaster(),origin=new T.Vector3();let tested=0;
function heightAt(meshes,x,y,z){r.set(origin.set(x,y+56,z),down);r.far=135;return r.intersectObjects(meshes)[0];}
for(const id of ['akina','bayin']){
 const scene=new T.Scene(),t=createTrack(T,scene,{circuitId:id,quickArt:true}),world=createTerrain(T,scene,t,{quickArt:true});await world.scansReady;scene.updateMatrixWorld(true);
 const dr=[];scene.traverse(o=>{if(o.userData.drivingSurface)dr.push(o)});const cast=(s,d)=>{const p=t.sample(s);return heightAt(dr,p.x+Math.cos(p.yaw)*d,p.y,p.z-Math.sin(p.yaw)*d);};
 if(id==='akina'){assert.equal(dr.length,2);assert.equal(t.gutterRanges.length,5);let err=0,mingap=Infinity;
  for(const q of t.gutterRanges){assert.equal(t.gutterAt(q.start-1.001),null);assert.equal(t.gutterAt(q.end+.95),null);
   // ray hit matching channel on approach, full-depth apex and departure. Test narrower
   // than a normal tyre incl centre, shoulder of channel and both edges; never hooks outer wheel.
   for(let k=0;k<19;k++){const s=q.start+2+(q.end-q.start-4)*k/18;const c=t.gutterAt(s);for(const v of [-1.03,-.84,-.48,0,.48,.84,1.03]){const lat=q.center+v*q.width/2,h=cast(s,lat);assert(h,'channel ray hit '+[q.id,s,lat,v]);if(Math.abs(v)<.70)assert.equal(h.object.userData.drivingSurface,'channel');err=Math.max(err,Math.abs(h.point.y-t.surfaceY(s,lat)));tested++;}}
   const middle=cast(q.apex,q.center).point.y,outer=cast(q.apex,-q.center).point.y;mingap=Math.min(mingap,outer-middle);assert.equal(t.gutterDepth(q.apex,-q.center),0);assert(Math.abs(t.gutterAt(q.apex).depth-q.maxDepth)<.00001);
  }assert(err<.040,'channel geometry/physics disagreement '+err);assert(mingap>.099,'too shallow as built '+mingap);
  console.log(JSON.stringify({id,insideGutters:t.gutterRanges.map(q=>[q.id,Math.round(q.apex),q.side,q.width,q.maxDepth]),rayChecks:tested,gutterMaxVerticalErrorM:+err.toFixed(4),minMeasuredApexDropM:+mingap.toFixed(4)}));
 }else{
  assert.equal(dr.length,5);let n=0,err=0;const seg=t.surfaceSegments;
  for(const q of seg){for(const v of [1.6,5.2,(q.end-q.start)/2,q.end-q.start-1.9])for(const lat of [-3.1,0,3.1]){const s=q.start+v,h=cast(s,lat);assert(h);assert.equal(h.object.userData.drivingSurface,q.type);assert.equal(t.segmentAt(s).label,q.label);err=Math.max(err,Math.abs(h.point.y-t.surfaceY(s,lat)));n++;}}
  const {s,height,halfLength}=t.crest;const H=x=>t.sample(s+x).y,curvature=(H(5)-2*H(0)+H(-5))/25,lift=H(0)-(H(halfLength)+H(-halfLength))*.5;assert(lift>.94&&lift<1.46);assert(curvature<-.013);
  for(let k=-18;k<=18;k++) {const h=cast(s+k,.3);err=Math.max(err,Math.abs(h.point.y-t.surfaceY(s+k,.3)));n++;}
  assert(err<.035,'bayin mesh physics '+err);const river=bayinRiverFrame(t),water=scene.getObjectByName('Nine bends / wetland shallows and main stream'),floor=[];scene.traverse(o=>{if(o.isMesh&&o.name.startsWith('Tianshan uplands'))floor.push(o);});const depth=[],bridge=t.sample(river.station);
  for(const u of [-66,-44,-24,0,20,45,72,110]){const [x,z]=river.world(u),wy=river.waterLevel(u),a=heightAt([water],x,wy,z),b=heightAt(floor,x,wy,z);assert(a&&b);depth.push(a.point.y-b.point.y);assert(a.point.y-b.point.y>.48,'river not visible under bridge: '+(a.point.y-b.point.y));}
  assert(bridge.y-river.waterLevel(0)>2.52);console.log(JSON.stringify({id,types:seg.map(q=>[q.label,q.type,q.from]),rayChecks:n,maxVerticalErrorM:+err.toFixed(4),actualCrest:{s:+s.toFixed(2),netLiftM:+lift.toFixed(3),curvaturePerM:+curvature.toFixed(4)},centralRiverMinDepthM:+Math.min(...depth).toFixed(3),bridgeDeckToWaterM:+(bridge.y-river.waterLevel(0)).toFixed(2)}));
 }
}console.log('PASS actual surface and drainage raycasts, crest curvature, bridge water depth.');
