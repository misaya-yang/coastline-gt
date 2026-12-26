import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {ginestreTour} from '../../../assets/terrain/ginestre-tour-plan.mjs';
import {decodeGinestreTour,retireReplacedRidgeHomes} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import * as cuttings from '../../../assets/terrain/ginestre-cuttings.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {coastalSections} from '../../../assets/terrain/scanned-outcrops/catalog.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';

const plan=ginestreTour.find(site=>site.id==='ponente');
const {coastalBeds,bedGinestreScan,blendGinestreCuttings,scannedShoreStones}=cuttings;
const read=file=>Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+file,import.meta.url)))).buffer;
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
for(const low of [false,true]){
 const geo=decodeGinestreTour(T,read('ginestre-tour-shore'+(low?'-low':'')+'.bin.gz'));
 const town=geo.children.filter(o=>o.userData.ginestreTourSite===plan.id&&!o.isInstancedMesh);
 const roofs=town.filter(o=>o.name.endsWith('scanned roof pans')||o.name.endsWith('mortar and slate'));
 const roads=['classic','grand'].map(layout=>createTrack(T,null,{layout,circuitId:'ginestre',quickArt:true}));
 const land=roads.map(track=>createTerrain(T,new T.Scene(),track,{low,quickArt:true,coastArt}));
 await Promise.all(land.map(l=>l.scansReady));
 const street=geo.children.filter(o=>o.userData.ginestreTourSite==='molo');
 const molo=ginestreTour.find(site=>site.id==='molo');
 assert.equal(molo?.houses.length,8,'the eight original front and rear plots must be occupied');
 const roof=street.find(o=>o.name.endsWith('scanned roof pans'));
 assert.ok(roof,'shared coastal bundle contains the stepped Molo roofs');
 const roofline=street.filter(o=>o===roof||o.name.endsWith('mortar and slate'));
 for(const [x,z,,,,levels] of molo.houses){
  ray.ray.origin.set(x,120,z);
  const hit=ray.intersectObjects(roofline,false)[0];
  assert.ok(hit&&land.every(t=>hit.point.y-t.renderedGroundY(x,z)>1.85*levels),
   'a Molo footprint lacks a roof above the rendered hillside '+[x,z]);
 }
 for(const {group} of land){
  const old=group.getObjectByName('Ginestre / Strette del Molo');
  assert.ok(old.children.every(o=>o.visible),'the fallback street survives an incomplete download');
  retireReplacedRidgeHomes(group,geo,roof.material);
  assert.ok(old.children.slice(0,3).every(o=>!o.visible&&!o.layers.isEnabled(0)),
   'no overlapping doors, roofs or shadow casters');
  assert.ok(old.children.at(-1).visible,'the stepped public lane stays on its exact triangulated grade');
  const main=group.getObjectByName('Stratified coastal escarpment / green terraces');
  const ridges=main.geometry.attributes.ridgeLight;
  assert.ok(ridges?.array.some(x=>x<220),'secondary outcrops cannot disable the whole survey horizon');
  for(const mesh of group.children.filter(o=>o.material===main.material)){
   const g=mesh.geometry;
   assert.equal(g.attributes.ridgeLight?.count,g.attributes.position.count,'the same horizon reaches each ledge');
   if(g.attributes.position!==main.geometry.attributes.position){
    assert.equal(mesh.userData.overhang,true);
    assert.ok(g.attributes.ridgeLight.array.some(x=>x!==255),'the ledge samples actual skyline visibility');
   }
  }
 }
 const contour='Ginestre / Fasce di Tornanti / contour courses';
 const p=land[0].group.getObjectByName(contour).geometry.attributes.position;
 assert.ok(!land[1].group.getObjectByName(contour),'the classic farm cannot cross into the Grand hamlet');
 for(let i=0;i<p.count;i+=5){
  assert.ok(Math.abs(roads[0].project(p.getX(i),p.getZ(i)).lateral)>roads[0].width+1.25,
   'the return vineyard must stay behind the rail');
 }
 // The old diagonal boulder transforms stretched a long scan into short,
 // pointed teeth on the shore just past Casa. Check both survey tiers
 // against the triangulated bank, not the centre height of the cell.
 const shelf=decodeCoastalGeometry(T,Uint8Array.from(readFileSync(new URL(
  '../../../assets/terrain/coastal-shelf-'+(low?'lo':'hi')+'.geo',import.meta.url))).buffer);
 const reference=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),1);
 const pose=new T.Object3D();
 pose.position.set(-230.7,8.9,-28.1);
 pose.rotation.set(.12,2.67,.09);
 pose.scale.set(2.3,3.12,1.6);
 pose.updateMatrix();
 reference.setMatrixAt(0,pose.matrix);
 const stone=scannedShoreStones(T,shelf,reference,land[1].groundVertexAt,reference.material);
 const points=stone.geometry.getAttribute('position');
 let high=-Infinity,lowPoint=Infinity;
 for(let i=0;i<points.count;i++){
  const x=points.getX(i),z=points.getZ(i);
  const above=points.getY(i)-land[1].renderedGroundY(x,z);
  high=Math.max(high,above);lowPoint=Math.min(lowPoint,above);
  assert.ok(Math.abs(roads[1].project(x,z).lateral)>roads[1].width+5);
 }
 assert.ok(lowPoint<-.09&&high>.22&&high<.68,'rock is partly buried and height follows horizontal scale');
 const tierY=[];
 for(const [x,z,w,d,angle,levels] of plan.houses){
  // This batch renders unchanged in both layouts. The old street used
  // only Grand's cut. Some of its foundations hovered over the Classic bay.
  const heights=[];
  for(const {renderedGroundY} of land){
   for(const u of [-w/2,w/2])for(const v of [-d/2,d/2]){
    heights.push(renderedGroundY(x+u*Math.cos(angle)-v*Math.sin(angle),z+u*Math.sin(angle)+v*Math.cos(angle)));
   }
  }
  assert.ok(Math.min(...heights)>0&&Math.max(...heights)-Math.min(...heights)<8,
   'building corners straddle the shore or a different road cut at '+[x,z]);
  ray.ray.origin.set(x,140,z);
  const roof=ray.intersectObjects(roofs,false)[0]?.point;
  const centerY=land.map(l=>l.renderedGroundY(x,z));
  assert.ok(roof&&centerY.every(y=>roof.y-y>levels*1.8&&roof.y-y<levels*3+5.5),
    'a shared roof is missing or floating at '+[x,z]);
  tierY.push(Math.min(...centerY));
 }
 assert.ok(Math.max(...tierY)-Math.min(...tierY)>20,'lower street and the upper village occupy distinct benches');
 const [towerX,towerZ]=plan.belfry;
 ray.ray.origin.set(towerX+.3,130,towerZ+.15);
 const peak=ray.intersectObjects(roofs,false)[0].point.y;
 assert.ok(land.every(l=>peak-l.renderedGroundY(towerX,towerZ)>19));
 const material=new T.MeshBasicMaterial();
 for(const scan of coastalSections){
  const g=decodeOutcrop(T,read('scanned-outcrops/'+(low?scan.far:scan.near)));
  const size=Math.max(scan.sourceSize[0],scan.sourceSize[2]);
  g.scale(size,size,size);
  for(const [j,track] of roads.entries()){
   const ground=land[j].renderedGroundY;
   const placements=coastalBeds.filter(([name,,fit])=>fit&&(track.layout==='grand'||name.startsWith('Ponente')))
    .flatMap(([,beds])=>beds[scan.id]||[]);
   const rigid=bedGinestreScan(T,g,placements,material,ground,{low});
   const fitted=blendGinestreCuttings(T,rigid,ground).geometry;
   const p=fitted.attributes.position;
   assert.equal(p.count,g.attributes.position.count*placements.length);
   assert.ok(fitted.attributes.normal.array.every(Number.isFinite));
   let exposure=0,buried=0;
   for(let i=0;i<p.count;i+=7){
    const x=p.getX(i),z=p.getZ(i),h=p.getY(i)-ground(x,z);
    assert.ok(Math.abs(track.project(x,z).lateral)>track.width+6);
    if(h>1)exposure++;
    if(h<-.26)buried++;
   }
   assert.ok(buried>10&&exposure>10,'the rock face breaks through with a buried edge');
  }
 }
}
console.log('PASS Ponente shared roof elevations and exposed cliff faces on both layouts and detail tiers');
