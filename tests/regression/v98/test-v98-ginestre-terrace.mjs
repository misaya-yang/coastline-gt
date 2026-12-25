import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {terrace} from '../../../assets/terrain/grand/terrace.mjs';

const triangles=[];
for(const low of [false,true]){
 const track=createTrack(T,null,{circuitId:'ginestre',layout:'grand'});
 const land=createTerrain(T,new T.Scene(),track,{quickArt:true,photographicSky:true,coastArt,low});
 await land.scansReady;
 const root=new T.Group(),ground=land.renderedGroundY;
 await terrace({T,track,root,ground,low,wet:low});
 const wall=root.getObjectByName('Ginestre / aqueduct dry-stone revetment');
 const fill=root.getObjectByName('Ginestre / tapered aqueduct backfill');
 assert.equal(root.children.length,3);
 assert(wall?.isMesh&&fill?.isMesh);
 const sizeVariation=new Set(wall.geometry.userData.rubbleCells.map(({width,height})=>`${Math.round(width*10)}/${Math.round(height*10)}`));
 assert(sizeVariation.size>=25,'exposed sandstone has deep variation in stone sizes');
 let buried=0,visible=0,highest=0,buriedFill=0,visibleFill=0;
 for(const mesh of root.children){
  const vertices=mesh.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
   const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
   const {s,lateral}=track.project(x,z),above=y-ground(x,z);
   assert(lateral < -track.width-4,'stonework stays well outside the road and shoulder');
   assert(s>3767&&s<3810.4,'the wall terminates ahead of the 3816 metre arcade');
   if(mesh===wall){
    if(above<-.05)buried++;
    if(above>.34)visible++;
    highest=Math.max(above,highest);
   }
   if(mesh===fill){
    if(above<-.04)buriedFill++;
    if(above>.10)visibleFill++;
   }
  }
 }
 assert(buried>150&&visible>700&&highest>1.55&&highest<2.35,'masonry emerges gently from a terrain-seated foundation');
 assert(buriedFill>85&&visibleFill>60,'filled crest fades down into the original hillside');
 const total=root.children.reduce((n,mesh)=>n+mesh.geometry.index.count/3,0);
 assert(total<7000);
 triangles.push(total);
}
assert(triangles[1]<triangles[0]*.82);
console.log('Ginestre sandstone revetment seated with clear road and arcade, high/low triangles',triangles);
