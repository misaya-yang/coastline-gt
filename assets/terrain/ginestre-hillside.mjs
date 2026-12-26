import {ginestreWatershedRelief,paintGinestreWatershed} from './ginestre-biomes.mjs';

/**
 * Tornanti rain gullies and abandoned field margins. Manual sections follow
 * the existing hillside drainage and stay outside the graded road envelope.
 * Coordinates and vegetation positions are expressed in metres.
 */
const smooth = (a,b,x) => {
 const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
const mix = (a,b,t) => a + (b-a)*t;
const cuts = [
 // toe x,z; head x,z; half width, depression, bend
 [130,390,118,488,12,6.2,-13],
 [157,425,185,516,10,6.8,14],
 [210,396,285,428,8,4.9,7],
 [225,340,280,365,9,5.4,-9],
 [121,308,92,254,10,3.4,-7],
 // Steep inland ravines where the paved loop drops out of Tornanti.
 [191,242,258,323,13,9.8,-11],
 [222,230,326,288,15,11.8,14],
 [262,199,354,239,12,12.4,-12],
 [289,170,417,221,16,9.7,9],
 // Longer, already-forested watershed above the inland valley floor.
 [289,131,381,168,13,12.7,-12],
 [300,85,369,131,14,13.0,11],
 [302,39,389,79,10,11.8,-9],
 [285,-9,397,17,16,13.5,11],
 // The eastern watershed has its own gullies and broken slope above Campo Alto.
 [284,-133,427,-72,12,8.9,-15],
 [292,-182,457,-149,9,7.6,12],
 [280,-243,405,-253,14,8.7,-12],
 [265,-267,373,-319,13,11.2,11],
 [225,-306,351,-388,14,9.7,8],
 [163,-340,234,-456,10,7.8,-7],
];
// Rounded bands of scrub on the wetter side of each fold, alternating with
// open stone fans and cultivated terraces below the eastern ridge.
const copses = [
 [192,254,24,17,.74],[230,251,29,20,.81],[257,243,31,20,.83],
 [270,219,26,20,.66],[291,203,28,23,.78],[307,177,30,21,.76],
 [321,120,33,23,.83],[339,99,31,23,.71],[331,60,36,21,.82],
 [311,19,26,21,.79],[317,-14,32,20,.83],
 [279,-237,19,15,.79],[278,-264,22,16,.77],[258,-283,24,17,.77],
 [233,-301,28,22,.83],[218,-319,32,23,.74],[182,-348,26,19,.75],
 [-149,-335,21,14,.81],[-162,-325,25,14,.68],[-174,-369,15,16,.76],
];
const shrubs = [
 // Centred on one side of a drainage. The open channels carry gravel.
 [95,421,18,13,21], [113,453,13,18,28], [135,433,10,17,21],
 [155,467,13,20,31], [176,452,13,14,27], [202,451,17,14,23],
 [227,416,17,14,28], [261,435,14,18,25], [245,384,15,11,22],
 [275,361,14,13,25], [108,303,18,14,23],
 [160,444,9,10,16], [179,430,11,11,16], [230,432,11,9,19],
 [162,287,18,15,27], [192,284,18,17,29], [221,280,21,17,34],
 [240,286,16,19,26], [261,271,21,15,31], [274,258,24,19,35],
 [302,-131,22,23,28], [335,-125,27,21,31], [339,-172,24,29,34],
 [347,-209,19,27,38], [355,-258,25,22,29], [306,-286,22,21,30],
 [-142,-366,19,13,22], [-108,-369,27,15,23],[-99,-339,23,21,27],
];
const coverage = [
 [194,268,54,33,.50],[234,307,61,39,.51],[274,278,48,46,.59],
 [319,-121,37,43,.49],[361,-114,62,63,.68],[355,-209,67,59,.62],
 [321,-276,51,61,.53],[-121,-352,53,30,.47],
 ...copses,
];
const scarps=[
 [310,138,.35,4,2.0],[311,89,.22,5,2.3],[319,57,-.27,4,1.8],
 [306,19,-.11,5,2.1],[320,-5,-.34,4,1.7],[234,230,.22,3,1.2],
 [259,-280,-.71,4,1.6],[237,-310,-.63,3,1.4],[169,-349,-.31,3,1.11],
];
const insideCuts=(x,z)=>x>=48&&x<=526&&((z>=138&&z<=549)||(x>272&&z>=-36&&z<=168)||(x>131&&z>=-472&&z<=-52));
function scarpGround(x,z){
 let deposit=0;
 for(const [cx,cz,az,count,scale] of scarps){
  const dx=x-cx,dz=z-cz;
  if(Math.abs(dx)>17||Math.abs(dz)>16)continue;
  const a=dx*Math.cos(az)-dz*Math.sin(az),b=dx*Math.sin(az)+dz*Math.cos(az);
  const reach=Math.hypot(a/(2.9*count),b/(scale*4.8));
  deposit=Math.max(deposit,(1-smooth(.15,1.1,reach))*(.75+.25*Math.cos(a*.30)));
 }
 return deposit;
}
function profile(x,z,cut) {
 const [x0,z0,x1,z1,width,,bend] = cut;
 const dx = x1-x0, dz=z1-z0, length=Math.hypot(dx,dz);
 const t=((x-x0)*dx+(z-z0)*dz)/(length*length);
 if(t < -.10 || t > 1.16) return null;
 const cross = ((x-x0)*dz-(z-z0)*dx)/length;
 const u = (cross-bend*Math.sin(Math.PI*t)) / (width*(1-.39*t));
 if(Math.abs(u)>2.21) return null;
 const reach = smooth(-.10,.30,t)*(1-smooth(.67,1.16,t));
 return {u, reach};
}

// Low ridges on the sides are the harder banks above the cut. At the toe,
// where flow leaves the incline, the relief runs into a small depositional fan.
export function ginestreErosion(x,z,roadDistance,roadWidth) {
 const watershed=ginestreWatershedRelief(x,z,roadDistance,roadWidth);
 if(!insideCuts(x,z)||roadDistance<=roadWidth+7)return watershed;
 let form=0;
 for(const section of cuts) {
  const p=profile(x,z,section);
  if(!p)continue;
  const {u,reach}=p, cross=Math.abs(u);
  const incision=1-smooth(.16,1.10,cross);
  const bank=smooth(.60,1.18,cross)*(1-smooth(1.34,2.21,cross));
  const scree=smooth(-.16,1.6,p.u)*(1-smooth(1.52,2.2,p.u));
  const brokenBank=1.5+1.45*Math.sin(x*.113-z*.047)+.63*Math.sin(z*.226+x*.133);
  form+=(brokenBank*bank-section[5]*incision+.88*scree)*reach;
 }
 const seat=scarpGround(x,z);
 return watershed+(.82*form+1.46*seat)*smooth(roadWidth+7,roadWidth+30,roadDistance);
}

export function ginestreGullySoils(color,x,z) {
 paintGinestreWatershed(color,x,z);
 let cut=0,rim=0;
 if(insideCuts(x,z))for(const section of cuts) {
  const p=profile(x,z,section);
  if(!p) continue;
  const u=Math.abs(p.u);
  cut=Math.max(cut,p.reach*(1-smooth(.29,1.21,u)));
  rim=Math.max(rim,p.reach*smooth(.56,1.05,u)*(1-smooth(1.27,2.05,u)));
 }
 let woods=0;
 for(const [cx,cz,rx,rz,strength] of coverage){
  const u=(x-cx)/rx,v=(z-cz)/rz;
  if(Math.abs(u)>1.2||Math.abs(v)>1.2)continue;
  const broken=.13*Math.sin(x*.19+Math.cos(z*.17))+.12*Math.sin(z*.24+x*.11);
  woods=Math.max(woods,strength*(1-smooth(.23,1,Math.hypot(u,v)+broken)));
 }
 const leaf=woods*(1-.88*cut);
 color.r=mix(color.r,.044,leaf);
 color.g=mix(color.g,.070,leaf);
 color.b=mix(color.b,.036,leaf);
 // Cool humus under cover, iron-stained fragments on the dry exposed rim.
 const scree=1.0-.31*leaf;
 color.r=mix(color.r,.165,cut*.62*scree)*(1+.16*rim);
 color.g=mix(color.g,.154,cut*.56*scree)*(1-.04*rim);
 color.b=mix(color.b,.119,cut*.63*scree)*(1-.04*rim);
 if(insideCuts(x,z)){
  const grains=scarpGround(x,z)*(.49+.18*Math.sin(x*.31-z*.37)**2);
  color.r=mix(color.r,.205,grains);
  color.g=mix(color.g,.181,grains);
  color.b=mix(color.b,.136,grains);
 }
}

export function ginestreTerraceSafe(x,z) {
 return !cuts.some(section => {
  const p=profile(x,z,section);
  return p&&p.reach>.51&&Math.abs(p.u)<.91;
 });
}

export function seatGinestreScarp(track,place,{low=false}={}){
 for(const [rank,[cx,cz,az,count,scale]] of scarps.entries()){
  // Grand cuts a much steeper face into this spur. A horizontal
  // Coast Land Rocks shelf there projected its cut underside over the
  // village roofs. The fitted Coastal Cliff rib now spans that face.
  if(track.layout==='grand'&&cx===310&&cz===138)continue;
  for(let i=0;i<count;i++){
   if(low&&i%3===2)continue;
   const u=(i-(count-1)/2)*(3.12+.72*Math.sin(rank*2.74+i*1.31));
   const v=.67*Math.sin(i*1.65-rank*.80),size=scale*(.85+.29*Math.sin(i*1.84+rank*1.29)**2);
   // Beds run along the slope across successive drainage fans. The matrices
   // are seated by the rendered surface callback, including the local dip.
   const x=cx+u*Math.cos(az)+v*Math.sin(az),z=cz-u*Math.sin(az)+v*Math.cos(az);
   if(Math.abs(track.project(x,z).lateral)<track.width+13+size*.82)continue;
   const tone=.68+.14*Math.sin((i+rank)*1.97)**2;
   place(x,z,az+.17*Math.cos(rank+i),size*1.63,size*.68,size*.89,.34+size*.15,tone);
  }
 }
}

export function recoverGinestreBanks(track,plant,{low=false}={}) {
 const planted=[];
 const sample = (()=> {
  let n=781271;
  return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296;};
 })();
 const belts=copses.map(([x,z,rx,rz,cover])=>[x,z,rx,rz,Math.round(42*cover)]);
 for(const [i,[cx,cz,wx,wz,count]] of [...shrubs,...belts].entries()) {
  const matureBelt=i>=shrubs.length;
  for(let k=0;k<count;k++){
   const angle=sample()*Math.PI*2,r=Math.sqrt(sample());
   const x=cx+r*Math.cos(angle)*wx,z=cz+r*Math.sin(angle)*wz;
   const rShade=sample();
   const h=matureBelt?mix(1.0,3.30,rShade**1.23):mix(.54,2.33,rShade);
   const spacing=1.08+.66*h;
   if(low&&k%3===2)continue;
   if(Math.abs(track.project(x,z).lateral)<track.width+7) continue;
   if(cuts.some(section=>{const p=profile(x,z,section);return p&&p.reach>.39&&Math.abs(p.u)<.36;})) continue;
   if(planted.some(p=>(p.x-x)**2+(p.z-z)**2<Math.max(spacing,p.spacing)**2)) continue;
   const palette=[0xa0a884,0x788873,0xaaa37c,0x6c805c];
   const coppice=matureBelt?h>2.02&&k%3!==0:h>1.90&&i%3!==0&&k%2===0;
   const kind=coppice?'olive':'scrub';
   const width=matureBelt?1.53:1.31;
   if(plant(x,z,kind,coppice?h*1.28:h,angle,{sx:width+.27*r,sz:1.19,tint:palette[(k+i)%palette.length]})!==false)
    planted.push({x,z,spacing});
  }
 }
 return planted.length;
}
