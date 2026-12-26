// The western chute of the east descent is a shoulder cut in original
// volcanic terrain. Grade its toe and ledges before building the terrain mesh.
import {reachGround} from './haruna-reach-plan.mjs';
import {shapeHarunaWestReturn} from './haruna-geology/west-return.mjs';
import {shapeHarunaStrata} from './haruna-geology/strata-plan.mjs';
import {harunaRavineRelief} from './haruna-geology/ravines.mjs';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const bell=(distance,width)=>Math.exp(-((distance/width)**2));

// Survey scale and the existing track bench set the lengths of the
// andesite ribs. Each group has an intact cap, an eroded drainage finger
// and a softer apron cut into the toe below it. Coordinates are in metres.
const volcanicSpurs=[
 [-182,326,91,29,-.12,7.0,.6],[-64,242,69,19,.08,4.6,1.9],
 [167,287,42,31,-.62,6.6,3.1],[-190,188,33,35,1.03,6.0,5.7],
 [181,123,39,27,-1.02,7.3,4.1],[-195,43,39,27,.99,5.8,3.7],
 [184,1,37,33,-.92,6.8,.8],[-50,-158,66,36,.28,5.8,1.5],
 [194,-236,108,52,-.31,6.4,3.7],[165,-322,76,29,.63,5.1,1.4],
 [209,-316,46,24,.15,7.1,2.9],[269,-313,36,26,.58,6.3,4.2],
 [393,129,52,67,.14,7.8,5.3],[168,426,75,32,-.08,5.8,5.4],
 [-75,437,77,27,.09,5.4,2.5],
].map(([x,z,w,h,angle,relief,phase])=>({x,z,w,h,c:Math.cos(angle),s:Math.sin(angle),relief,phase}));

function footSlope(x,z,off,elevation){
 const bank=smooth(13.5,24,off)*smooth(2.5,8.7,elevation);
 if(bank===0)return 0;
 let delta=0;
 for(const site of volcanicSpurs){
  const dx=x-site.x,dz=z-site.z;
  if(Math.abs(dx)>site.w+site.h||Math.abs(dz)>site.w+site.h)continue;
  const u=(dx*site.c+dz*site.s)/site.w,v=(-dx*site.s+dz*site.c)/site.h;
  const limit=1-smooth(.46,1,Math.hypot(u,v));
  if(!limit)continue;
  const fold=u+.22*v+.10*Math.sin(3.9*v+site.phase);
  const wash=bell(fold-.13,.122)*smooth(-.92,-.28,v)*(1-smooth(.52,.9,v));
  const split=.52*bell(fold+.41-.20*v,.14)*smooth(-.58,.29,v);
  const ribs=bell(fold+.17,.24)*(.47+.32*Math.sin(3.4*v+site.phase))+
   .52*bell(fold-.47,.21)*smooth(-.48,.48,v);
  const ledge=.19*Math.sin(11.5*v+2.4*u+site.phase)*smooth(.3,.85,Math.abs(v));
  delta+=site.relief*limit*(ribs-wash-split+ledge);
 }
 return delta*bank;
}

// Cross-sections of weathered lava at the summit, upper switchbacks,
// park approach and exposed return. Give the ridges a displaced crest,
// a narrow side drainage and a broad mantle at the base. The flow axes
// remain fixed in world space where the two road legs face one another.
const flowBanks=[
 // x, z, uphill angle, run to crest, half-width, relief, lateral fall
 [-188,302,1.38,29,31,4.3,.46],[-147,303,1.67,28,35,6.5,-.26],
 [-110,300,1.32,33,25,7.1,.39],[-68,298,1.63,35,42,5.8,.13],
 [123,231,1.24,28,32,6.5,-.35],[73,230,1.74,24,39,4.7,.38],
 [-56,116,-1.23,24,28,5.4,.19],[-17,117,-1.82,26,32,4.3,-.41],
 [29,116,-1.51,22,34,6.2,.31],[90,111,-1.42,31,34,4.0,.27],
 [30,-21,-1.10,21,29,5.7,.17],[85,-27,-1.49,27,44,4.7,-.43],
 [255,-255,2.15,46,38,7.3,-.28],[279,-231,2.64,34,29,5.6,.53],
 [309,-206,2.22,42,38,8.2,-.33],[317,-162,2.91,55,34,8.1,.26],
 [383,183,.62,27,26,5.6,-.43],[367,206,.33,35,27,6.6,.36],
 [358,239,.16,36,26,6.3,-.21],
].map(([x,z,a,length,width,relief,shear])=>({x,z,c:Math.cos(a),s:Math.sin(a),length,width,relief,shear}));

