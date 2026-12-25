// Red Mesa strata are original procedural art on the project's existing DEM.
// Fine photographed relief is shaded separately at its capture scale.
const smooth = (lo,hi,n) => {
  const t = Math.max(0, Math.min(1, (n-lo)/(hi-lo)));
  return t*t*(3-2*t);
};

// Uneven beds in metres. The soft layer retreats underneath the next ledge.
// One shared bed coordinate keeps shader bands aligned with the ledges on the mesh.
const beds = [
  [15, 8, 2.6],
  [26, 10, 4.3],
  [40, 12, 6.2],
  [57, 7, 3.0],
  [69, 17, 7.5],
  [91, 14, 5.6],
  [111, 21, 8.1],
];
const bedOffset = (x,z) => 11*Math.atan(x*.0035)-9*Math.atan(z*.003)+2.4*Math.sin(.012*x+.009*z);

export function mesaErosion(x,z,y,distance) {
  if(distance <= 76 || y < 16) return 0;
  const h = y + bedOffset(x,z);
  let retreat=0;
  for (const [foot,span,depth] of beds) {
    const phase = (h-foot)/span;
    if (phase<=0 || phase>=1) continue;
    const weathered = smooth(0,.27,phase)*(1-smooth(.62,1,phase));
    const joints = .70+.20*Math.sin(.082*x-.039*z+1.10*Math.sin(z*.047))+.10*Math.cos(.047*x+.023*z);
    retreat=depth*weathered*joints*smooth(16,40,y);
    break;
  }
  // The north-west rim has a broad resistant top bed. Below it two tributary
  // gullies meet in a dry basin, with an exposed spur between them.
  let rim=0;
  if(x>-510 && x<-341 && z>32 && z<294){
    const upper=smooth(-510,-475,x)*(1-smooth(-412,-377,x))*smooth(144,187,z)*(1-smooth(250,294,z));
    const crest=Math.max(0,y-(89.5+.055*(z-184)+.026*(x+428)));
    rim=upper*crest*smooth(0,4,crest);
    const u=Math.min(1,(z-32)/173);
    const fan=-367-58*u-5*Math.sin(u*4.6);
    const fork=fan-43*smooth(.16,.78,u);
    const main=smooth(0,.32,u)*(1-smooth(.81,1,u))*(1-smooth(0,22+7*u,Math.abs(x-fan)));
    const side=smooth(.15,.55,u)*(1-smooth(.92,1,u))*(1-smooth(0,19,Math.abs(x-fork)));
    rim+=11.4*Math.max(main,.69*side)*smooth(20,65,y);
    retreat*=1-.45*upper;
  }
  return -(retreat+rim)*smooth(76,133,distance);
}

// A deeply incised face on the SRTM high country above the north-west steppe.
// Keep the outer catchment and alpine saddle, break the one planar scree face
// into ribs and a broader chute. The incision goes to zero at the valley floor.
export function tianshanCouloirs(x,z,y) {
  if(x<=-862 || x>=-645 || z<=348 || z>=560 || y<=74) return 0;
  const reach=smooth(348,409,z)*(1-smooth(483,560,z))*smooth(74,146,y);
  const west=1-smooth(0,42,Math.abs(x-(-793+.215*(z-431))));
  const east=1-smooth(0,33,Math.abs(x-(-724+.33*(z-448))));
  return -reach*Math.max(15.6*west,10.1*east);
}

// The game maps Tian Shan into a short driving valley. Retain the measured
// hills and saddles, but moderate the resulting vertical exaggeration on the
// upper skyline. Along-strike smoothing connects the dominant spurs.
export function tianshanSkyline(sample,x,z,y,distance,check) {
  const weight=smooth(250,520,distance)*smooth(109,199,y);
  if(weight<=0)return y;
  const a=sample(x-32,z-46,check).y;
  const b=sample(x+32,z+46,check).y;
  const flank=.5*(a+b);
  const crown=(y-101)*.22 + Math.max(0,y-flank)*.43;
  return y-weight*crown;
}

