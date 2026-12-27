// The old Galibier mantle is a second surface. A test restricted to the
// primary DEM cannot see turf crossing the W-beam at metre 51 of the climb.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {offsetPoint,roadSupport} from '../../../src/world/road-network.mjs';
import {decodeAlpineSurvey,alpineCuts,alpineHeadwall} from '../../../assets/terrain/alpine-survey.mjs';
import {decodeGalibierGrade} from '../../../assets/terrain/alpine-schist/loader.mjs';
import {decodeAlpineCirques,alpineCirqueSurface} from '../../../assets/terrain/alpine-cirques/loader.mjs';
import {readCleavage} from '../../../assets/terrain/alpine-schist/cleavage.mjs';
import {decodeAlpineStrata} from '../../../assets/terrain/alpine-strata/loader.mjs';
import {install} from '../../../assets/terrain/choices/alpine.mjs';

const data=file=>Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+file,import.meta.url)))).buffer;
const survey=decodeAlpineSurvey(data('alpine-galibier.elev.gz'));
const kit=readCleavage(T,data('alpine-schist/jointed-limestone.bin.gz'));
const grand=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
assert(!grand.branches?.length,'do not attach the classic alignments to the long route');

for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'alpine',quickArt:true});
 const land=createTerrain(T,scene,track,{low});
 await land.scansReady;
 const roots=land.group.children.filter(o=>o.userData.passRoad);
 assert.deepEqual(roots.map(o=>o.userData.passRoad),['alpine-kept-road','alpine-melt-shelf']);
 const [up,down]=track.branches;
 assert.equal(up.surface,'wornAsphalt');assert.equal(down.surface,'packedGravel');
 assert(up.sample(up.length).y-up.sample(0).y>16 && up.end-up.start-up.length>25);
 assert(down.sample(0).y-down.sample(down.length).y>15 && down.end-down.start-down.length>20);
 const {groundY,renderedGroundY:ground}=land,tier=low?'low':'high';
 const grade=decodeGalibierGrade(data('alpine-schist/galibier-grading-'+(low?'compact':'full')+'.bin.gz'));
 groundY.setAlpineSurvey(survey,alpineCuts,alpineHeadwall,grade.elevation);
 const tiles=decodeAlpineCirques(T,data('alpine-cirques/classic-'+tier+'.geo.gz'),ground,track.branches);
 const top=alpineCirqueSurface(tiles,ground,low?8:4);
 const posts=track.postContactsIn({minX:-120,maxX:260,minZ:0,maxZ:380});
 for(const edge of track.branches){
  for(const pole of posts){
   assert(edge.project(pole.x,pole.z).distance>edge.halfWidth+pole.radius,'post on the new alignment: '+pole.id);
  }
  for(let s=0;s<edge.length;s+=.5){
   const base=edge.sample(s);
   for(const d of [0,edge.halfWidth-.1,-edge.halfWidth+.1,edge.halfWidth+1.8,-edge.halfWidth-1.8]){
    const {x,z}=offsetPoint(base,d),q=track.project(x,z);
    const separation=roadSupport(track,q)-top(x,z);
    assert(separation>.065,edge.id+' mantle or grade across the shoulder at '+s+' / '+d);
   }
  }
 }

 // Node has no image loader. Replay the production geometry install with
 // the packaged survey and both mesh families, using the same buffers.
 const group=new T.Group(),material=groundY.passMaterials.stone;
 groundY.passCleavage={kit,material};
 groundY.passScans={patches:decodeAlpineStrata(data('alpine-strata/limestone-'+tier+'.bin.gz')),material};
 install(T,group,{track,groundY,low});
 const point=new T.Vector3(),matrix=new T.Matrix4(),u=new T.Vector3(),v=new T.Vector3();
 for(const root of group.children){
  const edge=track.branchById.get(root.userData.passRoad);
  const scans=root.getObjectByName('Fork / scanned cleavage');
  assert(scans?.geometry.attributes.limestoneEdge);
  for(const mesh of root.children){
   const g=mesh.geometry,attr=g.attributes.position;
   const active=g.index?[...new Set(g.index.array)]:Array.from({length:attr.count},(_,i)=>i);
   assert(active.length);
   if(g.userData.passCut||mesh.material===groundY.passMaterials.snow){
    const idx=g.index.array;
    for(let i=0;i<idx.length;i+=3){
     point.fromBufferAttribute(attr,idx[i]);
     u.fromBufferAttribute(attr,idx[i+1]).sub(point);
     v.fromBufferAttribute(attr,idx[i+2]).sub(point);
     u.cross(v);
     // The ice has a deliberate undercut. The raised earth does not.
     assert(u.lengthSq()>1e-12&&(!g.userData.passCut||u.y>0),'folded grade or collapsed snow lip');
    }
   }
   for(let n=0;n<(mesh.isInstancedMesh?mesh.count:1);n++){
    if(mesh.isInstancedMesh)mesh.getMatrixAt(n,matrix);else matrix.identity();
    let contact=Infinity;
    for(const i of active){
     point.fromBufferAttribute(attr,i).applyMatrix4(matrix);
     const {x,y,z}=point;
     contact=Math.min(contact,y-ground(x,z));
     const main=track.projectMain(x,z);
     assert(Math.hypot(x-main.x,z-main.z)>track.width+2,'trespass on main road by '+mesh.name);
     assert(edge.project(x,z).distance>edge.halfWidth+2,'trespass on branch by '+mesh.name);
    }
    if(mesh.isInstancedMesh&&mesh.name==='Fork / frost-shattered toe')
     assert(contact<0,'detached clast in '+edge.name);
   }
  }
 }
 const gutter=group.getObjectByName('Meltwater shelf / running water').geometry.attributes.position;
 for(let i=4;i<gutter.count;i+=3)
  assert(gutter.getY(i)>gutter.getY(i-3),'channel must fall towards the grate');
}
console.log('Alpine classic fork clearance on both Galibier grids, late mantle, survey faces, stakes and drainage');
