// Survey-frame channel and depositional profiles for three visible parts of
// the long route. Coordinates are metres, fitted against the rendered grid.
const bounds=[
 [-510,-374,15,166], // abandoned scrolls of the launch pasture
 [129,236,105,175], // cut banks between the two gravel grades
 [677,874,-271,-153], // alluvial lobes below the eastern gravel shelf
];
export const bayinTerraceShader=`float bayinTerraceFootprint(vec2 p){
 float weight=0.;
 ${bounds.map(([xmin,xmax,zmin,zmax])=>`{
  vec2 inset=min(p-vec2(${xmin}.,${zmin}.),vec2(${xmax}.,${zmax}.)-p);
  weight=max(weight,smoothstep(0.,11.,min(inset.x,inset.y)));
 }`).join('\n')}
 return weight;
}`;
const channels=[
 // polyline points carry centre X/Z, half-width, incision depth.
 {site:0,wet:.84,bend:-.32,line:[[-389,29,7,.25],[-405,48,10,1.40],[-408,77,12,2.22],[-433,97,10,1.85],[-466,103,14,1.10],[-478,114,13,.08]]},
 {site:0,wet:.71,bend:.23,line:[[-401,70,7,.14],[-422,63,8,1.00],[-449,65,13,1.39],[-472,79,14,.86],[-488,97,10,.08]]},
 {site:1,wet:.45,bend:.28,line:[[220,168,5,.28],[204,157,8,2.66],[193,146,10,3.15],[177,137,11,2.80],[160,121,11,1.04],[147,117,6,.08]]},
 {site:1,wet:.59,bend:-.24,line:[[205,136,6,.18],[188,130,8,1.58],[176,124,10,1.39],[159,118,8,.55]]},
 {site:2,wet:.29,bend:.35,line:[[725,-256,6,.75],[721,-239,8,3.61],[729,-222,11,3.81],[719,-200,17,2.74],[704,-176,15,.25]]},
 {site:2,wet:.51,bend:-.37,line:[[782,-249,8,.46],[785,-235,9,2.82],[803,-220,13,3.96],[798,-199,19,2.57],[835,-177,16,.38]]},
 {site:2,wet:.25,bend:.25,line:[[765,-236,7,.55],[749,-225,11,2.72],[751,-203,13,3.2],[765,-191,18,1.15],[787,-179,14,.15]]},
].map(({site,wet,bend,line})=>{
 const segments=line.slice(1).map((point,i)=>{
  const start=line[i],dx=point[0]-start[0],dz=point[1]-start[1];
  return {start,point,dx,dz,length:Math.hypot(dx,dz)};
 });
 const length=segments.reduce((total,edge)=>total+edge.length,0);
 let at=0;
 for(const edge of segments){edge.at=at;at+=edge.length;}
 return {site,wet,bend,segments,length};
});
export const bayinTerraceFans=[
 // cx, cz, downslope bearing, half length, head width, raised thickness, silt
 [0,-405,69,.77,33,13,1.38,.66],
 [0,-446,88,.53,31,17,1.76,.62],
 [0,-454,122,-.25,25,20,1.25,.79],
 [1,202,161,-.65,25,12,1.92,.41],
 [1,178,134,-.55,21,11,1.24,.48],
 [1,169,148,-.61,22,13,1.77,.46],
 [2,743,-225,1.76,38,16,3.38,.54],
 [2,767,-212,1.12,37,22,3.80,.57],
 [2,807,-205,1.29,32,24,3.25,.44],
 [2,693,-199,1.47,34,16,2.36,.55],
].map(([site,x,z,bearing,length,width,height,silt])=>({site,x,z,c:Math.cos(bearing),s:Math.sin(bearing),length,width,height,silt}));

const clamp=t=>Math.min(1,Math.max(0,t));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

// Surveyed-grade sites of small tussock groups on the banks. Adjacent
// groups differ in height and coverage so the damp bed remains readable.
const grassDrifts=[
 // centre X/Z, direction, reach, width, meadow or dry steppe
 [-394,49,1.25,7.4,3.8,.57],[-400,59,1.34,10.3,3.5,.90],[-417,80,1.80,9.8,5.1,.93],
 [-422,97,.69,12.8,4.8,.65],[-447,96,-.87,9.3,5.2,.39],[-451,123,.28,13.5,4.8,.40],
 [205,155,-.79,7.5,4.0,.36],[195,151,.56,8.0,4.2,.57],[193,141,-.43,9.9,4.3,.89],
 [184,138,-.17,8.2,4.6,.71],[174,135,.51,11.0,4.7,.86],[165,128,.35,10.1,5.8,.65],
 [713,-243,1.21,9.0,5.4,.28],[724,-231,1.65,10.3,6.9,.49],[735,-216,-.63,12.3,5.4,.71],
 [746,-218,1.35,8.4,4.3,.64],[758,-210,1.57,10.8,5.9,.49],[784,-218,.65,16.4,6.2,.34],
];

