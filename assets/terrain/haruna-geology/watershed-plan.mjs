import {watershedGrid,watershedHeights} from './watershed-field.mjs';

// The narrow watershed between the lower leg of the hairpin and the upper
// road. These are game-world metres, tied to the surveyed rock slope.
export const watershedExtent={left:-148,right:91,front:12,back:55};

// [east/west contact at z=29, width, amount, stagger per metre of rise].
// Wet channels follow two fractures. The other dips carry occasional runoff
// and leave a shallower soil pocket in the flank of the next intact bed.
export const watershedChannels=[
  [-106,7.7,6.1,-1.04],
  [-60,8.0,5.5,-.68],
  [-17,7.7,6.9,-.85],
  [38,9.4,5.9,-.81],
  [75,6.2,4.4,-.57],
];

const smooth=(a,b,x)=>{
  const q=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return q*q*(3-2*q);
};
const bell=(x,r)=>Math.exp(-((x/r)**2));

export function watershedToe(x) {
  return 21.25-.031*(x+67)+1.12*Math.sin(.051*x+.7);
}
export function watershedCrest(x) {
  return 35.7+.031*(x+64)+2.1*Math.sin(.038*x+1.5)+1.3*Math.sin(.094*x-.7);
}
export function watershedReach(x,z) {
  const toe=watershedToe(x),crest=watershedCrest(x);
  const along=smooth(-148,-118,x)*(1-smooth(68,91,x));
  const slope=smooth(toe-1,toe+2.8,z)*(1-smooth(crest-1,crest+3.5,z));
  return along*slope;
}
export function watershedHollow(x,z) {
  let water=0;
  for(const [base,w,c,angle] of watershedChannels) {
    const cross=x-base-angle*(z-29)-1.3*Math.sin(.206*(z-26)+base*.041);
    water=Math.max(water,bell(cross,w)*c);
  }
  return water;
}
export function watershedModelHeight(x,z) {
  const {left,front,stepX,stepZ,nx,nz}=watershedGrid;
  const u=Math.max(0,Math.min(nx-1,(x-left)/stepX));
  const v=Math.max(0,Math.min(nz-1,(z-front)/stepZ));
  const i=Math.min(nx-2,Math.floor(u)),j=Math.min(nz-2,Math.floor(v));
  const a=u-i,b=v-j,k=i+j*nx;
  const p=watershedHeights;
  return .05*((1-b)*((1-a)*p[k]+a*p[k+1])+b*((1-a)*p[k+nx]+a*p[k+nx+1]));
}

export function harunaWatershedGrade(x,z,offset,height) {
  const {right}=watershedExtent;
  if(x<=-125||x>=right||z<=23.0||z>=55||offset<=13.95)return height;
  const edges=smooth(-125,-107,x)*(1-smooth(69,right,x));
  const bend=3.0*Math.sin(.077*x+.85)+1.6*Math.sin(.139*x+.26);
  const cross=smooth(23.0,27.6,z)*(1-smooth(35.9+.60*bend,51.7+.76*bend,z));
  // The retired, coarse face and the work both belong to the main terrain.
  // The short offset buffer preserves both roads on both triangle lattices.
  const bank=smooth(13.95,19.4,offset)*edges*cross;
  const target=watershedModelHeight(x,z);
  const excess=height-target;
  // A hard intersection between the old shoulder and the lava forms a
  // straight crest. Round it only near the meeting surfaces so the main
  // notch and the intervening rock shoulders keep their full depth.
  const contact=Math.max(0,1-Math.abs(excess)/6.3);
  const incision=Math.max(0,excess)+1.575*contact*contact;
  // At the east exit the original toe rises faster than the sculpted
  // hollow. Keep a rising apron between them so the old toe cannot hide
  // the new slope behind a continuous foreground ridge.
  const apronLevel=50.4+.186*(x-31)+.57*(z-24);
  const apron=smooth(12,33,x)*(1-smooth(31,36,z));
  const apronIncision=Math.min(incision,Math.max(0,height-apronLevel));
  return height-bank*(incision*(1-apron)+apronIncision*apron);
}
