// Shadowed gullies and depositional fans fitted to the existing Tian Shan
// race terrain. Endpoints mark the crest and slope foot in game world metres.
const classicSites=prepareSites([
 // East bluff seen across the floodplain and from the gravel approach.
 [302,208,217,174,42,12.4,4.5,.33],
 [325,255,222,259,46,16.6,6.1,-.23],
 [319,298,215,329,49,13.1,4.9,.26],
 [333,367,210,392,67,9.8,5.6,-.27],
 // Shorter heads divide the climb into stony and grass-covered shoulders.
 [337,107,249,99,41,13.8,4.1,.23],
 [352,51,273,14,37,10.4,4.6,-.25],
 [393,-91,349,-159,44,8.3,3.7,.35],
 // North-facing road looks across overlapping alluvial fans below the
 // measured high wall. Leave uninterrupted pasture between the outlets.
 [-620,630,-565,432,77,15.4,6.6,.35],
 [-540,697,-454,486,84,13.4,8.3,-.21],
 [-365,745,-385,522,83,16.4,8.6,.37],
 [-242,765,-287,567,66,10.6,5.4,-.24],
 // The extended route traverses quieter parts of the same piedmont.
 [370,680,480,545,78,9.7,5.0,.30],
 [760,-719,673,-543,81,12.6,7.5,-.36],
 // Separate fans project from the broad grassland on the high return.
 [197,-751,95,-553,63,10.6,6.4,-.29],
 [-96,-723,-50,-512,58,9.4,5.3,.17],
 [-339,-687,-282,-478,61,13.4,7.1,-.33],
 [-505,-563,-459,-353,73,9.8,5.7,.27],
 // Secondary cuts open below the ledges on the two high gravel approaches.
 [255,265,197,312,33,9.8,3.5,-.24],
 [313,87,257,146,32,8.4,3.3,-.29],
]);

// The western valley below the gravel bend drains off the return terrace.
// Short, steep feeder cuts lead to broader, offset lobes lower in the basin.
const returnTributaries=prepareSites([
 [229,-839,194,-564,49,14.8,5.4,-.28],
 [146,-829,126,-620,37,16.7,4.1,.36],
 [84,-786,83,-577,55,12.6,6.1,-.21],
 [-6,-757,22,-584,38,15.4,4.9,.26],
 [-143,-728,-112,-575,56,19.0,6.3,-.32],
 [-254,-749,-179,-548,68,13.4,5.4,.31],
 [-406,-700,-299,-569,45,11.9,4.7,-.36],
],classicSites.length,true);
const grandSites=classicSites.concat(returnTributaries);

function prepareSites(rows,first=0,returnTerrace=false){
 return rows.map(([x,z,toX,toZ,width,cut,load,bend],i)=>{
  const dx=toX-x,dz=toZ-z,length=Math.hypot(dx,dz);
  return {
   x,z,ux:dx/length,uz:dz/length,length,width,cut,load,bend,
   minX:Math.min(x,toX)-width,maxX:Math.max(x,toX)+width,
   minZ:Math.min(z,toZ)-width,maxZ:Math.max(z,toZ)+width,
   offset:(first+i)*2.413,returnTerrace,
  };
 });
}

export const bayinFanSites=classicSites;
export const bayinFanSitesFor=grand=>grand?grandSites:classicSites;

const smooth=(lo,hi,x)=>{
 const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
 return t*t*(3-2*t);
};

