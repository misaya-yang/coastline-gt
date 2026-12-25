// Metres on the slope and in the photographed face share the terrain frame.
export function sedimentSection(xDip,zDip){
 return `
 uniform highp sampler2D mesaTerrain;
 uniform sampler2D mesaVarnish,mesaCavities,mesaScree;
 uniform vec4 mesaBeds;
 vec2 bedOffset(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.xx+h.yz)*h.zy);
 }
 float cliffNoise(vec2 p){
  vec2 i=floor(p),t=fract(p); t=t*t*(3.-2.*t);
  float a=bedOffset(i).x,b=bedOffset(i+vec2(1.,0.)).x;
  float c=bedOffset(i+vec2(0.,1.)).x,d=bedOffset(i+1.).x;
  return mix(mix(a,b,t.x),mix(c,d,t.x),t.y);
 }
 vec3 bedSample(sampler2D source,vec2 uv,float exposure){
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec3 primary=textureGrad(source,uv,dx,dy).rgb;
  #ifdef MESA_COMPACT
   return primary;
  #else
   // Shift the specimen through unrelated outcrops. A small change in strike
   // keeps the large cracks intact while preventing matching mirrored bands.
   mat2 turn=mat2(.991,.134,-.134,.991)*.81;
   vec3 alternate=textureGrad(source,turn*uv+vec2(.417,.289),turn*dx,turn*dy).rgb;
   return mix(primary,alternate,smoothstep(.29,.71,exposure));
  #endif
 }
 // A finite difference in the specimen's own metric plane. Screen
 // derivatives of the mixed height used to shade 2x2 blocks and make rows
 // of dark diamonds where a shallow apron receded at a grazing angle.
 vec2 beddingSlope(sampler2D source,vec2 uv,vec2 metreUV,float stepM,vec2 dx,vec2 dy){
   vec2 a=vec2(stepM*metreUV.x,0.),b=vec2(0.,stepM*metreUV.y);
   vec3 du=textureGrad(source,uv+a,dx,dy).rgb-textureGrad(source,uv-a,dx,dy).rgb;
   vec3 dv=textureGrad(source,uv+b,dx,dy).rgb-textureGrad(source,uv-b,dx,dy).rgb;
   return vec2(mesaLuma(du),mesaLuma(dv))/(2.*stepM);
 }
 vec3 rockExposure(vec3 p,vec3 axis,vec3 broad,float convexity,float stone,
                   out float relief,out float apronAmount,out float faceAmount,out vec3 bedSlope){
  float pitch=1.-axis.y;
  float fold=cliffNoise(p.xz*.0058);
  float exposure=cliffNoise(p.xz*.017+13.8);
  float gullies=cliffNoise(p.xz*.038+5.1);
  // The measured mean dip survives. Different beds thin towards different
  // gullies, so the contact cannot form one continuous painted height line.
  float height=p.y+${xDip}*p.x+(${zDip})*p.z+(fold-.5)*14.8+(gullies-.5)*2.7;
  float plane=axis.x*axis.x/(.0001+dot(axis.xz,axis.xz));
  vec2 uvX=vec2(p.z+.11*p.x,height),uvZ=vec2(p.x-.09*p.z,height);
  vec2 pass=vec2(fold*.51,exposure*.19);
  #ifdef FRUITA_UNITS
   // Weathered back faces are kilometres from the nearest face specimen.
   // Map the two horizontal coordinates independently inside each bed.
   float south=1.-smoothstep(-259.,-187.,p.z);
   vec2 fault=vec2(cliffNoise(uvX*.038),cliffNoise(uvZ*.043));
   uvX.x+=south*(fault.y-.5)*9.8;
   uvZ.x+=south*(fault.x-.5)*10.3;
  #endif
  vec3 seam=mix(bedSample(mesaVarnish,uvZ*mesaBeds.xy+pass,exposure),
                bedSample(mesaVarnish,uvX*mesaBeds.xy+pass+vec2(.31,.57),1.-exposure),plane);
  vec3 joints=mix(texture2D(mesaCavities,uvZ*mesaBeds.zw+pass*.63).rgb,
                  texture2D(mesaCavities,uvX*mesaBeds.zw+pass*.63+vec2(.37,.51)).rgb,plane);
  #ifdef FRUITA_UNITS
   // On the high back wall the same beds extend across hundreds of metres.
   // Use separate rock panels for the recessed courses and iron-rich lips.
   // Keep the 1:1 survey combination throughout the first canyon.
   float rear=south;
   rear=max(rear,(1.-smoothstep(-98.,56.,p.z))*smoothstep(-293.,-121.,p.x));
   float highFace=rear*smoothstep(16.,53.,p.y);
   // Use strike coordinates along the first Wingate face. A local turn
   // of the normal shouldn't bring a wholly different cavity into view.
   float east=smoothstep(95.,212.,p.z)*(1.-smoothstep(576.,654.,p.z))*
     smoothstep(-215.,-131.,p.x)*(1.-smoothstep(60.,136.,p.x))*smoothstep(31.,56.,p.y);
   vec2 wingate=vec2(p.z+.22*p.x,p.y+.168*p.x+.114*p.z);
   vec2 faceUV=wingate*mesaBeds.xy+vec2(.128,-.07);
   vec3 panel=texture2D(mesaVarnish,faceUV,-.42).rgb;
   float sheltered=east*(1.-smoothstep(.07,.52,convexity));
   float polish=east*(.43+.44*plane);
   seam=mix(seam,panel,polish);
   vec2 smallPanel=wingate*mesaBeds.zw*1.37+vec2(.17,.39);
   float broken=east*(.68+.19*exposure);
   joints=mix(joints,texture2D(mesaCavities,smallPanel).rgb,broken);
   vec2 frame=vec2(fold-.5,exposure-.5);
   vec2 sectionZ=vec2(p.x-.21*p.z,height)+vec2(27.,8.)*frame;
   vec2 sectionX=vec2(p.z+.24*p.x,height)+vec2(19.,11.)*frame.yx;
   vec2 phaseZ=sectionZ*mesaBeds.xy*.81+vec2(.19,.44);
   vec2 phaseX=sectionX*mesaBeds.xy*.92-vec2(.75,.62);
   float rift=cliffNoise(vec2((p.x+.78*p.z)*.014,height*.027));
   vec3 bench=mix(texture2D(mesaVarnish,phaseZ).rgb,texture2D(mesaVarnish,phaseX).rgb,plane);
   vec3 patina=mix(texture2D(mesaCavities,phaseZ*1.31-.46).rgb,
                   texture2D(mesaCavities,phaseX*1.1+.13).rgb,plane);
   float curved=smoothstep(.17,.82,rift);
   seam=mix(seam,bench,.45*highFace+.21*curved*rear);
   joints=mix(joints,patina,highFace*.84+rear*.13*curved);
  #endif
  // Compare each erosion detail to its own broader neighbourhood. Both
  // samples follow the physical rock plane, including on an undercut.
  float cavity=0.;
  #ifndef MESA_COMPACT
   vec3 meanJoint=mix(texture2D(mesaCavities,uvZ*mesaBeds.zw+pass*.63,2.4).rgb,
                      texture2D(mesaCavities,uvX*mesaBeds.zw+pass*.63+vec2(.37,.51),2.4).rgb,plane);
   #ifdef FRUITA_UNITS
    meanJoint=mix(meanJoint,texture2D(mesaCavities,smallPanel,2.4).rgb,broken);
    vec3 coarsePits=mix(texture2D(mesaCavities,phaseZ*1.31-.46,2.4).rgb,
                       texture2D(mesaCavities,phaseX*1.1+.13,2.4).rgb,plane);
    meanJoint=mix(meanJoint,coarsePits,highFace*.84+rear*.13*curved);
   #endif
   cavity=clamp((mesaLuma(joints)-mesaLuma(meanJoint))/(mesaLuma(meanJoint)+.033),-.53,.58);
  #endif
  float varnish=clamp(mesaLuma(seam)/.205,.23,1.82);
  float pit=clamp(mesaLuma(joints)/.185,.25,1.78);
  float parting=smoothstep(.28,.75,cliffNoise(vec2((p.x+p.z)*.033,height*.26)));
  float cement=cliffNoise(vec2((p.x-p.z)*.0064,height*.071)+7.4);
  float rockLine=pitch+.064*(exposure-.5)+.075*convexity;
  faceAmount=smoothstep(.087,.49,rockLine);
  float hollow=smoothstep(.005,.51,-convexity);
  apronAmount=smoothstep(.011,.105,pitch)*(.56+.44*gullies)*(1.-.88*faceAmount);
  apronAmount=clamp(apronAmount+.28*hollow*(1.-faceAmount),0.,1.);
  // Broken debris lies in the ground plane, in shorter overlapping lobes.
  // These isotropic specimens avoid the long UV stretch of a vertical
  // photograph projected onto the neighbouring shallow wash.
  mat2 roll=mat2(.871,.491,-.491,.871);
  vec2 fans=p.xz+vec2(gullies,exposure)*3.6;
  vec3 wash=texture2D(mesaScree,roll*fans/48.).rgb*2.-1.;
  vec3 chips=texture2D(mesaScree,transpose(roll)*fans/13.7+vec2(.17,.63)).rgb*2.-1.;
  float debris=clamp(.48*wash.r+.37*chips.r+.23*chips.g,-.65,.78);
  float clay=1.-smoothstep(19.,53.,height+7.6*wash.b);
  float bentonite=(1.-smoothstep(4.,16.,abs(height-39.+10.*wash.b+6.*fold)))*(.50+.50*gullies);
  float shelves=(1.-smoothstep(3.8,10.9,abs(height-68.+7.*exposure+4.5*chips.b)))*(.32+.68*parting);
  float upper=smoothstep(71.,110.,height+10.*exposure+7.*convexity);
  float pale=smoothstep(262.,325.,height+14.*wash.b);
  vec3 redBed=mix(vec3(.184,.084,.049),vec3(.301,.177,.108),cement);
  vec3 sandBed=mix(vec3(.223,.147,.101),vec3(.368,.285,.203),parting);
  vec3 marl=mix(vec3(.188,.144,.108),vec3(.310,.259,.196),.57+.38*wash.b);
  vec3 clayBed=mix(redBed,marl,clay*.68+bentonite*.18);
  vec3 apron=mix(clayBed,mix(sandBed,redBed,.39),upper*.57+.14*chips.g);
  apron*=1.+debris*.68+.16*wash.b;
  apron=mix(apron,marl*(1.13+.21*chips.g),.43*bentonite);
  // Retain the distinct casing of bleached sandstone, exposed iron and
  // mineral-darkened recesses, using pigment from the local photographs.
  vec3 faceBase=mix(redBed,sandBed,.37*parting+.32*smoothstep(.42,.7,cement));
  vec3 wall=mix(faceBase*(.63+.37*varnish),seam*vec3(1.13,.92,.80),.43);
  wall=mix(clayBed,wall,.27+.73*upper);
  wall=mix(wall,sandBed*(.71+.29*pit),.35*pale+.15*shelves);
  #ifdef FRUITA_UNITS
   // Oxidised planes hold a thin varnish. Sheltered blocks show iron
   // staining and cavities. Do not emboss a whole bank with the same pits.
   float splitBed=cliffNoise(vec2(wingate.x*.036,wingate.y*.31));
   vec3 panelMean=texture2D(mesaVarnish,faceUV,3.8).rgb;
   float film=clamp((mesaLuma(panel)+.037)/(mesaLuma(panelMean)+.037),.49,1.78);
   vec3 cleft=mix(vec3(.29,.133,.081),panel*vec3(1.03,.89,.78),.67);
   cleft*=.24+.76*film;
   cleft*=.94+.21*splitBed-.21*sheltered;
   wall=mix(wall,cleft,.82*polish);
   cavity*=1.-.33*east;
   float interbed=cliffNoise(vec2((p.x-.75*p.z)*.0094,height*.138));
   float hardLayer=smoothstep(.44,.70,.43*cement+.57*interbed);
   vec3 oxide=mix(vec3(.237,.149,.087),vec3(.453,.351,.252),hardLayer);
   vec3 ferric=mix(oxide,vec3(.198,.094,.068),.18+.62*rift);
   wall=mix(wall,ferric*(.39+.61*varnish)*(.69+.30*pit),.84*highFace);
  #endif
  float joint=1.-smoothstep(.40,.93,pit);
  wall*=1.-.19*joint+.12*parting;
  // Intrinsic mineral contrast remains visible under overcast light. The
  // darker pores lose ambient light without receiving baked sun shadows.
  wall*=1.+.59*cavity+.17*(pit-1.)+.23*min(0.,cavity);
  vec3 bed=mix(broad,mix(apron,wall,faceAmount),
               clamp(.77*apronAmount+.89*faceAmount,0.,1.));
  bed*=1.+.11*stone*(parting-.5);
  // The relief is independent of pigment. Breaks read under both direct
  // light and skylight because this gradient perturbs the actual normal.
  float rockRelief=.36*(varnish-1.)+.44*(pit-1.)-.37*joint+.27*(parting-.5);
  relief=mix(.31*debris+chips.g*.28,rockRelief,faceAmount)
   *(.32+.68*max(apronAmount,faceAmount))+.15*convexity;
  bedSlope=vec3(0.);
  #ifndef MESA_COMPACT
   float footprint=max(length(dFdx(p)),length(dFdy(p)));
   float span=clamp(.66*footprint,.074,.42);
   // The two axes are continuous across the change of strike. The layer
   // normal is derived from the dip, not the view or the LOD of the mesh.
   // The derivative quads are shared even across the transition. Only
   // skip taps whose analytic weight is exactly zero at this footprint.
   vec2 crackX=uvX*mesaBeds.zw+pass*.63+vec2(.37,.51);
   vec2 crackZ=uvZ*mesaBeds.zw+pass*.63;
   vec2 dxx=dFdx(crackX),dxy=dFdy(crackX),dzx=dFdx(crackZ),dzy=dFdy(crackZ);
   vec2 fanUV=transpose(roll)*fans/13.7+vec2(.17,.63);
   vec2 dfx=dFdx(fanUV),dfy=dFdy(fanUV);
   vec2 xSlope=vec2(0.),zSlope=vec2(0.);
   if(footprint<1.2&&faceAmount>0.){
    if(plane>0.)xSlope=beddingSlope(mesaCavities,crackX,mesaBeds.zw,span,dxx,dxy);
    if(plane<1.)zSlope=beddingSlope(mesaCavities,crackZ,mesaBeds.zw,span,dzx,dzy);
   }
   vec3 upDip=vec3(${xDip},1.,${zDip});
   vec3 cleavage=mix(zSlope.x*vec3(1.,0.,-.09)+zSlope.y*upDip,
                     xSlope.x*vec3(.11,0.,1.)+xSlope.y*upDip,plane);
   #ifdef FRUITA_UNITS
    // In the far exposure the colour moves to the larger wall sample.
    // Suppress the old 68 m facet relief at that same transition. Keeping
    // it at full strength stamped horizontal grooves onto unrelated beds.
    cleavage*=1.-.45*east;
    cleavage*=1.-.73*(highFace*.84+rear*.13*curved);
   #endif
   // Shorter erosion features survive on the apron without embossing
   // the whole cliff's colour data into the alluvium.
   vec2 fanGradient=vec2(0.);
   if(footprint<1.2&&faceAmount<1.&&apronAmount>0.){
    fanGradient=roll*beddingSlope(mesaScree,fanUV,vec2(1./13.7),max(.069,.65*span),dfx,dfy);
   }
   bedSlope=mix(.17*vec3(fanGradient.x,0.,fanGradient.y)*apronAmount,
                .70*cleavage,faceAmount)*(1.-smoothstep(.43,1.2,footprint));
  #endif
  return bed;
 }
 vec3 etchBeds(vec3 n,vec3 gradient){
  vec3 g=gradient-dot(n,gradient)*n;
  return normalize(n-g*inversesqrt(1.+dot(g,g)*1.48));
 }
`;
}
export const rockCode=sedimentSection('.168','.114');
