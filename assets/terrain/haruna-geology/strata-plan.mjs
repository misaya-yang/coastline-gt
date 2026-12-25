import {harunaRunoffDepth} from './runoff.mjs';
import {harunaWatershedGrade} from './watershed-plan.mjs';

// World-space landforms between the existing structures and valley terraces.
// The rows follow the surveyed cuts, from the summit down through the
// switchbacks and back up to the reinforced eastern approach.
export const harunaStrata = [
  { id:'summit',     x:-157, z:321, along: .14, width:72, depth:26, rise:2.5, erosion:3.8 },
  { id:'upper-wood', x:  34, z:240, along:-.13, width:82, depth:31, rise:3.5, erosion:6.1 },
  { id:'upper-rib',  x:  43, z:177, along: .17, width:72, depth:25, rise:3.1, erosion:4.1 },
  { id:'middle',     x:  37, z:158, along: .08, width:51, depth:23, rise:3.4, erosion:5.5 },
  { id:'switchback', x:-187, z: 13, along:1.66, width:54, depth:21, rise:2.6, erosion:4.1 },
  { id:'lower-wood', x: 139, z:  9, along:-.06, width:60, depth:30, rise:2.2, erosion:4.6 },
  { id:'lower-rib',  x: 297, z:-54, along:1.38, width:82, depth:28, rise:4.1, erosion:6.5 },
  { id:'east-rise',  x: 434, z:117, along:1.13, width:91, depth:39, rise:4.6, erosion:7.1 },
  { id:'east-ravine',x: 324, z:174, along:2.27, width:74, depth:29, rise:4.2, erosion:7.0 },
  { id:'long-hairpin',x: -93, z:102, along:-.11, width:94, depth:27, rise:3.4, erosion:5.2 },
  { id:'return-hairpin',x: -74, z: 36, along: .10, width:84, depth:16.5, rise:3.3, erosion:5.1 },
].map((site,seed)=>({
  ...site,seed,alongCos:Math.cos(site.along),alongSin:Math.sin(site.along),
  apron:[.74,.92,.39,.74,.65,.86,.68,.62,.43,.89,.70][seed],
}));

const smooth=(a,b,v)=>{
  const q=Math.min(1,Math.max(0,(v-a)/(b-a)));
  return q*q*(3-2*q);
};
const bell=(x,r)=>Math.exp(-((x/r)**2));

// Incision before meshing puts the exposed surfaces, soil pockets and
// drainage channels in the main slope rather than on a second terrain skin.
export function shapeHarunaStrata(x,z,offset,shoulder,height) {
  const relief=height-shoulder;
  if (offset<=20 || offset>=117 || relief<=3.5) return harunaWatershedGrade(x,z,offset,height);
  const outside=smooth(20,30,offset)*(1-smooth(81,117,offset));
  const altitude=smooth(3.5,12,relief);
  let delta=0;
  for (const site of harunaStrata) {
    const dx=x-site.x,dz=z-site.z;
    if (Math.abs(dx)>site.width+22 || Math.abs(dz)>site.width+22) continue;
    const u=(dx*site.alongCos+dz*site.alongSin)/site.width;
    const v=(dz*site.alongCos-dx*site.alongSin)/site.depth;
    const outline=1-smooth(.39,1.10,Math.hypot(u,v));
    if (!outline) continue;
    const drift=.21*v+.13*Math.sin(2.65*v+site.seed*.77);
    const stems=u+drift;
    // Two drainage fingers join at different heights. The interfluve is
    // wider at the foot of the bank and the weathered bench has a broken lip.
    const fork=bell(stems+.26,.105+.020*v)*(1-smooth(.63,.91,v));
    const channel=bell(stems-.29-.11*v,.145)*(.70+.30*smooth(-.66,.38,v));
    const spur=bell(stems-.02,.31)*smooth(-.78,-.33,v)+.53*bell(stems+.51,.23);
    const bed=bell(relief-(13.5+2.0*v),4.7)*(.38+.62*spur);
    const incision=Math.min(1,fork+.87*channel);
    const run=offset-12.6;
    const lowerRamp=run*(.36+.0051*run+.19*spur-.14*incision);
    const softShelf=bell(run-27-5.4*u,9.7)*site.rise*(.6+.42*spur);
    const excess=relief-lowerRamp-softShelf;
    // Cut into the compressed survey transition, with a broader apron on
    // the planted slopes and intact, steeper flanks at lava exposures.
    const contact=.94*smooth(20,30,offset)*(1-smooth(64,100,offset));
    const cutback=Math.max(0,excess)*contact*site.apron*(.80+.20*incision);
    delta+=outline*(site.rise*(.66*spur+.46*bed)-site.erosion*incision-cutback);
  }
  const flow=harunaRunoffDepth(x,z)*smooth(20,29,offset)*altitude;
  const shaped=shapeHarunaHairpin(x,z,offset,shoulder,height+delta*outside*altitude-flow);
  return harunaWatershedGrade(x,z,offset,shaped);
}


