// Only requested for the Ligurian coast. The shelf, houses and verge all
// sample the triangulated terrain, including where the lane adjoins a turn.
import {surveyedGinestreUplands as survey} from './ginestre-uplands.mjs';
import {buildGinestreReturnGroves as buildGroves} from './ginestre-return-groves.mjs';
import {ginestreTour,gradeGinestreTour,tourSiteClear} from './ginestre-tour-plan.mjs';
import {buildGinestreTour} from './ginestre-tour-mesh.mjs';
import {mountGinestreCuttings} from './ginestre-cuttings.mjs';
import {gradeFoceInlet,resampleFoceShoreline} from './ginestre-foce.mjs';
import {terrainVisibility} from '../../src/render/ridge-visibility.mjs';

export function surveyedGinestreUplands(x,z,height,d){
 const terrain=gradeGinestreTour(x,z,survey(x,z,height,d),d,7,true);
 return gradeFoceInlet(x,z,terrain,d,7);
}

// The ground and the overhanging faces share a PBR surface. Only the
// row-major survey can be used for the horizon calculation. Interpolate its
// visibility at the other vertices so the scanned contacts have the same
// skyline as the soil, even where the survey spacing changes.
export function seatGinestreHorizon(T,group,material){
 const sun=group.children.find(o=>o.isDirectionalLight);
 const tiles=group.children.filter(o=>o.isMesh&&o.material===material);
 const grid=tiles.find(o=>o.name==='Stratified coastal escarpment / green terraces')?.geometry.attributes.position;
 if(!grid||!sun)return;
 const faces=tiles.filter(o=>o.geometry.attributes.position!==grid);
 if(!faces.length)return;
 const sky=terrainVisibility(grid,sun.position.clone().sub(sun.target.position));
 if(!sky)return;
 const a=grid.array;
 let w=1;
 while(w<grid.count&&a[3*w+2]===a[2])w++;
 function lower(q,lo,hi,start,stride){
  while(hi>lo+1){
   const k=(lo+hi)>>1;
   if(a[start+stride*k]<=q)lo=k;else hi=k;
  }
  return lo;
 }
 for(const mesh of faces){
  const p=mesh.geometry.attributes.position;
  const light=new Uint8Array(2*p.count);
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i);
   const u=lower(x,0,w-1,0,3),v=lower(z,0,grid.count/w-1,2,3*w);
   const k=u+v*w;
   const fx=Math.min(1,Math.max(0,(x-a[k*3])/(a[k*3+3]-a[k*3])));
   const fz=Math.min(1,Math.max(0,(z-a[k*3+2])/(a[(k+w)*3+2]-a[k*3+2])));
   for(let c=0;c<2;c++){
    const q=k*2+c;
    const left=sky[q]+(sky[q+2]-sky[q])*fx;
    const right=sky[q+2*w]+(sky[q+2*w+2]-sky[q+2*w])*fx;
    light[2*i+c]=Math.round(left+(right-left)*fz);
   }
  }
  mesh.geometry.setAttribute('ridgeLight',new T.BufferAttribute(light,2,true));
  mesh.userData.overhang=true;
 }
}
export function buildGinestreReturnGroves(T,group,bed,distance,options){
 resampleFoceShoreline(group,bed);
 const accept=(x,z,pad)=>tourSiteClear(x,z,pad)&&options.accept(x,z,pad);
 const properties=ginestreTour.filter(p=>options.grand||p.shared).flatMap(p=>p.houses);
 const bareRock=(x,z,pad)=>options.accept(x,z,pad)&&
  !properties.some(([a,b,w,d])=>Math.abs(x-a)<w*.68+pad&&Math.abs(z-b)<d*.68+pad);
 return Promise.all([buildGroves(T,group,bed,distance,{...options,accept}),buildGinestreTour(T,group,{...options,ground:bed}),
  mountGinestreCuttings(T,group,bed,distance,{...options,accept:bareRock})
   .catch(error=>console.warn('Ligurian outcrops',error))
   .then(()=>seatGinestreHorizon(T,group,options.groundMat))]);
}

export {weatherGinestreCapes,composeGinestreCoast} from './ginestre-cape-weathering.mjs';
export {cornicheRunoff} from './ginestre-runoff.mjs';
export {extendGinestreRange,serraValley} from './ginestre-topography.mjs';
export {makeGinestreReefs} from './ginestre-reef.mjs';
export {makeGinestreHamlet,makeGinestreFieldHomes,isGinestreHamletFootprint} from './ginestre-hamlet.mjs';
export {dressGinestreCrowns} from './ginestre-crowns.mjs';
export {ginestreErosion,ginestreGullySoils,ginestreTerraceSafe,recoverGinestreBanks,seatGinestreScarp} from './ginestre-hillside.mjs';
export {paintUplandCover,buildGinestreDistantWoods,weatherGinestreDivide} from './ginestre-uplands.mjs';
export {buildGinestreLighthouse} from './ginestre-lighthouse.mjs';
export {ginestreRoadcuts} from './ginestre-roadcuts.mjs';
export {ginestreVines} from './ginestre-vines.mjs';
export {ginestreFlysch,paintGinestreFlysch,buildGinestreCutFaces} from './ginestre-flysch.mjs';
export {paintGinestreReturnGroves} from './ginestre-return-groves.mjs';
export {buildGinestreContourFarms} from './ginestre-contour-farms.mjs';
export {mountGinestreNorthFields,paintGinestreNorthFields,planGinestreNorthFields,shapeGinestreNorthFields} from './ginestre-north-fields.mjs';
export {seatGinestreCapeLedges,seatGinestreRoadLedges} from './ginestre-cape-ledges.mjs';
export {paintGinestreGrandCape,plantGinestreGrandCape} from './ginestre-grand-cape.mjs';
export {ginestreInlandRelief,paintGinestreInland,finishGinestreInlandMaterial,dressGinestreInland,seatGinestreInlandVerge} from './ginestre-inland.mjs';

export {ginestreValleyRise} from './ginestre-fondovalle.mjs';
export {shapePonente} from './ginestre-ponente-plan.mjs';
