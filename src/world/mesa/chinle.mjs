// Oyler exposure, Fruita. The green channel is the eroded mudstone,
// blue is the fractured, resistant conglomerate below it. The two
// samples have different principal axes. Rills follow local fall, while
// bedding follows the dip measured from the larger survey.
export const slopeSection=`
 vec2 exposedBeds(vec2 uv){
  return clamp((texture2D(mesaRock,uv).gb-.25)*4.42,-1.,1.);
 }
 float stratum(vec2 r,float hard){
  return mix(r.x,r.y,hard);
 }
 #ifndef MESA_COMPACT
 // Centre differences in the actual plane of the sample, retaining
 // contrast as it becomes subpixel. Reuse the already packed PBR lanes.
 vec2 slopeCut(vec2 q,vec2 stepUV,float hard,vec2 dx,vec2 dy){
  vec2 a=vec2(stepUV.x,0.),b=vec2(0.,stepUV.y);
  vec2 da=textureGrad(mesaRock,q+a,dx,dy).gb-textureGrad(mesaRock,q-a,dx,dy).gb;
  vec2 db=textureGrad(mesaRock,q+b,dx,dy).gb-textureGrad(mesaRock,q-b,dx,dy).gb;
  return vec2(stratum(da,hard),stratum(db,hard));
 }
 #endif
 vec3 slopeMantle(vec3 p,vec3 n,float reach,float apron,float face,float incision,
                  float convexity,vec3 ground,inout vec3 slope){
  float pitch=1.-n.y;
  float exposed=smoothstep(.012,.104,pitch)*(1.-.91*smoothstep(.26,.70,pitch));
  float span=length(n.xz);
  float side=n.x*n.x/(.0001+span*span);
  side=smoothstep(.04,.96,side);
  float fold=cliffNoise(p.xz*.0097);
  float twist=cliffNoise(p.xz*.026+vec2(.4,3.5));
  float lens=cliffNoise(p.xz*.054-vec2(3.3,1.7));
  float dip=p.y+.168*p.x+.114*p.z+(fold-.5)*15.+(twist-.5)*3.1;
  // Avoid projecting a 3D embankment straight down, and never use the
  // normal to rotate the sample position as the mesh changes detail.
  // Each projection spans the fall line of a roughly 35-degree slope.
  float sx=sign(n.x),sz=sign(n.z);
  vec2 dropX=vec2(p.z+.094*p.x,.617*p.y-.787*sx*p.x);
  vec2 dropZ=vec2(p.x-.114*p.z,.617*p.y-.787*sz*p.z);
  vec2 warp=vec2(twist-.5,lens-.5);
  dropX+=vec2(5.,.83)*warp;
  dropZ+=vec2(-4.2,1.17)*warp;
  vec2 uvX=dropX/vec2(24.,16.)+vec2(.41,.81);
  vec2 uvZ=dropZ/vec2(21.,14.);
  vec2 bands=mix(exposedBeds(uvZ),exposedBeds(uvX),side);
  float marker=dip+1.45*bands.y+.97*convexity;
  float bed=cliffNoise(vec2(.016*(p.x+.84*p.z),marker*.101)+13.8);
  float slab=cliffNoise(vec2(.038*(p.z-p.x),.37*dip)+6.5);
  // Scattered Shinarump lenses, the paler reduced beds above them,
  // and iron-bearing silts. Outcrops thin progressively across the fold.
  float resistant=smoothstep(.51,.76,.60*bed+.26*slab+.14*lens+.16*convexity);
  float bleached=1.-smoothstep(1.3,7.6,abs(marker-24.+7.*twist));
  float deep=1.-smoothstep(2.,8.,abs(marker+17.-9.*fold));
  float greenish=max(bleached,deep)*(.51+.43*twist);
  float silt=smoothstep(.21,.69,.38*fold+.46*(1.-bed)+.16*twist);
  vec3 clay=mix(vec3(.260,.141,.081),vec3(.209,.069,.041),silt);
  clay=mix(clay,vec3(.237,.219,.166),greenish);
  vec3 cap=mix(vec3(.322,.173,.085),vec3(.404,.297,.184),.32+.58*slab);
  vec3 strata=mix(clay,cap,resistant*.84);
  float total=exposed*reach*(.70+.30*apron);
  float seams=stratum(bands,resistant);
  vec2 gravel=mix(exposedBeds(dropZ/vec2(8.45,4.89)+vec2(.36,.493)),
                  exposedBeds(dropX/vec2(9.32,5.35)-vec2(.78,.11)),side);
  // Bare bright lips interrupt darker concave grooves. Both occur in
  // the overcast material as well as in direct solar illumination.
  float variation=.43*seams+.27*stratum(gravel,resistant)+.13*gravel.y;
  float weathered=clamp(.55+.29*apron+.17*twist-.49*face,.08,.83);
  vec3 colour=mix(ground,strata,weathered*total);
  // Thin shelves and lenses caught in iron-rich clay at the two cuts.
  // Bilinear overhead samples smear the grit down an engineered riser.
  // Retain photographed grit and jointing in the two actual bank planes.
  float cut=(1.-smoothstep(35.,78.,mesaGrade.x))*reach;
  float southCut=(1.-smoothstep(-302.,-174.,p.z))*smoothstep(-236.,-135.,p.x);
  float grade=max(cut,southCut)*smoothstep(.028,.19,pitch)*(1.-smoothstep(.49,.88,pitch));
  float fault=cliffNoise(vec2((p.x-p.z)*.21,dip*.92)+11.28);
  float section=p.y+.168*p.x+.114*p.z+.87*(twist-.5)+.52*bands.y;
  vec2 strataUV=vec2(.111*(p.x+.67*p.z)+.17*fold,.44*section);
  float lamina=cliffNoise(strataUV+vec2(.24*fault,.14*gravel.x));
  float washed=smoothstep(.23,.76,.44*lamina+.27*gravel.y+.36*fault+.24*resistant);
  float plate=smoothstep(.52,.75,lamina+.12*gravel.y+.23*convexity);
  vec3 core=mix(vec3(.155,.066,.036),vec3(.278,.157,.094),washed);
  core=mix(core,vec3(.304,.209,.126),.74*plate);
  float vein=mix(gravel.x,bands.y,.24+.52*plate);
  core*=clamp(.98+.41*vein+.29*convexity-.45*incision,.42,1.48);
  colour=mix(colour,core,.62*grade);
  colour*=max(.38,1.+total*(variation+.13*min(0.,seams)-.17*incision));
  #ifndef MESA_COMPACT
   float metre=max(length(dFdx(p)),length(dFdy(p)));
   float w=clamp(.71*metre,.089,.55);
   // Evaluate derivatives in uniform control flow. A dominant projection
   // has exactly zero contribution from the other slope, and a vertical
   // survey return has no apron. Omit the corresponding tangent reads.
   vec2 xx=dFdx(uvX),xy=dFdy(uvX),zx=dFdx(uvZ),zy=dFdy(uvZ);
   if(total>0.&&metre<1.6){
    vec2 qx=vec2(0.),qz=vec2(0.);
    if(side>0.)qx=slopeCut(uvX,vec2(w)/vec2(24.,16.),resistant,xx,xy);
    if(side<1.)qz=slopeCut(uvZ,vec2(w)/vec2(21.,14.),resistant,zx,zy);
    vec3 g=mix(vec3(qz.x,.617*qz.y,-.114*qz.x-.787*sz*qz.y),
               vec3(.094*qx.x-.787*sx*qx.y,.617*qx.y,qx.x),side);
    slope+=g*(total*.091/w)*(1.-smoothstep(.43,1.6,metre));
   }
  #endif
  return colour;
 }
`;
