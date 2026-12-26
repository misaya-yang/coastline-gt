import {floodplainBelt} from './bayin-anabranches.mjs';
import {bayinRiverFrame} from '../track/routes.mjs';
import {bayinReturnGeology} from './bayin-return-geology.mjs';
import {bayinMeadowProfile} from './bayin-meadow.mjs';
import {bayinFootslope,terraceNoses} from './bayin-piedmont.mjs';
import {bayinGravelBend} from './bayin-gravel-bend.mjs';
import {bayinTerraceProfile} from './bayin-terraces.mjs';
import {bayinFloodReach,bayinPointBars} from './bayin-reach.mjs';

const smooth = (lo, hi, v) => {
 const t = Math.max(0, Math.min(1, (v-lo)/(hi-lo)));
 return t*t*(3-2*t);
};

// Shallow abandoned watercourses and slope-foot deposits. Widths are broad
// enough for their profiles to survive the regional terrain mesh spacing.
const swales = [
 // min Z, max Z, X at centre, slope of axis, meander width, bed width, depth
 [-299,171,-464,.079,17,11,2.3],
 [-245,48,-218,.162,18,10,1.7],
 [-103,245,-129,-.180,20,13,1.8],
 [221,435,-495,-.244,16,13,2.4],
];
const fans = [
 // proximal X/Z, toe X/Z, toe width, vertical deposit
 [-617,-331,-477,-204,74,5.2],
 [-506,-573,-371,-428,118,6.4],
 [-623,413,-449,270,101,5.1],
 [438,-287,501,-77,102,7.2],
 [412,274,597,325,95,5.4],
 [376,-177,485,-95,89,5.8],
 [345,-329,473,-414,87,5.3],
];
const ravines = [
 // heads and deposits follow the existing downhill direction at each site
 [316,56,389,172,18,4.6,.29],
 [340,-206,469,-133,19,5.9,.41],
 [352,-329,454,-394,21,5.4,-.28],
];

// Smaller, split tributaries descend from different measured ridges rather
// than forming one continuous stripe around the road. Coordinates point
// from the lower erosion head to the unconfined end of the deposit.
export const bayinPiedmont = [
 [-641,267,-560,178,38,3.8,.18],
 [-594,490,-547,373,33,3.3,-.24],
 [757,-417,697,-283,51,4.4,-.29],
 [463,-551,420,-319,65,4.2,.16],
 [-229,-490,-96,-436,47,3.0,-.12],
 [135,-537,26,-406,41,2.8,.27],
 // The inside and far side of the return bend are visible from below.
 // Follow the measured fall line from the grassy crest down to the fan.
 [376,-375,339,-439,24,8.2,-.22],
 [333,-409,262,-496,32,7.2,.20],
 [119,-869,188,-649,55,12.0,-.26],
 [263,-740,225,-575,45,8.0,.29],
 [94,-812,-30,-565,53,9.0,-.17],
];

// Abandoned channels are separate from the flowing river. These footprints
// store the water elevation and the extent over which the bed meets that datum.
export const bayinPools = [
 {x:-459,z:-119,rx:24,rz:61,c:.974,s:.226,y:18.6,scroll:true},
 {x:-178,z:41,rx:25,rz:41,c:.859,s:-.512,y:17.8},
 {x:49,z:239,rx:18,rz:25,c:.883,s:.469,y:13.85},
 {x:-288,z:-85,rx:11,rz:25,c:.935,s:-.355,y:17.25},
 {x:119,z:-526,rx:12,rz:32,c:.781,s:.625,y:28.75},
 {x:-312,z:-28,rx:16,rz:33,c:.909,s:-.416,y:18.6,braid:true},
 {x:32,z:188,rx:18,rz:37,c:.601,s:.799,y:18.6,braid:true},
 {x:-78,z:-442,rx:15,rz:36,c:.549,s:.835,y:20.4,braid:true},
];