// Talus bodies and downslope couloirs interrupt three photographed pass
// slopes at the 15–70 m scale. These are local adaptations of the DEM, with
// continuous toes and no isolated rock placed over the racing alignment.
const cirques=[
  // Head x,z, chute bottom x,z, width, depth.
  [-344,-32,-298,18,24,17],
  [-354,106,-301,67,29,18],
  [-377,201,-313,182,19,13],
  [332,-164,261,-123,22,11],
  [337,56,272,83,31,14],
  [140,326,93,261,25,12]
];
export function alpineScree(x,z,y,distance) {
  if(distance<=59 || y<=22)return 0;
  let erosion=0,debris=0;
  for(const [headX,headZ,toeX,toeZ,width,depth] of cirques){
    const a=toeX-headX,b=toeZ-headZ,dx=x-headX,dz=z-headZ,length=Math.hypot(a,b);
    const t=(a*dx+b*dz)/(length*length);
    const cross=Math.abs((b*dx-a*dz)/length);
    if(cross>width*1.55 || t<-.54 || t>1.38)continue;
    const rim=smooth(-.52,.06,t)*(1-smooth(.76,1.26,t));
    const crossSection=1-smooth(0,width*(.64+.55*smooth(0,1,t)),cross);
    erosion=Math.max(erosion,depth*rim*crossSection);
    const apron=smooth(.38,.83,t)*(1-smooth(1.02,1.38,t));
    debris=Math.max(debris,depth*.25*apron*(1-smooth(4,width*1.52,cross)));
  }
  return (debris-erosion)*smooth(59,95,distance)*smooth(22,57,y);
}

// The southern survey reaches a clipped valley floor. Use two distinct
// highland portions of the same source field to continue the foothill and
// the ridge behind it without adding a sky card or changing the pass.
export function alpineSouthernRidges(x,z,y,sample) {
  if(x<=-183 || x>=689 || z>=-590 || y>55)return y;
  const aperture=smooth(-183,-23,x)*(1-smooth(470,689,x));
  const south=-z;
  const foreground=smooth(590,910,south)*(1-smooth(1120,1450,south));
  const background=smooth(1200,1560,south)*(1-smooth(1790,1910,south));
  const front=foreground>0?sample('alpine',.78*x+743,z+435):0;
  const rear=background>0?sample('alpine',.71*x-418,z+554):0;
  const relief=Math.max(foreground*.59*Math.max(0,front+24),background*.83*Math.max(0,rear+24));
  return y+relief*aperture*(1-smooth(2,55,y));
}

const vec = (n)=>n.toFixed(2);
const bedList = beds.map(([floor,span])=>`mesaBand(bedElevation,${vec(floor)},${vec(span)})`).join('+');
export const mesaBandsGLSL = `
float mesaBand(float h,float foot,float span){
  float t=(h-foot)/span;
  return smoothstep(.35,.77,t)*(1.-smoothstep(.84,1.03,t));
}
float mesaCaprock(vec3 point) {
  float bedElevation=point.y+11.*atan(point.x*.0035)-9.*atan(point.z*.003)+2.4*sin(.012*point.x+.009*point.z);
  return ${bedList};
}
`;

// Divergence of gradient sampled symmetrically at a common world-space scale.
// Use divided differences so the sparse outer grid doesn't classify smooth
// inclines as gullies. The normalized value is stable on a linear hillside.
export function landformCurvature(axis,heights,out) {
  const n = axis.length;
  for (let j=1; j<n-1; j++) {
    const north = axis[j]-axis[j-1], south = axis[j+1]-axis[j];
    for (let i=1; i<n-1; i++) {
      const west = axis[i]-axis[i-1], east = axis[i+1]-axis[i];
      const k = j*n+i, y = heights[k];
      const dx = ((heights[k+1]-y)/east-(y-heights[k-1])/west)*2/(west+east);
      const dz = ((heights[k+n]-y)/south-(y-heights[k-n])/north)*2/(south+north);
      out[k] = Math.max(-1,Math.min(1,(dx+dz)*16));
    }
  }
}
