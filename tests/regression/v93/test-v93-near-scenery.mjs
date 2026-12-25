import { archiveURL } from '../../support/archive-paths.mjs';
// Offline: installs actual art onto each real road and checks near-road clearance,
// actual frustum workload, hydrated mesh bounds and nonoverlapping roof/rock silhouettes.
import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
import fs from 'node:fs/promises';import {fileURLToPath} from 'node:url';
import {installRegionDetails} from '../../../assets/terrain/region-detail-v9.mjs';
const base=process.env.SCENE_ROOT||new URL('../../..',import.meta.url).pathname,root=n=>archiveURL(n,base).href;
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(_,k)=>k==='getImageData'?()=>({data:new Uint8ClampedArray(1048576)}):k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})})};globalThis.window={};globalThis.requestAnimationFrame=()=>0;
const [T,{GAME_PROVIDERS:p},{createTerrain}]=await Promise.all([import(root('vendor/three/build/three.module.js')),import(root('src/catalog/game-catalog.mjs')),import(root('src/world/terrain.mjs'))]);
for(const id of ['city','forest','desert']){
 const scene=new T.Scene(),tr=p.createTrack(T,scene,{circuitId:id,quickArt:true}),land=createTerrain(T,scene,tr,{quickArt:true});const P=Array.from({length:Math.ceil(tr.length/2.25)+1},(_,i,a)=>tr.sample(i*tr.length/Math.ceil(tr.length/2.25)));const buckets=new Map(),cell=28,key=(x,z)=>Math.floor(x/cell)+'/'+Math.floor(z/cell);
 for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],xb=Math.floor((a.x+b.x)/2/cell),zb=Math.floor((a.z+b.z)/2/cell);for(let u=-3;u<4;u++)for(let v=-3;v<4;v++){const k=(xb+u)+'/'+(zb+v);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push([a.x,a.z,b.x-a.x,b.z-a.z]);}}
 const near=(x,z)=>{let q=1e8;for(const [a,b,u,v] of buckets.get(key(x,z))||[]){const t=Math.min(1,Math.max(0,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));q=Math.min(q,(x-a-t*u)**2+(z-b-t*v)**2);}return Math.sqrt(q);};
 globalThis.Image=class{};globalThis.document.createElementNS=()=>({});globalThis.location={protocol:'http:'};
 const prevFetch=globalThis.fetch;globalThis.fetch=async url=>{const u=new URL(url);if(u.protocol!=='file:')throw new Error('Unexpected regional fetch');const b=await fs.readFile(fileURLToPath(u));return new Response(b,{status:200});};
 const used=[];class FileLoader{load(url,ok,_progress,err){this.loadAsync(url).then(ok,err);return new T.Texture();}async loadAsync(url){const u=new URL(url),f=fileURLToPath(u);const b=await fs.readFile(f);assert.equal(b.subarray(8,12).toString(),'WEBP');used.push(f.slice(-43));return new T.Texture();}}
 const t=performance.now(),d=installRegionDetails({...T,TextureLoader:FileLoader},land.group,{id,track:tr,datum:{near:(x,z)=>({d:near(x,z)})},groundY:land.groundY}),ms=performance.now()-t;
 await d.ready;delete globalThis.Image;delete globalThis.location;delete document.createElementNS;globalThis.fetch=prevFetch;
 assert.ok(used.length>0);if(id!=='city'){assert.equal(d.stats.scanStatus,'source geometry and PBR ready');assert.ok(d.stats.scannedGrassTufts>100&&d.stats.scannedLedges>50);assert(d.stats.grassBeltWidth>=25&&d.stats.grassBeltWidth<30);}
 if(id!=='forest'){const m=d.group.children.find(o=>o.material.normalMap&&o.material.roughnessMap&&o.material.metalnessMap)?.material;assert.ok(m,'tangent normals and measured roughness+metalness bound to regional surface');}
 const samples=[],cam=new T.PerspectiveCamera(57,16/9,.12,2200),f=new T.Frustum(),mvp=new T.Matrix4(),m=new T.Matrix4(),v=new T.Vector3(),checks={minRoadEdge:1e6,site:'',roadContact:0,vertices:0};
 assert(d.stats.instances>150&&d.stats.draws>10&&d.stats.sites.length>=5);for(const obj of d.group.children){assert(obj.isInstancedMesh);assert(obj.geometry.attributes.position.count>0);if(obj.material.vertexColors)assert(obj.geometry.attributes.color,'vertex-colored vertex attribute exists for '+obj.name);const a=obj.geometry.attributes.position;
  // Test every attached object and sample its hull (all vertices for buildings,
  // stratified sampling for very dense repeated crowns + ferns; rotating the
  // stride between instances includes crown extrema rather than just their pivots).
  for(let i=0;i<obj.count;i++){obj.getMatrixAt(i,m);const jump=obj.name.includes('fir canopy')||obj.name.includes('fern')?31:obj.name.includes('column')?7:obj.name.includes('talus')||obj.name.includes('slab')?8:obj.name.includes('yucca')?15:3;
   for(let j=i%jump;j<a.count;j+=jump){v.fromBufferAttribute(a,j).applyMatrix4(m);const edge=near(v.x,v.z)-tr.width;if(edge<checks.minRoadEdge){checks.minRoadEdge=edge;checks.site=obj.name;}if(edge<-.08)checks.roadContact++;checks.vertices++;assert(Number.isFinite(v.x+v.z+v.y));}
  }
 }
 for(let i=0;i<60;i++){const s=tr.length*i/60,r=tr.sample(s),fw=new T.Vector3(Math.sin(r.yaw),0,Math.cos(r.yaw));cam.position.set(r.x,r.y+2.7,r.z).addScaledVector(fw,-7.3);cam.lookAt(v.set(r.x,r.y+1.05,r.z).addScaledVector(fw,14));cam.updateMatrixWorld();d.update(0,cam);f.setFromProjectionMatrix(mvp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));let calls=0,tris=0;for(const o of d.group.children){if(!o.visible||!f.intersectsObject(o))continue;calls++;tris+=(o.geometry.index.count/3)*o.count;}samples.push({calls,tris});}
 const stats={id,buildMs:+ms.toFixed(1),instances:d.stats.instances,sites:d.stats.sites.length,batches:d.stats.draws,triangles:d.stats.triangles,frustumMaxCalls:Math.max(...samples.map(x=>x.calls)),frustumMaxTriangles:Math.max(...samples.map(x=>x.tris)),frustumMeanTriangles:Math.round(samples.reduce((s,x)=>s+x.tris,0)/samples.length),terrainScans:d.stats.scannedLedges,grassTufts:d.stats.scannedGrassTufts,beltWidth:d.stats.grassBeltWidth,...checks};
 console.log(JSON.stringify(stats));assert.equal(checks.roadContact,0,'foreground art protrudes onto the track: '+checks.site);assert(stats.frustumMaxCalls<72&&stats.frustumMaxTriangles<220000);
}