function shapeHarunaHairpin(x,z,off,shoulder,height) {
  // Separate weathered benches along both legs of the long western bend.
  // The two arms have different cross-sections and reconnect to the older
  // ridge behind the cutting. Keeping the toe wide protects the hairpin.
  const inRun=smooth(-169,-142,x)*(1-smooth(-37,-13,x))*
    smooth(73,89,z)*(1-smooth(118,137,z));
  const around=smooth(-220,-202,x)*(1-smooth(-176,-155,x))*
    smooth(-20,-8,z)*(1-smooth(54,79,z));
  const outRun=smooth(-160,-132,x)*(1-smooth(8,33,x))*
    smooth(19,29,z)*(1-smooth(43,57,z));
  const area=Math.max(inRun,.77*around,.90*outRun);
  if (area<=0 || off<=20 || off>=92) return height;
  const bend=x+.41*Math.max(0,z-88)+.32*outRun*(z-30);
  const wash=Math.min(1,bell(bend+128,10)+.91*bell(bend+77,12)+.73*bell(bend+40,9));
  const tongue=Math.min(1,.89*bell(bend+110,17)+.78*bell(bend+58,15)+.80*around);
  const run=off-12;
  const inner=Math.max(inRun,.6*around);
  const clayFoot=run*(.30+.0033*run+.17*tongue-.11*wash);
  const dip=.13*(bend+104)+.08*(z-20);
  const lowerLedge=bell(run-(20+.23*dip),6.9)*tongue*(2.6+2.7*inner);
  const upperLedge=bell(run-(39-.49*dip),10.2)*tongue*(2.6+1.8*inner);
  const gully=wash*smooth(10,25,run)*(1-smooth(53,73,run))*(2.5+4.0*inner);
  const profile=shoulder+clayFoot+lowerLedge+upperLedge-gully;
  const weight=smooth(20,30,off)*(1-smooth(63,92,off))*area;
  const relief=height-shoulder;
  const contact=clampUnit(1-Math.abs(height-profile)/15)*smooth(7,16,relief);
  const graded=height+weight*(Math.min(0,profile-height)-3.75*contact*contact);
  // The return leg shares a narrow watershed with the upper road. Use a
  // world-space bench to round the crest where the closest road switches.
  const saddle=54.1+.027*(x+77)+2.6*tongue-3.2*wash+.064*(z-34)**2;
  const inset=outRun*smooth(20,23.8,off)*(1-smooth(42,63,off));
  return graded-inset*Math.max(0,graded-saddle)*.84;
}
const clampUnit=x=>Math.max(0,Math.min(1,x));

// Anchors for the broken lava and breccia welded to the larger terrain.
// Each row is x, z, strike, half run, half depth, exposure and weathering.
// The Blender baker buries every skirt and rejects road-side crossings.
export const harunaStrataBeds = [
  ['summit',[
    [-205,326,.08,17,8,2.4,.38],[-181,322,-.17,15,8.5,2.8,.42],
    [-158,320,.17,19,9,2.7,.32],[-128,330,.23,18,9,2.0,.65],
  ]],
  ['upper-wood',[
    [27,238,-.12,19,8,2.5,.44],[51,234,-.08,18,7,3.6,.32],
    [75,234,.21,12,6,2.8,.56],[103,237,-.19,17,8,2.2,.70],
  ]],
  ['upper-rib',[
    [42,173,.17,14,7,2.9,.25],[66,177,.27,16,7,3.1,.34],
    [83,188,.52,15,7.5,2.5,.45],[104,184,.23,13,7,2.9,.50],
  ]],
  ['middle',[
    [25,153,-.12,13,8,2.0,.61],[45,159,.09,17,8.5,3.6,.25],
    [64,163,.11,14,8,3.4,.28],[77,167,.41,17,7,2.7,.50],
  ]],
  ['switchback',[
    [-196,37,1.40,18,7.5,2.5,.51],[-190,19,1.14,13,6,2.8,.35],
    [-186,2,1.55,16,7.5,3.4,.22],[-178,-15,1.66,14,8,2.4,.47],
    [-165,-31,1.35,14,8,3.0,.25],
  ]],
  ['lower-wood',[
    [120,12,-.12,13,7,2.1,.71],[138,15,.09,16,8,2.8,.54],
    [161,19,.27,18,7,2.9,.58],[184,20,.37,16,7,2.9,.67],
  ]],
  ['long-hairpin',[
    [-141,94,-.07,17,6.9,3.2,.51],[-120,101,.18,16,7.5,3.0,.58],
    [-98,101,.02,18,8.0,3.6,.40],[-74,104,.17,17,7.0,3.1,.54],
    [-51,101,.03,15,6.5,3.5,.42],
  ]],
  ['return-hairpin',[
    [-129,35,.09,14,6.9,2.6,.51],[-110,33,.03,16,6.0,3.0,.47],
    [-88,34,-.23,17,6.2,3.5,.41],[-65,38,.04,17,6.1,3.1,.49],
    [-39,35,.16,16,6.0,3.3,.47],[-13,36,.22,15,6.1,2.8,.58],
  ]],
  ['lower-rib',[
    [296,-85,1.63,17,7,3.1,.52],[291,-66,1.49,18,8,3.5,.33],
    [294,-46,1.69,18,8,3.9,.26],[294,-23,1.43,18,9,3.7,.40],
    [299,-3,1.18,18,8,2.9,.59],[293,18,1.57,16,8,2.6,.63],
  ]],
  ['east-rise',[
    [439,78,1.24,17,8,2.9,.61],[438,103,1.45,21,9,3.6,.53],
    [430,132,1.52,23,10,4.5,.33],[423,158,1.68,19,9,4.4,.19],
    [412,183,1.74,19,9.5,4.0,.29],[405,202,1.94,17,9,3.4,.44],
  ]],
  ['east-ravine',[
    [333,144,1.75,19,8,3.1,.50],[332,163,1.86,18,8,4.4,.32],
    [321,180,1.82,20,8.5,4.8,.21],[311,200,1.91,19,9,4.1,.44],
    [303,221,1.63,16,8.0,3.0,.59],
  ]],
];