export function bayinTerraceDrifts(low){
 const rand=rng(144751),positions=[];
 for(const [x,z,a,length,width,fringe] of grassDrifts){
  const count=Math.round(length*width*(low?1.43:2.63)),c=Math.cos(a),s=Math.sin(a);
  const phase=rand()*6.283;
  for(let i=0;i<count;i++){
   const bearing=rand()*6.283,dist=Math.sqrt(rand());
   const along=length*Math.cos(bearing)*dist;
   const across=width*(Math.sin(bearing)*dist+.26*Math.sin(along*.28+phase));
   if(rand()>.58+.26*Math.cos(along*.58+phase)*Math.sin(across*.83)-.15*dist)continue;
   positions.push({x:x+c*along-s*across,z:z+s*along+c*across,fringe});
  }
 }
 return positions;
}

export function bayinTerraceProfile(x,z,margin,out){
 out.delta=out.seep=out.wetLoam=out.sod=out.gravel=out.cut=0;
 if(!margin)return out;
 const site=bounds.findIndex(([xmin,xmax,zmin,zmax])=>x>xmin&&x<xmax&&z>zmin&&z<zmax);
 if(site<0)return out;
 const [xmin,xmax,zmin,zmax]=bounds[site];
 const feather=smooth(0,11,Math.min(x-xmin,xmax-x,z-zmin,zmax-z))*margin;
 let chute=0,bench=0;
 for(const {site:owner,wet,bend,segments,length} of channels){
  if(site!==owner)continue;
  let nearest=Infinity,offset=0,width=1,depth=0,distance=0;
  for(const {start,point,dx,dz,length:span,at} of segments){
   const t=clamp(((x-start[0])*dx+(z-start[1])*dz)/(span*span));
   const ex=x-start[0]-t*dx,ez=z-start[1]-t*dz,dist=ex*ex+ez*ez;
   if(dist>=nearest)continue;
   nearest=dist;
   offset=Math.sqrt(dist)*Math.sign(ex*dz-ez*dx);
   width=mix(start[2],point[2],t);
   depth=mix(start[3],point[3],t);
   distance=at+t*span;
  }
  const t=distance/length,taper=smooth(.01,.17,t)*(1-smooth(.78,.99,t));
  const warp=width*bend*(.61*Math.sin(t*11.5)+.29*Math.sin(t*20+1.2));
  const cross=(offset-warp)/(width*(offset*bend<0?.77:1.19));
  const wall=Math.abs(cross);
  const bed=(1-smooth(.21,1.06,wall))*taper;
  const side=smooth(.43,.83,wall)*(1-smooth(.92,1.47,wall))*taper;
  const steps=.67+.33*Math.sin(17.8*t+cross*.67)**2;
  const rim=side*(offset*bend<0?.35:.57)*depth*steps;
  chute=Math.max(chute,bed*depth);
  bench=Math.max(bench,rim);
  out.seep=Math.max(out.seep,wet*(.84*bed+.29*side));
  out.wetLoam=Math.max(out.wetLoam,(site===0?.78:.43)*wet*bed);
  out.sod=Math.max(out.sod,side*(.52+.45*wet)*steps);
  out.cut=Math.max(out.cut,side*(site===0?.53:1.24)*(1-.29*wet)*steps);
 }
 for(const {site:owner,x:px,z:pz,c,s,length,width,height,silt} of bayinTerraceFans){
  if(site!==owner)continue;
  const dx=x-px,dz=z-pz,v=(dx*c+dz*s)/length;
  if(Math.abs(v)>=1)continue;
  const across=(dz*c-dx*s)/width-.31*v*v+.13*Math.sin(v*5.1);
  const spread=.65+.49*smooth(-.64,.54,v);
  const stem=smooth(-1,-.43,v)*(1-smooth(.29,1,v));
  const flank=1-smooth(.19,1.11,Math.abs(across)/spread);
  const lobes=.72+.28*Math.cos(6.8*v+across*2.1)**2;
  const lobe=stem*flank*lobes*(1-clamp(chute*.52)*.85);
  bench=Math.max(bench,height*lobe);
  out.gravel=Math.max(out.gravel,(site===0?.35:1.10)*lobe*(1-.48*silt));
  out.sod=Math.max(out.sod,silt*lobe*(.62+.33*Math.sin(across*3.5+v*11)**2));
 }
 out.delta=feather*(bench-chute);
 out.seep=clamp(out.seep*feather);
 out.wetLoam=clamp(out.wetLoam*feather);
 out.gravel=clamp(out.gravel*feather);
 out.sod=clamp(out.sod*feather);
 out.cut=clamp(out.cut*feather);
 return out;
}

// Draw candidate sites from each channel and its deposits, using the very
// same profile as the terrain. Existing road and pool clearance still apply
// when the grass or stone batches seat a candidate.
export function bayinTerraceCandidates(low=false){
 const rnd=rng(498055),positions=[];
 for(const [site,[xmin,xmax,zmin,zmax]] of bounds.entries()){
  const positionsPerSite=low?1500:2900;
  for(let i=0;i<positionsPerSite;i++){
   const x=mix(xmin,xmax,rnd()),z=mix(zmin,zmax,rnd());
   const profile=bayinTerraceProfile(x,z,1,{});
   const habitat=Math.max(profile.sod,profile.seep*.69,profile.gravel*.56);
   if(habitat<.12||rnd()>habitat*1.06)continue;
   positions.push({site,x,z,profile});
  }
 }
 return positions;
}