export function harunaFlowProfile(x,z,off,rise){
 if(off<13.9||off>84||rise<=2.4)return 0;
 let shape=0;
 for(const f of flowBanks){
  const dx=x-f.x,dz=z-f.z;
  if(Math.abs(dx)>1.34*f.length+f.width||Math.abs(dz)>1.34*f.length+f.width)continue;
  const t=(dx*f.c+dz*f.s)/f.length;
  if(t<-.16||t>1.32)continue;
  const across=(-dx*f.s+dz*f.c)/f.width;
  const w=across+f.shear*t*t-.16*t;
  if(Math.abs(w)>1.15)continue;
  const front=smooth(-.16,.42,t)*(1-smooth(.71,1.32,t))*(1-smooth(.77,1.15,Math.abs(w)));
  const slot=bell(w-.21,.169+.12*t);
  const intact=bell(w+.27,.35)*(.51+.57*smooth(.18,.46,t));
  const colluvium=bell(t-.22+.17*w,.23)*bell(w-.47,.53);
  shape+=f.relief*front*(intact+.34*colluvium-.81*slot-.41*bell(w+.71,.18));
 }
 return smooth(13.9,20.8,off)*(1-smooth(63,84,off))*smooth(2.4,9.8,rise)*shape;
}

function shopBench(x,z,off,shoulder,height){
 // Bench the house site into the lower flank. A terrace with a ground-level
 // entrance gives the building a practical place on the road rather than
 // balancing it on the uncut gully slope.
 const dz=z+.055*(x+237);
 const envelope=(1-smooth(11,28,Math.abs(x+237)))*
  smooth(246,258,dz)*(1-smooth(273,281,dz))*smooth(6.6,10.9,off);
 const shelf=shoulder+1.66+.10*smooth(253,265,dz);
 return height-envelope*Math.max(0,height-shelf);
}

function headwallWeathering(x,z,off,heightAboveShoulder){
 // Keep the two road legs and the apron untouched. The upper face rolls back
 // across a broad debris chute, leaving separate ribs on either side of it.
 const envelope=smooth(298,317,x)*(1-smooth(344,359,x))*
  smooth(275,291,z)*(1-smooth(324,347,z))*smooth(17.8,25.8,off)*
  smooth(6,18,heightAboveShoulder);
 if(envelope===0)return 0;
 // The drainage axes follow the fall line, bending where they cross intact rock.
 const cross=z+.26*(x-331)+.004*(x-331)**2;
 const mainChute=bell(cross-309,11)*(13.5+6.8*bell(x-337,13));
 const upperSwale=bell(cross-330,8.5)*bell(x-332,15)*12.4;
 const buttress=bell(cross-296,7)*bell(x-329,13)*3.4;
 return envelope*(buttress-mainChute-upperSwale);
}

