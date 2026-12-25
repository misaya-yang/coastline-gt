// Scene geometry guard, not an image/performance proxy. All rays and intersections
// use the actual Three.js routes, visible terrain indices and player approach.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {saddle98} from '../../../assets/terrain/regional-landscape.mjs';
const d3=new T.Vector3(),down=new T.Vector3(0,-1,0),ray=new T.Raycaster();
assert(saddle98(-114,436,48)>9.9 && saddle98(-114,436,17)===0 && saddle98(-114,436,97)===0);
for(const [id,s] of [['desert',143],['alpine',489]]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:id,quickArt:true}),world=createTerrain(T,scene,track,{quickArt:true});
 await world.scansReady;scene.updateMatrixWorld(true);
 const forms=[],surfaces=[],old=[];
 scene.traverse(o=>{if(o.geometry?.userData.exposure98)forms.push(o);if(/^(Sedimentary benches|Snowline \/)/.test(o.name))surfaces.push(o);if(/Slickrock cut 1 \/ sedimentary/.test(o.name))old.push(o);});
 assert.equal(forms.length,4);assert.equal(old.length,0);
 let tri=0,minClear=Infinity,seat=Infinity,highest=0;const v=new T.Vector3();
 for(const form of forms){const g=form.geometry,m=g.userData.exposure98,P=g.attributes.position,vi=[...new Set(g.index.array)];
  assert(vi.length>20&&g.index.count%3===0);tri+=g.index.count/3;let positive=0,crest=0,root=0;
  for(const j of vi){v.fromBufferAttribute(P,j);assert(Number.isFinite(v.x+v.y+v.z));const p=track.project(v.x,v.z),road=track.sample(p.s);minClear=Math.min(minClear,Math.hypot(v.x-road.x,v.z-road.z)-track.width);
   const rel=v.y-world.renderedGroundY(v.x,v.z);if(rel>0)positive++;crest=Math.max(crest,rel);if(rel<-.3)root++;}
  for(let k=0;k<m.rim.length;k+=3){v.fromBufferAttribute(P,m.rim[k]);ray.set(d3.set(v.x,v.y+2,v.z),down);ray.far=4;const hit=ray.intersectObjects(surfaces)[0];assert(hit,form.name+' missing terrain under seam');seat=Math.min(seat,hit.point.y-v.y);}
  highest=Math.max(highest,crest);assert(positive/vi.length>.22&&root>8&&crest>2.0);
 }
 assert(minClear>2.7&&seat>.48&&tri<5200);
 // Coverage at the actual station. Clip out pixels occluded by the real terrain;
 // only record rays that visibly hit the articulated exposures.
 const p=track.sample(s),f=track.sample(s+14),cam=new T.PerspectiveCamera(55,16/10,.15,2000);cam.position.set(p.x-7*Math.sin(p.yaw),p.y+3.1,p.z-7*Math.cos(p.yaw));cam.lookAt(f.x,f.y+.70,f.z);cam.updateMatrixWorld(true);const touched=new Set();let pixels=0,rays=0;
 for(let j=0;j<12;j++)for(let i=0;i<33;i++){rays++;ray.far=510;ray.setFromCamera(new T.Vector2((i-16)/16*.96,-.10+j*.075),cam);const hits=ray.intersectObjects(forms);if(!hits.length)continue;ray.far=hits[0].distance-.015;if(ray.intersectObjects(surfaces).length)continue;pixels++;touched.add(hits[0].object.name);}
 assert(pixels>=5&&touched.size>=2,id+' landscape landed behind terrain at the reference viewpoint: '+pixels+'/'+touched.size);
 console.log(id,JSON.stringify({stationM:s,forms:forms.length,triangles:tri,minimumRoadSetbackM:+minClear.toFixed(2),worstExposedBoundaryBelowVisibleGroundM:+seat.toFixed(3),maxReliefM:+highest.toFixed(2),visibleSampleRays:pixels,allSampleRays:rays,distinctVisibleBeds:touched.size}));
}