export function bayinPoolSpan(pool,x,z){
 const dx=x-pool.x,dz=z-pool.z;
 const v=(pool.s*dx+pool.c*dz)/pool.rz;
 const across=(pool.c*dx-pool.s*dz)/pool.rx;
 if(pool.scroll){
  // The projecting shore narrows the channel. The far bank widens again
  // into a shallow lobe below a separate stand of sedges.
  const neck=smooth(-.48,-.18,v)*(1-smooth(-.06,.23,v));
  const axis=.34*Math.sin(3.1*v)-.52*v*neck;
  const width=(.83+.12*Math.sin(4*v+.6))*(1-.58*neck);
  const bank=across>axis?1.04:.81+.18*smooth(.05,.58,v);
  return Math.hypot((across-axis)/(width*bank),v);
 }
 if(pool.braid){
  // Low spindle-shaped gravel bar divides the shallower part of the pool.
  const axis=.17*Math.sin(4.4*v)+.13*Math.sin(9.2*v)*smooth(-.30,.37,v);
  const width=.72+.17*Math.cos(4.8*v)-.19*smooth(.06,.67,v);
  return Math.hypot((across-axis)/width,v);
 }
 const u=across-.35*Math.sin(v*2.1);
 return Math.hypot(u/(.82+.13*Math.cos(v*2.7)),v);
}

function bayinScrollBank(pool,x,z){
 const dx=x-pool.x,dz=z-pool.z;
 const u=(pool.c*dx-pool.s*dz)/pool.rx;
 const v=(pool.s*dx+pool.c*dz)/pool.rz;
 const upstream=Math.hypot((u-(.37+.38*(v-.23)))/.31,(v-.23)/.46);
 const downstream=Math.hypot((u+.48-.32*(v+.47))/.32,(v+.47)/.38);
 return Math.max(1-smooth(.31,1,upstream),1-smooth(.23,1,downstream));
}