// Tributary axes cross the high road at different angles. Each entry gives
// the station, bank, channel head in XZ, uphill bearing, half width and bend.
// Both the cut itself and the habitat below it use this local frame.
const tributaries=[
 [2020,1,-25,-43,1.71,25,-.26],[2096,-1,-82,-119,-1.17,18,.27],
 [2270,-1,-30,-163,1.23,29,.34],[2416,-1,107,-221,1.12,22,-.52],
 [2481,1,146,-300,-1.88,20,.17],[2576,1,253,-311,-1.39,32,-.22],
 [2793,1,382,-113,.48,20,.38],[2929,-1,321,14,2.47,23,-.36],
 [3041,1,430,89,.04,37,.41],[3080,-1,364,116,-2.81,22,-.25],
 [3448,-1,248,352,-1.43,30,.34],[3501,1,190,404,1.63,19,.53],
 [3580,-1,108,354,-1.76,28,-.33],[3651,1,50,427,1.37,21,.25],
 [3718,1,-22,434,1.57,32,-.39],[3838,1,-149,411,1.87,21,.38],
 [3889,-1,-197,351,-1.81,26,-.29],[3974,1,-281,412,1.82,34,.54],
 [3995,-1,-282,349,-1.19,24,.31],
].map(([station,side,x,z,angle,width,turn])=>({station,side,x,z,width,turn,c:Math.cos(angle),s:Math.sin(angle)}));
const channelAxis=(a,d)=>a.turn*(d+7)+.004*d*d*a.side;

export function valleyCut(x,z,off,relief){
 if(off<=10.5||off>=88||relief<1)return 0;
 let incision=0;
 for(const a of tributaries){
  const dx=x-a.x,dz=z-a.z;
  if(Math.abs(dx)>90||Math.abs(dz)>90)continue;
  const u=dx*a.c+dz*a.s;
  if(u<=-16||u>=66)continue;
  const v=dz*a.c-dx*a.s-channelAxis(a,u);
  const section=v/(a.width*(1-.005*u));
  if(Math.abs(section)>1.45)continue;
  // The ravine widens into a short fan at the base. Leave a rock rib where
  // the smaller channel joins the main one, and feather into uncut ground.
  const main=1-smooth(.07,1.20,Math.abs(section));
  const branch=bell(section-.61*a.side+.018*u,.16)*smooth(0,18,u);
  const rib=bell(section-.45*a.side+.009*u,.135);
  const margin=smooth(-16,-6,u)*(1-smooth(26,66,u))*(1-smooth(1,1.45,Math.abs(section)));
  const depth=Math.max(0,off-10.5);
  const fan=.28*depth+.010*depth*depth+.74*bell(depth-6,3);
  const shear=Math.max(0,relief-fan)*Math.min(.96,.90*main+.25*branch-.26*rib);
  incision=Math.max(incision,margin*shear);
 }
 return -incision*smooth(10.5,15,off)*(1-smooth(64,88,off))*smooth(1,5,relief);
}

// The road bed originally rejoined the whole mountain at a constant 35 m,
// even where the ridge was 60 m above the car. Carry the scree slope further
// back on the long return. The reinforced cut and hairpins have their own
// profiles. Grading stops before the surveyed outer surface takes over.
function returnSlope(x,z,off,relief){
 if(off<9||off>94||relief<1)return relief;
 const north=smooth(315,361,z)*(1-smooth(207,281,x));
 const farBend=(1-smooth(-304,-253,x))*smooth(287,329,z);
 const east=smooth(291,351,x)*(1-smooth(130,180,z));
 const valley=1-smooth(-107,-42,z);
 const weight=Math.max(north,farBend,east,valley)*smooth(9,16,off)*(1-smooth(51,94,off));
 if(!weight)return relief;
 const run=off-9;
 const scarp=.5+.5*Math.sin(x*.074+z*.058+.64*Math.sin(z*.121-.045*x));
 const mantle=run*(.38+.0039*run+.22*scarp);
 const ledge=smooth(9,17,run)*(1-smooth(18,33,run));
 const over=relief-mantle-ledge*(1.2+scarp*3.9);
 return relief-Math.max(0,over)*weight;
}

function eastBench(x,z,off,shoulder,height){
 // The upper road previously followed the inner side of a near-circular cut.
 // Set the crest back across two offset drainage hollows, retaining the surveyed
 // ridge beyond the bench. Reserve 18 m for the road and its triangular apron.
 const envelope=smooth(336,350,x)*(1-smooth(400,448,x))*
  smooth(319,346,z)*(1-smooth(401,447,z))*smooth(11.85,15.5,off)*
  (1-smooth(57,94,off));
 if(envelope===0)return height;
 const depth=Math.max(0,off-9.8),flank=z+.58*x;
 const gutters=.58*bell(flank-570,7.8)+.85*bell(flank-593,11.5);
 const ledge=smooth(5.6,10.7,depth)*(1-smooth(16,25,depth))*(1.75+.89*Math.cos(.149*flank));
 const ramp=shoulder+depth*(.49+.0039*depth)+ledge-gutters*smooth(3.5,15,depth)*4.1;
 return height-envelope*Math.max(0,height-ramp);
}

