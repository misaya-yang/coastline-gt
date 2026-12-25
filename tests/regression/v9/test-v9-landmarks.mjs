import { archivePath, archiveURL } from '../../support/archive-paths.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';import path from 'node:path';import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
const base=process.env.V9_SCENE_ROOT??process.cwd(),root=pathToFileURL(path.resolve(base)+'/');
const [T,{createTrack},{createTerrain}]=await Promise.all([import(archiveURL('vendor/three/build/three.module.js',root)),import(archiveURL('src/world/track.mjs',root)),import(archiveURL('src/world/terrain.mjs',root))]);
const names={ginestre:['trabocco'],alpine:['pendulumGondola','gondolaPylon','meteorologicalStation'],desert:['redRockArch','mesaRelay'],city:['freightFerry','railSignalBox'],forest:['timberLookout','timberTrestle'],akina:['summitTeaHouse','ridgeLookout',...Array.from({length:5},(_,i)=>'hairpinMirror'+(i+1))],bayin:['summerYurtCamp','nineBendsBridge','redGateCanyon','windRidge']};
const older=!!process.env.V8_COMPARE,ids=(process.env.CIRCUIT_SET||Object.keys(names).join(',')).split(',');const stats=[];
const sources=older?{}:JSON.parse(fs.readFileSync(path.join(base,archivePath('assets/terrain/regions/SOURCES.json',root)),'utf8'));
if(!older)for(const [s,v] of Object.entries(sources)){assert.equal(v.license,'CC0-1.0');for(const o of Object.values(v.maps))assert.equal(o.md5.length,32);}
for(const id of ids){
const pending=[],idle=[];globalThis.window={};globalThis.requestAnimationFrame=f=>pending.push(f);globalThis.requestIdleCallback=f=>idle.push(f);
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:id,quickArt:true});const start=performance.now(),terrain=createTerrain(T,scene,track,{quickArt:true,photographicSky:true}),buildMs=performance.now()-start;
const count=()=>{let draws=0,instances=0,triangles=0;scene.traverse(o=>{if(o.isMesh){let g=o.geometry;draws++;if(o.isInstancedMesh)instances+=o.count;triangles+=(o.count||1)*(g?.index?.count??g.attributes.position.count)/3;}});return{draws,instances,triangles:Math.round(triangles)};};
const first=count();const beforeTerrainMeshes=terrain.group.children.filter(m=>m.isMesh).length;
while(pending.length)pending.splice(0).forEach(f=>f());while(idle.length)idle.shift()();await terrain.scansReady;scene.updateMatrixWorld(true);
if(!older){assert(terrain.group.userData.v9Poi?.siteCount>=names[id].length,id+': optional landmarks resolved');
for(const k of names[id]){
 const p=terrain.landmarks[k];assert(p&&Number.isFinite(p.y)&&Number.isFinite(p.x)&&Number.isFinite(p.z),id+':'+k);
 const station=track.project(p.x,p.z);assert(station.s>=0&&station.s<track.length);
 if(!['nineBendsBridge'].includes(k))assert(p.setback>track.width+4+(p.radius||0),k+': road envelope');}
if(id==='akina'){
 const crown=[],terrainMesh=[];scene.traverse(o=>{if(/^sugiGrove[1-5] \/ sprig[0-3]$/.test(o.name)&&o.isInstancedMesh)crown.push(o);if(o.isMesh&&o.name.startsWith('Volcanic cedar ridge'))terrainMesh.push(o);});
 assert.equal(crown.length,20);const m=new T.Matrix4(),r=new T.Raycaster(),o0=new T.Vector3(),dn=new T.Vector3(0,-1,0);let roots=0;
 for(const ob of crown){assert(ob.count>=5);assert(ob.material.alphaTest>=.19&&ob.geometry.attributes.uv);assert(ob.geometry.userData.far.index.count<ob.geometry.index.count*.45);assert([...ob.geometry.attributes.position.array].every(Number.isFinite));for(let i=0;i<ob.count;i+=6){ob.getMatrixAt(i,m);const e=m.elements,[x,y,z]=e.slice(12,15);r.set(o0.set(x,y+18,z),dn);r.far=44;const hit=r.intersectObjects(terrainMesh)[0];assert(hit&&Math.abs(hit.point.y-y-.12)<.011,'planted crown must meet the actual rock cut');assert(Math.abs(track.project(x,z).lateral)>track.width+6.3);roots++;}}
 assert(roots>=40);const p=track.sample(200);const cam=new T.PerspectiveCamera();cam.position.set(p.x,p.y+3,p.z);terrain.update(1,cam,{...p,s:200});const light=scene.getObjectByName('Akina / shared low-beam spread');assert.equal(light.castShadow,false);assert(Math.abs(light.position.y-p.y-.72)<1e-5);}
if(id==='bayin'){
 const grasses=[],walls=[],faces=[];scene.traverse(o=>{if(o.name?.endsWith(' / steppeGrass'))grasses.push(o);if(o.name?.endsWith(' / surveyLedge'))walls.push(o);if(o.name?.endsWith(' / faceScan'))faces.push(o);});assert(grasses.length>=14&&grasses.reduce((a,o)=>a+o.count,0)>900,'meadow edge vegetation actually instantiated');const faceCount=faces.reduce((a,o)=>a+o.count,0),talusCount=walls.reduce((a,o)=>a+o.count,0);assert.equal(faces.length,6,'exposed natural scanned stone at each of the six cuts');assert(faceCount>=18&&faceCount<=32,'scans are subordinate irregular outcrops, not six rows of ten screens');assert(walls.length===6&&talusCount>faceCount&&talusCount<380,'toe scree is concentrated in local clusters');const cors=[];scene.traverse(o=>{if(o.userData.rock96?.id==='bayin')cors.push(o);});assert.equal(cors.length,6,'six actual continuous, terrain-seated canyon banks');console.log('embedded terrain banks, photographic outcrops, and scree:',cors.length,faceCount,talusCount);
 const periods=[[-.5,'gravel'],[.1,'asphalt'],[.17699,'asphalt'],[.177,'wornAsphalt'],[.36599,'wornAsphalt'],[.366,'gravel'],[.42,'gravel'],[.5319,'gravel'],[.532,'packedGravel'],[.73199,'packedGravel'],[.732,'chipSeal'],[.99,'chipSeal'],[1.4,'gravel']];for(const [n,k] of periods)assert.equal(track.surfaceType(n*track.length),k,'fraction '+n);
 const gravel=scene.getObjectByName('Worn basalt asphalt / crowned & lightly damp / gravel fan');assert(gravel?.geometry.index.count>2000);
}
if(id!=='ginestre'){const rd=b=>fs.readFileSync(path.join(base,archivePath('assets/terrain/regions/',root),id+b));const p=gunzipSync(rd('-light.rgbe.gz'));assert.equal(p.length,4*256*128);const range=p.subarray(3*256*128);let min=255,max=0;for(const b of range){min=Math.min(min,b);max=Math.max(max,b);}assert(max-min>=3,'real HDR range');const plate=['forest','bayin','alpine','desert'].includes(id)
 ? fs.readFileSync(path.join(base,'assets/lighting/sky',id+'.sky.webp')):rd('-sky.webp');
assert.equal(plate.subarray(0,4).toString(),'RIFF');
assert.equal(plate.subarray(8,12).toString(),'WEBP');
for(const b of ['-albedo.webp','-relief.webp','2-albedo.webp','2-relief.webp'])assert.equal(rd(b).subarray(0,4).toString(),'RIFF');}
}
const full=count(),sampleData=[];const camera=new T.PerspectiveCamera(60,16/9,.15,1800),fm=new T.Matrix4(),fr=new T.Frustum();for(let i=0;i<12;i++){const s=(i+.05)/12*track.length,x=track.sample(s),f=track.sample(s+16);camera.position.set(x.x-5.8*Math.sin(x.yaw),x.y+2.8,x.z-5.8*Math.cos(x.yaw));camera.lookAt(f.x,f.y+1,f.z);camera.updateMatrixWorld(true);terrain.update(i,camera,{...x,s});scene.updateMatrixWorld(true);fr.setFromProjectionMatrix(fm.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));let dr=0,tr=0;scene.traverseVisible(o=>{if(o.isMesh&&(!o.frustumCulled||fr.intersectsObject(o))){const g=o.geometry;dr++;tr+=(o.count??1)*(g.index?.count??g.attributes.position.count)/3;}});sampleData.push([dr,Math.round(tr)]);}
const ranges=i=>{const a=sampleData.map(x=>x[i]).sort((a,b)=>a-b);return [a[0],Math.round((a[5]+a[6])/2),a[11]];};
const r={id,buildMs:Math.round(buildMs),first,full,preTerrainMeshes:beforeTerrainMeshes,deferredCoast:terrain.group.userData.deferredCoastalCells||0,poi:terrain.group.userData.v9Poi,frustumDraws:ranges(0),frustumTris:ranges(1)};stats.push(r);console.log(JSON.stringify(r));
}
console.log('DONE. Boot/far/chase stats measure submitted geometry and CPU data only, not real GPU FPS.');