export function bayinAlluvium(track,survey,reaches){
 const river = bayinRiverFrame(track);
 const belt=floodplainBelt(track);
 const protectedCamp = track.sample(.043*track.length);
 const campX = protectedCamp.x+Math.cos(protectedCamp.yaw)*38;
 const campZ = protectedCamp.z-Math.sin(protectedCamp.yaw)*38;
 const stock = track.sample(1968);
 const stockX = stock.x-Math.cos(stock.yaw)*53+4;
 const stockZ = stock.z+Math.sin(stock.yaw)*53+13;
 const local={},gravelBend={},terraces={},floodReach={},sculpt={},bar={};
 const shoreline=track.layout==='grand'&&reaches?bayinPointBars(reaches):null;
 function alluvium(x,z,base,clearance,out={}){
  const b = river.at(x,z);
  const bank = Math.abs(b.d)-b.width;
  const floodplain = 1-smooth(23,67,base);
  let swale = 0;
  let streamCut = 0;
  let fan = 0;
  let ravine = 0;
  let ravineDebris = 0;
  let piedmontDamp = 0;
  let bankErosion = 0;
  let resistantBed = 0;
  for(const [start,end,center,gradient,meander,width,depth] of swales){
   if(z<=start || z>=end)continue;
   const t = (z-start)/(end-start);
   const arc = 2*Math.PI*t;
   const dist = Math.abs(x-center-(z-(start+end)/2)*gradient-meander*(.73*Math.sin(1.49*arc)+.27*Math.sin(2.6*arc+.56)));
   const envelope = smooth(0,.16,t)*(1-smooth(.79,1,t));
   const foot = envelope*(1-smooth(width*.31,width*2.6,dist));
   swale = Math.max(swale,foot);
   streamCut = Math.max(streamCut,depth*envelope*(1-smooth(width*.21,width*1.38,dist)));
  }
  for(const [x0,z0,x1,z1,width,depth] of fans){
   const ux=x1-x0,uz=z1-z0,len=Math.hypot(ux,uz);
   const t=((x-x0)*ux+(z-z0)*uz)/(len*len);
   if(t<=0||t>=1.18)continue;
   const d=Math.abs((x-x0)*uz-(z-z0)*ux)/len;
   const spread=width*(.21+.79*smooth(0,1,t));
   const outline=smooth(.01,.29,t)*(1-smooth(.67,1.15,t));
   fan=Math.max(fan,depth*outline*(1-smooth(spread*.04,spread,d)));
  }
  for(const [x0,z0,x1,z1,width,depth,skew] of ravines){
   const ux=x1-x0,uz=z1-z0,len=Math.hypot(ux,uz);
   const t=((x-x0)*ux+(z-z0)*uz)/(len*len);
   if(t<=0||t>=1.09)continue;
   const across=((x-x0)*uz-(z-z0)*ux)/len;
   const bend=across-width*skew*(Math.sin(5.8*t)+.63*Math.sin(12.1*t));
   const narrow=width*(.28+.72*smooth(.15,1,t));
   const prime=1-smooth(narrow*.22,narrow,Math.abs(bend));
   const fork=1-smooth(.2,narrow*.69,Math.abs(bend-width*.97*(1-t)-2.8));
   const erosion=smooth(.02,.26,t)*(1-smooth(.73,1.02,t));
   ravine=Math.max(ravine,depth*erosion*Math.max(prime,.52*fork));
   const deposition=(1-smooth(.17*narrow,1.55*narrow,Math.abs(bend)))*smooth(.60,.86,t)*(1-smooth(.91,1.09,t));
   ravineDebris=Math.max(ravineDebris,depth*.43*deposition);
  }
  for(const [x0,z0,x1,z1,width,depth,bend] of bayinPiedmont){
   if(x<Math.min(x0,x1)-width||x>Math.max(x0,x1)+width||
      z<Math.min(z0,z1)-width||z>Math.max(z0,z1)+width)continue;
   const dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz);
   const t=((x-x0)*dx+(z-z0)*dz)/(length*length);
   if(t<0||t>1.16)continue;
   const cross=((x-x0)*dz-(z-z0)*dx)/length;
   const envelope=smooth(.03,.26,t)*(1-smooth(.78,1.16,t));
   const drift=width*bend*(Math.sin(5.1*t)+.26*Math.sin(13.3*t));
   const spread=width*(.12+.76*smooth(.17,1.05,t));
   const trunk=1-smooth(.09*spread,.55*spread,Math.abs(cross-drift));
   const split=smooth(.34,.67,t)*(1-smooth(.89,1.16,t));
   const branch=split*(1-smooth(2.1,9.8,Math.abs(cross-drift-spread*.57)));
   const flow=Math.max(trunk,.63*branch);
   const ridge=(1-smooth(spread*.46,spread,Math.abs(cross-drift)))*envelope;
   const deposition=smooth(.31,.69,t)*(1-smooth(.83,1.16,t));
   const channelHeight=depth*.69*flow*envelope*(1-.70*deposition);
   ravine=Math.max(ravine,channelHeight);
   ravineDebris=Math.max(ravineDebris,depth*.66*ridge*deposition*(1-.72*flow));
   piedmontDamp=Math.max(piedmontDamp,flow*envelope*.63);
   bankErosion=Math.max(bankErosion,flow*envelope*(1-.58*deposition)*smooth(1.1,6.5,channelHeight));
   // Retain irregular, harder ribs on the uphill sides of the two
   // principal cuts. Their dip agrees with the visible stone beds.
   const strike=base-.091*x+.062*z;
   const ledge=smooth(.48,.90,.53+.30*Math.sin(strike*.69)+.21*Math.sin(strike*1.27+.015*z));
   const shoulder=ridge*(1-flow)*smooth(37,55,base)*smooth(.05,.47,envelope)*
    (1-smooth(.53,.89,t));
   resistantBed=Math.max(resistantBed,depth*.27*shoulder*ledge);
  }
  const nearRoad=smooth(track.width+17,track.width+51,clearance);
  const outsideCamp=smooth(27,47,Math.hypot(x-campX,z-campZ));
  const riverRun=1-smooth(566,706,Math.abs(b.u));
  const outsideRiver=1-riverRun*(1-smooth(5,22,bank));
  // Do not create a false puddle immediately around the built-up crossing.
  const oldChannels=swale*floodplain*outsideRiver*outsideCamp*
    smooth(track.width+4,track.width+24,clearance);
  const wetBank=riverRun*smooth(-1,5,bank)*(1-smooth(18,45,bank))*
    (1-smooth(3.5,13,base-b.wy));
  let basinDelta=0,basinMarsh=0,bankMargin=1,biology=0,wetSilt=0;
  let spill=-Infinity;
  for(const pool of bayinPools){
   const span=bayinPoolSpan(pool,x,z);
   bankMargin=Math.min(bankMargin,smooth(1.04,1.48,span));
   // On the inner route the sloping floodplain formerly fell out from
   // under a few pond rims. Close the downstream bank across the same
   // triangles used by both the grass roots and the depth measurement.
   if(track.layout==='classic'&&span>.58&&span<1.49){
    const rim=smooth(.58,.92,span)*(1-smooth(1.08,1.49,span));
    spill=Math.max(spill,pool.y+.66-4.1*(1-rim));
   }
   if(span>=1.33)continue;
   const scroll=pool.scroll?bayinScrollBank(pool,x,z):0;
   let island=0;
   if(pool.braid){
    const dx=x-pool.x,dz=z-pool.z,u=(pool.c*dx-pool.s*dz)/pool.rx;
    const v=(pool.s*dx+pool.c*dz)/pool.rz;
    island=1-smooth(.28,.97,Math.hypot((u+.20-v*.19)/.34,(v-.44)/.42));
   }
   const grade=Math.max(1-smooth(.42,1.31,span),scroll)*nearRoad*outsideRiver*outsideCamp;
   // Wet sediments rise smoothly through shore level, so the visible shore
   // is the intersection of the sculpted bed and a horizontal water plane.
   const gradeHeight=pool.y-1.3+2.7*smooth(.29,1.03,span)+2.2*scroll+1.4*island;
   basinDelta+=grade*Math.max(-7,Math.min(2.5,gradeHeight-base));
   basinMarsh=Math.max(basinMarsh,(1-smooth(.67,1.29,span))*nearRoad);
   if(pool.scroll||pool.braid){
    const damp=Math.max(smooth(.47,.70,span)*(1-smooth(.89,1.23,span)),scroll*.83);
    const thicket=.49+.51*smooth(-.23,.61,Math.sin(.17*x+.13*z)+.43*Math.cos(.38*z));
    wetSilt=Math.max(wetSilt,damp*(.86-.38*thicket)*nearRoad);
    biology=Math.max(biology,damp*thicket*smooth(pool.y+.028,pool.y+.37,base)*nearRoad);
   }
  }
  const approachMargin=smooth(track.width+31,track.width+57,clearance);
  bayinReturnGeology(x,z,out,survey,local,approachMargin);
  const allowed=nearRoad*outsideRiver*outsideCamp;
  // A triangle can reach farther than the projected verge point. Keep the
  // whole contact apron outside these new cuts, including diagonal cells.
  const fanMargin=smooth(track.width+24,track.width+53,clearance);
  bayinFootslope(x,z,base,fanMargin*outsideRiver*outsideCamp*bankMargin,out,track.layout==='grand');
  bayinMeadowProfile(x,z,base,smooth(track.width+31,track.width+63,clearance),
   outsideRiver*outsideCamp*bankMargin,out);
  out.meadowSilt=Math.max(out.meadowSilt,wetSilt);
  out.meadowReeds=Math.max(out.meadowReeds,biology);
  const grade=1-smooth(1.0,4.6,out.returnCut);
  const localDebris=Math.max(ravineDebris*grade,out.returnDeposit);
  const localCut=Math.max(ravine,out.returnCut);
  out.delta=(fan*grade+localDebris+resistantBed*grade-localCut-streamCut*floodplain+out.returnGrade)*allowed+
   basinDelta+out.meadowHeight+out.footslopeHeight+(track.layout==='grand'?terraceNoses(x,z,clearance)*outsideRiver*outsideCamp:0);
  out.damp=Math.min(1,.77*oldChannels+.94*wetBank+.64*basinMarsh+.085*ravine+.54*piedmontDamp+.63*out.footslopeSeep);
  out.sediment=Math.min(1,Math.max((fan*grade+localDebris)/7.2,out.returnFines*.96*allowed,out.meadowGravel,out.footslopeDebris));
  out.riparian=Math.max(wetBank,.81*basinMarsh);
  out.incision=Math.max(Math.max(bankErosion,out.returnFace)*allowed,out.footslopeFace);
  out.terraceSod=out.terraceSeep=0;
  if(track.layout==='grand'){
   const bend=bayinGravelBend(x,z,smooth(track.width+23,track.width+42,clearance)*outsideRiver,gravelBend);
   out.delta+=bend.delta;
   out.damp=Math.max(out.damp,bend.seep);
   out.sediment=Math.max(out.sediment,bend.gravel);
   out.incision=Math.max(out.incision,bend.shale);
   out.meadowCover=Math.max(out.meadowCover,bend.sod);
   out.meadowMud=Math.max(out.meadowMud,bend.seep*.73);
   const terraceMargin=smooth(track.width+13.8,track.width+28,clearance)*outsideCamp*outsideRiver*bankMargin;
   const terrace=bayinTerraceProfile(x,z,terraceMargin,terraces);
   out.delta+=terrace.delta;
   out.terraceSod=terrace.sod;
   out.terraceSeep=terrace.seep;
   out.damp=Math.max(out.damp,terrace.seep);
   out.sediment=Math.max(out.sediment,terrace.gravel);
   out.incision=Math.max(out.incision,terrace.cut);
   out.meadowCover=Math.max(out.meadowCover,terrace.sod);
   out.meadowMud=Math.max(out.meadowMud,terrace.wetLoam);
   out.meadowSilt=Math.max(out.meadowSilt,.68*terrace.gravel+.31*terrace.seep);
   out.meadowReeds=Math.max(out.meadowReeds,.79*terrace.sod*terrace.seep);
   const stockMargin=smooth(14,33,Math.hypot(x-stockX,z-stockZ));
   const broadMargin=smooth(track.width+14,track.width+32,clearance)*outsideCamp*outsideRiver*stockMargin;
   const reach=bayinFloodReach(x,z,base+out.delta,broadMargin,floodReach);
   out.delta+=reach.delta;
   out.damp=Math.max(out.damp,reach.mire);
   out.sediment=Math.max(out.sediment,reach.gravel);
   out.incision=Math.max(out.incision,reach.cut);
   out.meadowCover=Math.max(out.meadowCover,reach.turf,.71*reach.mire);
   out.meadowMud=Math.max(out.meadowMud,.82*reach.bed);
   out.meadowSilt=Math.max(out.meadowSilt,reach.silt);
   out.meadowReeds=Math.max(out.meadowReeds,.63*reach.mire*(1-reach.bed));
   // The shallow opening outlets extend beyond the built verge. The main
   // river, camp and graded contact apron keep their own elevations.
   const opening=smooth(-545,-514,x)*(1-smooth(-152,-94,x))*
    smooth(248,283,z)*(1-smooth(570,609,z));
   const eastMeadow=smooth(149,247,x)*(1-smooth(1077,1127,x))*
    smooth(146,215,z)*(1-smooth(691,763,z));
   const vergeInfluence=Math.max(opening*smooth(track.width+7,track.width+23,clearance),
    eastMeadow*smooth(track.width+13,track.width+28,clearance));
   const sculptMargin=Math.max(broadMargin,vergeInfluence*outsideCamp*outsideRiver*stockMargin);
   if(reaches&&sculptMargin>0){
    const edited=reaches.sample(x,z,sculpt);
    out.delta+=edited.delta*sculptMargin*(1-.97*reach.bed);
    out.damp=Math.max(out.damp,.87*edited.seep*sculptMargin);
    out.sediment=Math.max(out.sediment,edited.gravel*sculptMargin);
    out.incision=Math.max(out.incision,edited.cut*sculptMargin);
    out.meadowCover=Math.max(out.meadowCover,edited.sod*sculptMargin);
    out.meadowMud=Math.max(out.meadowMud,.62*edited.seep*sculptMargin);
    out.meadowSilt=Math.max(out.meadowSilt,.74*edited.gravel*sculptMargin);
    out.meadowReeds=Math.max(out.meadowReeds,.77*edited.seep*edited.sod*sculptMargin);
    if(broadMargin&&bankMargin&&base<51){
     const margin=broadMargin*bankMargin*(1-smooth(39,51,base));
     shoreline(x,z,bar);
     out.delta+=margin*bar.lift;
     out.meadowSilt=Math.max(out.meadowSilt,bar.silt*margin);
     out.meadowCover=Math.max(out.meadowCover,bar.turf*margin);
     out.meadowReeds=Math.max(out.meadowReeds,bar.turf*margin);
     out.riparian=Math.max(out.riparian,bar.seep*margin);
    }
   }
  }
  // Entire coarse triangles, including the outer apron, must keep their
  // original grade. Leave room for the diagonal of a low-detail cell.
  const buffer=smooth(track.width+24,track.width+39,clearance)*outsideRiver*outsideCamp*bankMargin;
  belt.grade(x,z,base+out.delta,buffer,out);
  if(spill>base+out.delta){
   const lip=smooth(track.width+24,track.width+32,clearance)*outsideRiver*outsideCamp;
   out.delta+=Math.min(3.85,spill-base-out.delta)*lip;
  }
  return out;
 }
 alluvium.belt=belt.lines;
 alluvium.reaches=reaches;
 alluvium.shoreline=shoreline;
 return alluvium;
}