export function harunaWeatheredCut(x,z,d,width,shoulder,rockTop,original){
 const area=smooth(249,290,x)*(1-smooth(407,455,x))*smooth(164,210,z)*(1-smooth(308,359,z));
 const off=d-width;
 original=shoulder+returnSlope(x,z,off,original-shoulder);
 original+=footSlope(x,z,off,original-shoulder);
 original+=valleyCut(x,z,off,original-shoulder);
 original+=harunaFlowProfile(x,z,off,original-shoulder);

 original=shapeHarunaWestReturn(x,z,off,shoulder,rockTop,original);
 if(x< -207&&x> -266&&z>242&&z<284)return shopBench(x,z,off,shoulder,original);
 const ravines=harunaRavineRelief(x,z,d);
 if(area===0||off<=7.8||off>=70||rockTop<shoulder+8){
  // Cut the public apron into the final eroded landform. The previous
  // order added the gully back over the windows and the parking spaces.
  const slope=shapeHarunaStrata(x,z,off,shoulder,eastBench(x,z,off,shoulder,original))+ravines;
  return reachGround(x,z,off,slope);
 }
 const weather=smooth(7.8,13.8,off)*(1-smooth(51,70,off))*area;
 const joints=.67*Math.sin(.083*x+.044*z+.81*Math.sin(z*.074))+.33*Math.sin(.164*z-.088*x);
 const crest=38.8+5.6*joints+5.0*smooth(24,72,rockTop-shoulder);
 const grade=smooth(10.8,crest,off);
 // Low colluvium grades into a series of irregular bedrock ledges. The
 // flutes broadly follow the fall line and disappear under the adjoining soil.
 const run=.102*z-.054*x+.44*Math.sin(off*.15);
 const jointGrooves=(.64*Math.sin(run)+.36*Math.sin(run*2.21+.14*z))*Math.sin(Math.PI*grade);
 const benches=Math.sin(grade*8.7+1.5*joints)*Math.sin(Math.PI*grade)**1.4;
 const gullyAxis=z-263+.39*(x-315)+3.2*Math.sin(x*.091);
 const gully=4.9*Math.exp(-Math.pow(gullyAxis/15,2))*smooth(15,24,off)*(1-smooth(36,62,off));
 // The near west-facing headwall has offset benches where the frame ends and
 // an unreinforced talus scar. Ease the higher face to the original skyline.
 const browMask=smooth(283,303,x)*(1-smooth(329,344,x))*smooth(218,231,z)*(1-smooth(294,323,z));
 const browFall=smooth(17,24,off)*(1-smooth(41,58,off));
 const shear=z+.55*(x-315);
 const ledges=browMask*browFall*(
  3.2*Math.exp(-Math.pow((shear-245)/7.8,2))-
  5.3*Math.exp(-Math.pow((shear-273)/8.8,2))
 );
 const face=shoulder+(rockTop-shoulder)*grade+jointGrooves*2.65+benches*1.95-gully+ledges;
 const height=original+(face-original)*weather;
 const newGrade=eastBench(x,z,off,shoulder,height+headwallWeathering(x,z,off,height-shoulder));
 return shapeHarunaStrata(x,z,off,shoulder,newGrade)+ravines;
}

