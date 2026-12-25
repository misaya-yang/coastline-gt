// Tie the mountain to the fictional road using benches, weathered colluvium,
// and interrupted spurs. Distances are measured from the nearest road leg.
const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const bell=(v,w)=>Math.exp(-((v/w)**2));

const cutWindows=[
 // Summit access, switchback arms, lower flank and east ridge return.
 [-245,294,143,59,.21,.88],[-71,266,106,49,.09,.62],
 [183,192,63,95,-.23,.91],[131,146,55,29,.12,.98],[169,121,71,51,.12,.99],
 [-183,134,49,82,-.09,.74],[-207,41,65,56,.25,.82],
 [187,-28,66,124,-.25,.72],[276,-186,109,63,-.44,.58],
 [419,119,91,130,.19,.85],[317,307,67,96,.24,.78],
 [404,373,53,91,.37,.86],[328,396,87,53,-.16,1],
 [82,444,179,81,.11,.62],
 [-190,404,112,76,-.25,.67],
].map(([x,z,w,h,a,strength])=>[x,z,w,h,Math.cos(a),Math.sin(a),strength]);

// On the return through the central saddle the old road blend forced a
// 24 m ridge through a 12 m cut. Retreat the crest into the hill, preserve
// harder noses and open three drainages down to the colluvium at the toe.
function saddleProfile(x,z,d,rise){
 const apron=smooth(-126,-68,x)*(1-smooth(80,118,x))*
  smooth(-68,-46,z)*(1-smooth(-33,-11,z))*smooth(15.8,21.8,d)*(1-smooth(31,51,d));
 if(!apron)return 0;
 const t=d-18;
 const joint=x-.26*t;
 const sluice=bell(joint-18,6.3)+.88*bell(joint-63,5.8)+.76*bell(x+.32*t+47,8.7);
 const lip=bell(x-38,13.1)+.82*bell(joint+82,15.2);
 const bench=smooth(3,6.7,t)*(1-smooth(7.4,13.2,t));
 const toe=bell(t-2.1,3.2);
 const profile=2.7+Math.max(0,t)*(1.20+.31*lip)-2.1*bench
  -5.8*sluice*smooth(1.3,10,t)+1.4*toe*sluice;
 return -Math.min(rise*.79,Math.max(0,rise-profile))*apron;
}

export function gradeHarunaCut(x,z,d,width,road,height,hollow,protectedWidth){
 const off=d-width;
 if(off<=protectedWidth||off>=103)return 0;
 const rise=height-road;
 if(rise<=2.2)return 0;
 let zone=0,slots=0,buttress=0;
 for(const [cx,cz,w,h,c,s,str] of cutWindows){
  const dx=x-cx,dz=z-cz;
  const u=(dx*c+dz*s)/w,v=(dz*c-dx*s)/h;
  const mask=(1-smooth(.25,1,Math.hypot(u,v)))*str;
  if(!mask)continue;
  zone=Math.max(zone,mask);
  const seam=u+.15*Math.sin(3.8*v+.28*cx)+.12*v;
  // The higher dense rock retains two unequal ribs. A narrow chute at their
  // joint reaches the softer apron. The second chute dies out uphill.
  slots=Math.max(slots,mask*(1.76*bell(seam+.26,.106)+1.12*bell(seam-.37+.20*v,.078)));
  buttress=Math.max(buttress,mask*(bell(seam-.18,.11)+.63*bell(seam+.51,.15)));
 }
 const saddle=saddleProfile(x,z,d,rise);
 if(!zone)return saddle;
 const edge=smooth(protectedWidth,protectedWidth+7.2,off)*(1-smooth(69,103,off));
 const run=Math.max(0,off-9);
 const wet=smooth(.43,.88,hollow);
 const shelf=.34*run+.0041*run*run+1.13*bell(run-20,4.8)*buttress;
 const bench=zone*Math.max(0,rise-shelf)*.86;
 const trough=slots*(1.06+2.05*wet)*smooth(19,34,off);
 const toe=buttress*1.0*bell(run-17,5.6);
 return saddle+edge*(toe-Math.min(rise*.72,bench+trough));
}
