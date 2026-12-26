// Give Blender the triangulated runtime datum, including the road keepouts.
import {writeFileSync} from 'node:fs';
import * as Three from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createTerrain} from '../../src/world/terrain.mjs';
import * as coastArt from '../../assets/terrain/ginestre-outcoast.mjs';
import {ginestreTour} from '../../assets/terrain/ginestre-tour-plan.mjs';

const [output]=process.argv.slice(2);
if(!output)throw Error('Usage: node tools/ginestre/tour-site.mjs /tmp/ginestre-site.json');
const quality=[];
let roadWidth;
// The hillside is steeper than the 3 m planning grid around Foce. Save its
// actual uneven cell axes and vertices. The baker follows the same alternating
// triangle diagonal as renderedGroundY so a rock lip cannot bridge the slope.
function survey(terrain){
 const grid=terrain.group.getObjectByName('Stratified coastal escarpment / green terraces').geometry.attributes.position;
 let width=1;
 while(width<grid.count&&grid.getZ(width)===grid.getZ(0))width++;
 return {
  x:Array.from({length:width},(_,i)=>grid.getX(i)),
  z:Array.from({length:grid.count/width},(_,i)=>grid.getZ(i*width)),
  heights:Array.from({length:grid.count},(_,i)=>Math.round(grid.getY(i)*100))
 };
}
const classic=createTrack(Three,null,{circuitId:'ginestre',layout:'classic',quickArt:true});
for(const low of [false,true]){
 const scene=new Three.Scene();
 const track=createTrack(Three,scene,{circuitId:'ginestre',layout:'grand',quickArt:true});
 roadWidth=track.width;
 const terrain=createTerrain(Three,scene,track,{coastArt,low,quickArt:true});
 const classicTerrain=createTerrain(Three,new Three.Scene(),classic,{coastArt,low,quickArt:true});
 const classicBed=classicTerrain.renderedGroundY;
 const region=[];
 for(const site of ginestreTour){
  const [x0,x1,z0,z1]=site.bounds,spacing=3;
  const w=Math.ceil((x1-x0)/spacing)+1,h=Math.ceil((z1-z0)/spacing)+1;
  // Coastal cells, including the Cala bundle, preserve the footprint of
  // both layouts even where only the long loop draws those source meshes.
  const bothLayouts=site.shared||site.bundle==='cala';
  const y=[],d=[],classicY=site.shared?[]:undefined;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const x=x0+i*spacing,z=z0+j*spacing;
   classicY?.push(Math.round(classicBed(x,z)*100));
   y.push(Math.round(terrain.renderedGroundY(x,z)*100));
   const grandDistance=Math.abs(track.project(x,z).lateral);
   const distance=bothLayouts?Math.min(grandDistance,Math.abs(classic.project(x,z).lateral)):grandDistance;
   d.push(Math.round(distance*100));
  }
  const slopes=site.id==='foce'?{grand:survey(terrain),classic:survey(classicTerrain)}:undefined;
  region.push({site:site.id,grid:[x0,z0,spacing,w,h],y,d,classicY,slopes});
 }
 quality.push(region);
}
writeFileSync(output,JSON.stringify({width:roadWidth,sea:-17,regions:ginestreTour,quality})+'\n');