const bendSeed=766313;
export function harunaFootRows(track,surface,datum,low=false) {
 const rows=[];
 let seed=bendSeed;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let station=3162;station<=3404;station+=19){
  for(const side of [-1,1]){
   // Broad tongues of wet scree alternate with bracken around the same
   // drainage features. Protect the lane, drainage channel and guardrail.
   const p=track.sample(station+6*(random()-.5)),offset=side*(track.width+6.7+5.5*random());
   const x0=p.x+Math.cos(p.yaw)*offset,z0=p.z-Math.sin(p.yaw)*offset;
   for(let j=0;j<8;j++){
    const a=2.399*j+random()*.48,rad=.4+2.6*random();
    const x=x0+Math.cos(a)*rad,z=z0+Math.sin(a)*rad;
    const size=j<3?.39+1.17*random():.27+.38*random(),clearance=datum.near(x,z).d;
    if(clearance<track.width+4.1+size*.61)continue;
    const dx=surface(x+.6,z)-surface(x-.6,z),dz=surface(x,z+.6)-surface(x,z-.6);
    const slope=Math.hypot(dx,dz)/1.2;
    if(slope>(j<3?1.28:.93))continue;
    const y=surface(x,z)-(j<3?.15+.21*size*slope:.030);
    rows.push({station,x,y,z,size,dx,dz,bearing:random()*Math.PI*2,form:j<3?(station+j)%2:2});
   }
  }
 }
 // Mossy boulders mark the breaks in gradient. Bracken colonises the wet
 // edges of the fan. Keep the incised centre and the road shoulder open.
 for(const a of tributaries){
  for(let j=0;j<53;j++){
   const u=-14+random()**1.63*27;
   const rock=j%3!==0,side=j%2?1:-1;
   const v=channelAxis(a,u)+side*a.width*(rock?.08+.39*random():.32+.37*random());
   const x=a.x+u*a.c-v*a.s,z=a.z+u*a.s+v*a.c;
   const size=rock?.42+(u+21)*.12*random()**1.6:.36+.61*random();
   const bearing=Math.atan2(a.c,a.s)+.94*(random()-.5);
   if(low&&j%3===1)continue;
   if(datum.near(x,z).d<track.width+5.1+.7*size)continue;
   const dx=surface(x+.6,z)-surface(x-.6,z),dz=surface(x,z+.6)-surface(x,z-.6);
   const slope=Math.hypot(dx,dz)/1.2;
   if(slope>(rock?1.31:.63))continue;
   const y=surface(x,z)-(rock?(.21+.18*slope)*size:.044);
   rows.push({station:a.station,x,y,z,size,dx,dz,bearing,form:rock?j%2:2});
  }
 }
 // A wash runs downhill from each source. Exposed blocks lodge in the
 // throat, smaller plants take root at the sheltered margins. Keep both
 // quality levels on the same survey, thinning only after sampling.
 for(let s=19;s<track.length;s+=16+random()*23){
  const p=track.sample(s);
  const side=random()<.5?-1:1, offset=side*(track.width+9+random()*9);
  const x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
  const gx=surface(x+2,z)-surface(x-2,z),gz=surface(x,z+2)-surface(x,z-2);
  const rise=Math.hypot(gx,gz);
  if(rise<.31||rise>5.5)continue;
  const nx=gx/rise,nz=gz/rise;
  const span=2.8+random()*4.9, drift=random()*.4-.2;
  for(let j=0;j<21;j++){
   const u=span*(random()*1.6-.96), radius=1.3+.35*(span-u);
   const v=radius*(random()*2-1)+u*drift;
   const stone=j===0||Math.abs(v)<radius*.29;
   const size=stone?(j===0?1.54+random()*1.12:.32+random()**2*1.14):.32+random()*.69;
   const bearing=Math.atan2(nx,nz)+(random()-.5)*(stone?1.87:6.28);
   if(low&&j%3!==0)continue;
   const a=x+nx*u-nz*v,b=z+nz*u+nx*v;
   if(datum.near(a,b).d<track.width+5.1+.7*size)continue;
   const dx=surface(a+.6,b)-surface(a-.6,b),dz=surface(a,b+.6)-surface(a,b-.6);
   const slope=Math.hypot(dx,dz)/1.2;
   if(slope>(stone?1.32:.85))continue;
   const y=surface(a,b)-(stone?size*(.16+.18*slope):.045+.029*slope);
   rows.push({station:s,x:a,y,z:b,size,dx,dz,bearing,form:stone?j%2:2});
  }
 }
 return rows;
}