export function bayinFootslope(x,z,y,margin,out={},grand=false){
 let incision=0,fill=0,face=0,debris=0,seep=0,bench=0;
 if(margin>0)for(const s of bayinFanSitesFor(grand)){
  if(x<s.minX||x>s.maxX||z<s.minZ||z>s.maxZ)continue;
  const dx=x-s.x,dz=z-s.z;
  const t=(dx*s.ux+dz*s.uz)/s.length;
  if(t<-.11||t>1.26)continue;
  const width=s.width*(.46+.62*smooth(.06,.89,t));
  const sinuosity=s.returnTerrace?.11*Math.sin(19.2*t+s.offset):0;
  const drift=s.width*s.bend*(.78*Math.sin(3.3*t)+.23*Math.sin(9.1*t+s.offset)+sinuosity);
  const q=(dx*s.uz-dz*s.ux-drift)/width;
  const head=smooth(-.11,.14,t)*(1-smooth(.53,.88,t));
  const fork=smooth(.15,.45,t)*(1-smooth(.65,.94,t));
  const throat=(1-smooth(.06,q*s.bend>0?.39:.55,Math.abs(q)))*head;
  const branch=.62*fork*(1-smooth(.05,.37,Math.abs(q+.49-.24*t)));
  const rank=s.returnTerrace?.12*Math.sin(s.offset):0;
  const tributary=s.returnTerrace?.28*fork*(1-smooth(.04,.21,Math.abs(q-.56+rank+.24*t))):0;
  const active=Math.max(throat,branch,tributary);
  // Rock shoulders preserve the steeper bank on one side. A staggered
  // bedding edge and wider, loose opposite bank break the regular V-section.
  const undercut=smooth(.06,.25,q)*(1-smooth(.48,.87,q))*head;
  const strata=y-.086*x+.049*z;
  const lip=smooth(.13,.78,.47+.37*Math.sin(.56*strata+s.offset)+.21*Math.sin(.19*strata+.09*x));
  const wall=undercut*(.63+.37*lip);
  const roughEdge=.11*Math.sin(17*t+s.offset)+.08*Math.cos(39*t+.52*s.offset)+
   (s.returnTerrace?.10*Math.sin(23*q+17*t+s.offset):0);
  const toe=smooth(.24,.67+rank,t)*(1-smooth(.96+rank*.45,1.26,t));
  const left=1-smooth(.08,.57,Math.abs(q+.47-roughEdge));
  const right=1-smooth(.12,.70,Math.abs(q-.34-roughEdge*.36));
  const fan=toe*Math.max(.84*left,right)*(1-.62*active);
  const bar=toe*(1-smooth(.02,.40,Math.abs(q+.13+.20*Math.sin(t*10.7))));
  const exposedRibs=s.returnTerrace?(.82+.32*lip+.13*Math.sin(15*t+s.offset)):1;
  incision=Math.max(incision,s.cut*active*exposedRibs);
  // On the steeper inner alignment the short eastern tributaries meet
  // the low meadow on a rising grade. Preserve a depositional ledge
  // above the active gully when the 3 m grid resolves both banks.
  const accumulation=grand?1:1+.31*smooth(30,44,y)*(1-smooth(72,96,y))*smooth(80,218,x);
  fill=Math.max(fill,s.load*fan*accumulation);
  bench=Math.max(bench,(s.returnTerrace?.42:.26)*s.cut*wall);
  face=Math.max(face,Math.max(active*.89,wall*1.8)*smooth(28,53,y));
  debris=Math.max(debris,Math.max(fan*.91,.34*bar));
  seep=Math.max(seep,bar*(1-.77*fan),.63*active*(1-head));
 }
 out.footslopeHeight=margin*(fill+bench-incision);
 out.footslopeFace=margin*Math.min(1,face);
 out.footslopeDebris=margin*debris;
 out.footslopeSeep=margin*seep;
 return out;
}

// From the opposite side of the valley the south pass is seen edge on.
// Follow the projecting toes of the DEM between the gullies. Keep their
// strike into the terrace, rather than exposing a level road embankment.
const shoulders=[
 // Nose, runout, half width and height in world metres.
 [-405,-599,-367,-532,42,12],[-314,-693,-248,-612,49,16],
 [-270,-736,-219,-613,34,23],[-175,-725,-141,-601,29,16],
 [-121,-720,-96,-630,41,23],[-53,-714,-33,-613,24,17],
 [19,-766,36,-648,52,25],[114,-859,96,-708,49,32],
 [178,-883,143,-728,33,25],[261,-855,220,-679,48,34]
];
export function terraceNoses(x,z,d){
 if(x< -480||x>330||z> -472||z< -956||d<=19)return 0;
 let height=0;
 for(const [a,b,c,e,w,h] of shoulders){
  const u=c-a,v=e-b,len2=u*u+v*v,t=((x-a)*u+(z-b)*v)/len2;
  if(t<-.4||t>1.02)continue;
  const q=((x-a)*v-(z-b)*u)/Math.sqrt(len2)/w;
  if(Math.abs(q)>1.56)continue;
  const r=q+.095*Math.cos(11*t+a)+.056*Math.sin(.16*x+.027*z);
  const crest=Math.max(0,1-Math.abs(r)*(.82+.48*t));
  const bedding=.92+.09*Math.cos(.24*z+.21*x)+.07*Math.sin(.23*z-.13*x);
  const flank=crest*(.67+.33*crest)*(1-smooth(.02,1,t))*smooth(-.4,-.03,t);
  height=Math.max(height,h*bedding*flank);
 }
 return height*smooth(19,42,d);
}
