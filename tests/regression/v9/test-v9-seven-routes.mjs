import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createRace} from '../../../src/race/race.mjs';
const ids=['ginestre','alpine','desert','city','forest','akina','bayin'], fingerprints=new Set(),stats=[],angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const close=(a,b,e,msg)=>assert(Math.abs(a-b)<=e,msg+' ('+a+', '+b+')');
// Delay optional tree meshes (exactly like the first visible browser frame).
// No actual browser/GPU result is claimed by this numeric geometry regression.
globalThis.window={};globalThis.requestAnimationFrame=()=>0;
const selected=process.env.CIRCUIT_SET?process.env.CIRCUIT_SET.split(','):ids;
for (const id of selected){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:id,quickArt:true}),L=track.length,terrain=createTerrain(T,scene,track,{photographicSky:true,quickArt:true}),p0=track.sample(0),p1=track.sample(L);
 assert.equal(track.circuitId,id);assert.ok(L>1200&&L<4800&&track.checkpoints.length===5);close(p0.x,p1.x,1e-8,'closed X');close(p0.y,p1.y,1e-8,'closed Y');close(p0.z,p1.z,1e-8,'closed Z');
 if(id!=='ginestre'){
  assert.equal(track.practiceSections.length,3); assert.deepEqual(track.practiceSections.map(p=>p.id),['coastal','ridge','hairpin']);for(const p of track.practiceSections)assert(p.start>20&&p.apex>p.start&&p.end>p.apex&&p.end<L-20&&Math.abs(angle(track.sample(p.apex+16).yaw-track.sample(p.apex-16).yaw))>.20);
 }
 const sig=Array.from({length:32},(_,i)=>angle(track.sample(L*i/32+20).yaw-track.sample(L*i/32-20).yaw).toFixed(4)).join(',');
 assert(!fingerprints.has(sig));fingerprints.add(sig);
 let maxLat=0,maxProject=0,maxGrade=0,maxRoadDelta=0,minClearance=Infinity,rails=0,peakIntrusion=-Infinity;
 const road=scene.getObjectByName('Worn basalt asphalt / crowned & lightly damp'),beam=scene.getObjectByName('W-beam / formed galvanized roadside barriers'),shoulder=scene.getObjectByName('Sealed road shoulder / camber to limestone gravel');assert(road&&beam&&shoulder);scene.updateMatrixWorld(true);
 const roadSurfaces=[];scene.traverse(o=>{if(o.isMesh&&o.userData.drivingSurface)roadSurfaces.push(o);});assert(roadSurfaces.length);const floors=[];scene.traverse(o=>{if(o.isMesh&&(/Stratified coastal|Harbour apron and dredged basin|Creek valley and wooded ridgelines|Snowline \/ exposed ridges and scree|Sedimentary benches|Volcanic cedar ridge|Tianshan uplands/.test(o.name)))floors.push(o);});assert(floors.length);
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),point=new T.Vector3();
 const n=768;
 for(let i=0;i<n;i++){
  const s=L*(i+.35)/n,p=track.sample(s);maxGrade=Math.max(maxGrade,Math.abs(track.sample(s+1).y-track.sample(s-1).y)/2);
  for(const d of [-5.95,-3.7,0,3.7,5.95]){
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d,hit=track.project(x,z),diff=Math.abs(hit.s-s);maxProject=Math.max(maxProject,Math.min(diff,L-diff));maxLat=Math.max(maxLat,Math.abs(hit.lateral-d));minClearance=Math.min(minClearance,track.surfaceY(s,d)-terrain.groundY(x,z));
   if(i%31===0){ray.set(point.set(x,p.y+50,z),down);ray.far=120;
    const r=ray.intersectObjects(roadSurfaces)[0],g=ray.intersectObjects(floors)[0];assert(r,'road ray hit '+id);
    if(!['akina','bayin'].includes(id)){
      const asphaltHit=ray.intersectObject(road)[0];assert(asphaltHit,'primary asphalt ray hit '+id);
      assert(Math.abs(asphaltHit.point.y-track.surfaceY(s,d))<.048,'primary asphalt alignment '+id);
    }
    maxRoadDelta=Math.max(maxRoadDelta,Math.abs(r.point.y-track.surfaceY(s,d)));assert(g,'ground ray hit '+id);
    peakIntrusion=Math.max(peakIntrusion,g.point.y-r.point.y);}
  }
  for(const face of track.barrierFaces(s)){
   if(face.type!=='rail')continue;const d=face.side*face.inner,x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   assert(track.barrierSegmentsIn({minX:x-.42,maxX:x+.42,minZ:z-.42,maxZ:z+.42}).some(a=>a.id===face.id));rails++;
  }
 }
 // Check horizontal visual ray actually hits the W beam running along collision face.
 const face=track.barrierFaces(.205*L).find(f=>f.type==='rail');assert(face);const p=track.sample(.205*L);ray.far=20;ray.set(point.set(p.x,p.y+.47,p.z),new T.Vector3(face.side*Math.cos(p.yaw),0,-face.side*Math.sin(p.yaw)));
 const b=ray.intersectObject(beam)[0];assert(b,'matching visible beam '+id);assert(Math.abs(b.distance-face.inner)<.17);
 const storage={getItem(){return null},setItem(){}},race=createRace(track,storage,'local-test'),states=[];let t=race.start;
 for(;t<=L+4;t+=2){const s=t%L,q=track.sample(s),e=race.update(.10,{...q,s,lateral:0,speed:20});if(e)states.push(e);}
 assert.deepEqual(states,['checkpoint','checkpoint','checkpoint','checkpoint','checkpoint','finish']);assert(race.state.done);
 assert(maxGrade<.18);assert(maxLat<.034);assert(maxProject<.55);assert(rails>570);assert(minClearance>.20);assert(maxRoadDelta<.048);
 assert(peakIntrusion<.001,'terrain masked driving surface on '+id+': '+peakIntrusion);
 let meshes=0;scene.traverse(o=>{if(o.isMesh){meshes++;const pos=o.geometry.attributes.position;assert(pos?.count>0);if(!o.isInstancedMesh)assert(pos.array.every(Number.isFinite));}});
 const rec={id,L:Math.round(L),maxGradePct:+(maxGrade*100).toFixed(1),nProjects:n*5,maxProjectionM:+maxProject.toFixed(4),maxLateralM:+maxLat.toFixed(4),minRoadToRenderedGroundM:+(-peakIntrusion).toFixed(3),maxRoadMeshErrM:+maxRoadDelta.toFixed(3),worldCollisionFaces:rails,staticMeshes:meshes};stats.push(rec);console.log(JSON.stringify(rec));
}
console.log(`PASS: ${selected.length} noncongruent lap(s), ${5*selected.length} checked sectors, ${3*selected.filter(x=>x!=='ginestre').length} regional practice anchors; circuit closure, lap timing, surface and rails.`);
