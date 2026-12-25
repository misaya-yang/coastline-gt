// The west return runs along the foot of two eroded lava spurs. Keep a
// colluvial apron below each spur and a wooded saddle between their heads.
const smooth = (a,b,x) => {
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
const bell = (x,r) => Math.exp(-((x/r)**2));

// Coordinates follow the actual rendered fall lines, across the road's
// first glimpse from Takane and down into the western closing bend.
export function shapeHarunaWestReturn(x,z,offset,shoulder,raw,height) {
  if (offset<=20 || offset>=134 || x>=-221 || x<=-508 || z<=246 || z>=498) return height;
  const area=(1-smooth(-262,-221,x))*smooth(-508,-456,x)*
    smooth(246,294,z)*(1-smooth(463,498,z));
  const relief=raw-shoulder;
  if (relief<=3 || !area) return height;
  const setback=offset-11.5;
  const inner=1-smooth(-327,-276,x);
  const drift=4*Math.sin((z-351)*.039)+2*Math.sin((x+340)*.075);
  const hollowA=bell(z-418-.35*(x+344)-drift,12.7);
  const hollowB=bell(z-347+.26*(x+402)+.5*drift,10.5);
  const hollowC=bell(z-305+.29*(x+381)-.3*drift,8.8);
  const hollow=Math.min(.95,hollowA*.86+hollowB*.94+hollowC*.68);
  const tongueA=bell(z-439-.19*(x+350),15.5);
  const tongueB=bell(z-382+.18*(x+386),19.5);
  const tongueC=bell(z-323-.21*(x+387),12.5);
  const spur=Math.min(1,.91*tongueA+.89*tongueB+.84*tongueC);
  const cap=0.37+.63*smooth(19,40,relief);
  const apron=setback*(.43+.0036*setback+.20*spur-.17*hollow);
  // Weathered breccia makes a convex lower apron. The thicker lava beds
  // form discontinuous ledges, with slip faces recessed into the ravines.
  const dip=.12*(z-373)+.066*(x+331);
  const shelfA=bell(setback-23-dip,7.7)*spur*(3.3+4.6*inner);
  const shelfB=bell(setback-45+.64*dip,10.3)*(1-hollow)*spur*(4.0+3.2*inner);
  const fan=bell(setback-16,9.9)*hollow*(1.6+inner);
  const drain=hollow*smooth(12,29,setback)*(1-smooth(65,106,setback))*(5.0+7.5*inner);
  const profile=shoulder+apron+cap*(shelfA+shelfB+fan-drain);
  const join=smooth(20,29,offset)*(1-smooth(70,134,offset));
  // The crest recesses within each drainage head and the rounded tongues
  // carry forward where intact lava resists the same erosion.
  const brow=smooth(23,42,offset)*(1-smooth(85,130,offset))*cap;
  // Blend the shoulder profile into intact beds over a broad interval. A
  // hard height intersection creates an artificial sawtooth at the crest.
  const blend=22+9*inner;
  const contact=Math.max(0,1-Math.abs(height-profile)/blend);
  const round=smooth(22,39,offset)*smooth(2,16,height-shoulder);
  const setbackHeight=Math.min(height,profile)-.25*blend*contact*contact*round;
  const strata=height+.109*(z-372)+.079*(x+360)+1.25*Math.sin(.074*x-.037*z);
  const bench=bell(strata-154,4.5)*1.6+bell(strata-173,6.5)*2.1;
  const seam=3.7*spur-6.4*hollow+(bench-.8)*spur;
  const graded=height+area*area*(join*(setbackHeight-height)+brow*seam);
  // At the second bend the crest spans two track tangents. Its rounded
  // upper nose is anchored in world space so the join cannot make a peak.
  const crest=Math.hypot((x+428)/34,(z-333)/28);
  const crown=(1-smooth(.24,1.16,crest))*smooth(35,54,offset)*smooth(135,151,graded);
  const contour=153.5-.010*(z-333)**2-.013*(x+427)**2-.29*(x+428);
  const spurToe=bell(x+374,18)*bell(z-305,14)*smooth(20,24,offset);
  const washedToe=8.2*spurToe*smooth(129,145,graded);
  return graded+.75*crown*(Math.min(graded+2.0,contour)-graded)-washedToe;
}
