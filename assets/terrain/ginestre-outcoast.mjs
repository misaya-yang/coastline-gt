// Only requested for the Ligurian coast. The shelf, houses and verge all
// sample the triangulated terrain, including where the lane adjoins a turn.
import {surveyedGinestreUplands as survey} from './ginestre-uplands.mjs';
import {buildGinestreReturnGroves as buildGroves} from './ginestre-return-groves.mjs';
import {gradeGinestreTour,tourSiteClear} from './ginestre-tour-plan.mjs';
import {buildGinestreTour} from './ginestre-tour-mesh.mjs';
import {mountGinestreCuttings} from './ginestre-cuttings.mjs';
import {gradeFoceInlet,resampleFoceShoreline} from './ginestre-foce.mjs';

export function surveyedGinestreUplands(x,z,height,d){
 const terrain=gradeGinestreTour(x,z,survey(x,z,height,d),d,7,true);
 return gradeFoceInlet(x,z,terrain,d,7);
}
export function buildGinestreReturnGroves(T,group,bed,distance,options){
 resampleFoceShoreline(group,bed);
 const accept=(x,z,pad)=>tourSiteClear(x,z,pad)&&options.accept(x,z,pad);
 return Promise.all([buildGroves(T,group,bed,distance,{...options,accept}),buildGinestreTour(T,group,{...options,ground:bed}),
  mountGinestreCuttings(T,group,bed,distance,options).catch(error=>console.warn('Ligurian outcrops',error))]);
}

export {weatherGinestreCapes,composeGinestreCoast} from './ginestre-cape-weathering.mjs';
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
